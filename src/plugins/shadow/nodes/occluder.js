import { assert } from "../../../utils/index.js"
import { PrimitiveTopology } from "../../../constants/index.js"
import { WebGLRenderDevice, GPUMesh, Shader } from "../../../core/index.js"
import { DirectionalLight, PointLight, SpotLight, MeshMaterial3D, Object3D } from "../../../objects/index.js"
import { Attribute } from "../../../mesh/index.js"
import {
  MeshRenderItem,
  RenderBindingSet,
  ViewBindGroups,
  Views,
  MeshInstanceBindGroups,
  MeshInstanceUniform,
  resolveOpaque3DBindGroup
} from "../../../renderer/index.js"
import { WebGLRenderer } from "../../../renderer/index.js"
import { ShadowPipelines } from "../resources/index.js"
import { BoneTextureResource, MeshMaterialBindGroups, MorphTargetTextures } from "../../meshmaterial/resources/index.js"

export class ShadowOccluderNode {
  /**
   * @param {import("../../../renderer/graph/index.js").RenderGraphContext} context
   */
  execute(context) {
    const { renderer, renderDevice, objects } = context
    const { caches } = renderer
    const views = renderer.getResource(Views)
    const shadowPipelines = renderer.getResource(ShadowPipelines)
    const boneTexture = renderer.getResource(BoneTextureResource)
    const morphTargetTextures = renderer.getResource(MorphTargetTextures)
    const viewBindGroups = renderer.getResource(ViewBindGroups)
    const meshInstanceBindGroups = renderer.getResource(MeshInstanceBindGroups)
    const materialBindGroups = renderer.getResource(MeshMaterialBindGroups)

    assert(views, "Views resource missing")
    assert(shadowPipelines, "ShadowPipelines resource missing")
    assert(boneTexture, "BoneTextureResource missing")
    assert(morphTargetTextures, "MorphTargetTextures resource missing")
    assert(viewBindGroups, "ViewBindGroups resource missing")
    assert(meshInstanceBindGroups, "MeshInstanceBindGroups resource missing")
    assert(materialBindGroups, "MeshMaterialBindGroups resource missing")

    for (const view of views.items()) {
      if (
        !(view.object instanceof DirectionalLight) &&
        !(view.object instanceof PointLight) &&
        !(view.object instanceof SpotLight)
      ) {
        continue
      }

      const camera = view.object
      const opaqueStage = view.opaque3D
      const meshInstancePhase = meshInstanceBindGroups.getOrSet(camera).opaque3D
      meshInstancePhase.clear()

      for (let i = 0; i < objects.length; i++) {
        const object = /** @type {Object3D} */ (objects[i])

        object.traverseDFS((child) => {
          if (!child.renderMask.test(view.renderMask)) {
            return true
          }

          if (!(child instanceof MeshMaterial3D)) {
            return true
          }

          const gpuMesh = caches.getMesh(renderDevice, child.mesh, renderer.attributes)
          const skinned = isSkinned(child)
          const morphed = child.mesh.morphTargets.length > 0
          const materialBindGroupLayout = materialBindGroups.getLayout(child.material)
          const materialBindGroup = materialBindGroups.get(child.material)
          const morphTextureState = morphed ? morphTargetTextures.getOrAllocate(child.mesh) : undefined
          
          if (!materialBindGroupLayout || !materialBindGroup) {
            return true
          }
          const pipelineId = getRenderPipelineId(
            renderDevice,
            renderer,
            gpuMesh,
            shadowPipelines,
            skinned,
            morphed,
            morphTargetTextures,
            viewBindGroups,
            meshInstanceBindGroups,
            camera,
            child.material,
            materialBindGroupLayout
          )
          const pipeline = caches.getRenderPipeline(pipelineId)

          if (!pipeline) {
            return true
          }

          if (child.skin) {
            boneTexture.collect3D(child.skin)
          }

          const skinTextureState = child.skin ? boneTexture.getOrAllocate(child.skin) : undefined
          const meshInstance = new MeshInstanceUniform({
            transform: child.transform.world,
            skinIndex: skinTextureState ? skinTextureState.index : 0,
            boneCount: child.skin?.bones.length ?? 0,
            morphTargetCount: morphTextureState?.targetCount ?? 0,
            morphWeights: child.morphWeights
          })
          const bindings = new RenderBindingSet()
          bindings.set(1, materialBindGroup)

          const item = new MeshRenderItem({
            material: child.material,
            pipelineId,
            morphBindGroup: morphTextureState
              ? morphTargetTextures.getBindGroup(renderDevice, renderer, child.mesh)
              : undefined,
            transform: child.transform.world,
            mesh: gpuMesh,
            tag: "",
            bindings
          })

          const i = meshInstancePhase.add(meshInstance)
          item.bindings.set(2, resolveOpaque3DBindGroup, [meshInstancePhase.getOffset(i)])
          opaqueStage.add(item)
          return true
        })
      }
    }
  }
}

/**
 * @param {WebGLRenderDevice} device
 * @param {WebGLRenderer} renderer
 * @param {GPUMesh} mesh
 * @param {ShadowPipelines} pipelines
 * @param {boolean} skinned
 * @param {boolean} morphed
 * @param {MorphTargetTextures} morphTargetTextures
 * @param {import("../../../renderer/index.js").ViewBindGroups} viewBindGroups
 * @param {import("../../../renderer/index.js").MeshInstanceBindGroups} meshInstanceBindGroups
 * @param {Object3D} viewObject
 * @param {import("../../../material/index.js").Material} material
 * @param {import("../../../core/layouts/bindgroup.js").WebGLBindGroupLayout} materialBindGroupLayout
 * @returns {number}
 */
function getRenderPipelineId(
  device,
  renderer,
  mesh,
  pipelines,
  skinned,
  morphed,
  morphTargetTextures,
  viewBindGroups,
  meshInstanceBindGroups,
  viewObject,
  material,
  materialBindGroupLayout
) {
  const { caches, includes, defines: globalDefines } = renderer
  const pipelineKey = createShadowPipelineKey(mesh.layoutHash, material, skinned, morphed)
  const pipelineId = pipelines.get(pipelineKey)

  if (pipelineId !== undefined) {
    return pipelineId
  }

  const layout = caches.getMeshVertexLayout(mesh.layoutHash)

  assert(layout, "Invalid mesh layout")
  const viewBindGroup = viewBindGroups.getOrSet(device, viewObject)
  assert(viewBindGroup.layout, "View bind group layout missing")
  const materialClass = /** @type {typeof import("../../../material/index.js").Material} */ (material.constructor)
  const [vertexSource, vertexSourceType] = materialClass.prepassVertex()
  const [fragmentSource, fragmentSourceType] = materialClass.prepassFragment()
  const vertexShader = new Shader({
    source: vertexSource,
    sourceType: vertexSourceType,
    defines: new Map(globalDefines),
    includes: new Map(includes)
  })
  const fragmentShader = new Shader({
    source: fragmentSource,
    sourceType: fragmentSourceType,
    defines: new Map(globalDefines),
    includes: new Map(includes)
  })

  vertexShader.defines.set("SHADOWPASS", true)
  fragmentShader.defines.set("SHADOWPASS", true)

  if (layout.hasAttribute(Attribute.UV)) {
    vertexShader.defines.set("VERTEX_UVS", true)
  }

  if (layout.hasAttribute(Attribute.Color)) {
    vertexShader.defines.set("VERTEX_COLORS", true)
  }

  if (layout.hasAttribute(Attribute.Normal)) {
    vertexShader.defines.set("VERTEX_NORMALS", true)
  }

  if (layout.hasAttribute(Attribute.Tangent)) {
    vertexShader.defines.set("VERTEX_TANGENTS", true)
  }

  for (const [name, value] of vertexShader.defines) {
    fragmentShader.defines.set(name, value)
  }

  if (skinned) {
    vertexShader.defines.set("SKINNED", true)
  }
  if (morphed) {
    vertexShader.defines.set("MORPH_TARGETS", true)
  }

  /**
   * @type {import("../../../caches/cache.js").ShaderRenderPipelineDescriptor}
   */
  const descriptor = {
    layout: device.createPipelineLayout({
      bindGroupLayouts: [
        viewBindGroup.layout,
        materialBindGroupLayout,
        meshInstanceBindGroups.getBindGroupLayout(device),
        ...(morphed ? [morphTargetTextures.getBindGroupLayout(device)] : [])
      ]
    }),
    depthWrite: true,
    topology: PrimitiveTopology.Triangles,
    vertexLayout: layout,
    vertex: vertexShader,
    fragment: {
      source: fragmentShader,
      targets: []
    }
  }
  const newId = caches.createRenderPipelineTask(device, descriptor)

  pipelines.set(pipelineKey, newId)
  return newId
}

/**
 * @param {number} layoutHash
 * @param {import("../../../material/index.js").Material} material
 * @param {boolean} skinned
 * @param {boolean} morphed
 * @returns {string}
 */
function createShadowPipelineKey(layoutHash, material, skinned, morphed) {
  return [layoutHash, material.constructor.name, material.getPipelineBits().toString(), skinned ? 1 : 0, morphed ? 1 : 0].join(":")
}

/**
 * @param {MeshMaterial3D} object
 * @returns {boolean}
 */
function isSkinned(object) {
  const meshLayout = object.mesh.attributes

  return Boolean(
    object.skin &&
    object.skin.bones.length > 0 &&
    meshLayout.has(Attribute.JointIndex.name) &&
    meshLayout.has(Attribute.JointWeight.name)
  )
}
