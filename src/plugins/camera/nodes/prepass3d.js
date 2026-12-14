/** @import { WebGLRenderDevice } from "../../../core/index.js" */
import { CompareFunction, Shader } from "../../../core/index.js"
import { TextureFormat } from "../../../constants/index.js"
import { Camera, CameraPrepasses } from "../../../objects/index.js"
import { View, ViewBindGroups, Views, MeshInstanceBindGroups } from "../../../renderer/index.js"
import { assert } from "../../../utils/index.js"
import { snapUp } from "../../../math/index.js"
import { AmbientLightUniformBuffer } from "../../light/resources/lightuniformbuffers/index.js"
import { Attribute } from "../../../mesh/index.js"
import { PrePassPipeline, PrePassTextures } from "../resources/index.js"
import { MeshMaterialBindGroups, MorphTargetTextures } from "../../meshmaterial/resources/index.js"
import { getMipLevelSize } from "../../../core/webgl/utils.js"

export class CameraPrePass3DNode {
  /**
   * @param {import("../../../renderer/graph/index.js").RenderGraphContext} context
   */
  execute(context) {
    const { renderer, renderDevice } = context
    const views = renderer.getResource(Views)
    const prePassTextures = renderer.getResource(PrePassTextures)
    const viewBindGroups = renderer.getResource(ViewBindGroups)
    const meshInstanceBindGroups = renderer.getResource(MeshInstanceBindGroups)
    const prePassPipelines = renderer.getResource(PrePassPipeline)
    const materialBindGroups = renderer.getResource(MeshMaterialBindGroups)
    const morphTargetTextures = renderer.getResource(MorphTargetTextures)

    assert(views, "Views resource missing")
    assert(prePassTextures, "PrePassTextures resource missing")
    assert(viewBindGroups, "ViewBindGroups resource missing")
    assert(meshInstanceBindGroups, "MeshInstanceBindGroups resource missing")
    assert(prePassPipelines, "PrePassPipeline resource missing")
    assert(materialBindGroups, "MeshMaterialBindGroups resource missing")
    assert(morphTargetTextures, "MorphTargetTextures resource missing")

    const actualViews = views.items()

    for (let i = 0; i < actualViews.length; i++) {
      const view = /** @type {View} */ (actualViews[i])

      renderItems(view, i, renderDevice, renderer, prePassTextures, viewBindGroups, meshInstanceBindGroups, prePassPipelines, materialBindGroups, morphTargetTextures)
    }
  }
}

/**
 * @param {import("../../../renderer/index.js").View} view
 * @param {number} viewIndex
 * @param {WebGLRenderDevice} device
 * @param {import("../../../renderer/renderer.js").WebGLRenderer} renderer
 * @param {PrePassTextures} prePassTextures
 * @param {ViewBindGroups} viewBindGroups
 * @param {MeshInstanceBindGroups} meshInstanceBindGroups
 * @param {PrePassPipeline} prePassPipelines
 * @param {MeshMaterialBindGroups} materialBindGroups
 * @param {MorphTargetTextures} morphTargetTextures
 */
function renderItems(view, viewIndex, device, renderer, prePassTextures, viewBindGroups, meshInstanceBindGroups, prePassPipelines, materialBindGroups, morphTargetTextures) {
  if (!(view.object instanceof Camera)) {
    return
  }

  const { object: camera, opaque3D: opaqueStage } = view
  const { caches } = renderer

  const renderNormals = (camera.prepasses & CameraPrepasses.Normal) !== 0
  const renderDepth = (camera.prepasses & CameraPrepasses.Depth) !== 0 || renderNormals
  const renderTarget = view.renderTarget
  const prePassTexture = prePassTextures.get(camera)
  const sourceDepthTexture = view.depthTexture ? caches.getTexture(device, view.depthTexture) : undefined
  const viewBindGroupState = viewBindGroups.getOrSet(device, camera)
  const meshInstanceEntry = meshInstanceBindGroups.getOrSet(camera)
  const phaseState = meshInstanceEntry.opaque3D
  const meshItems = opaqueStage.getMeshItems(view)

  if (
    !renderDepth || !renderTarget ||
    !prePassTexture || !prePassTexture.depth ||
    !sourceDepthTexture || !viewBindGroupState ||
    meshItems.length === 0 || !phaseState.bindGroup
  ) {
    return
  }

  const commandEncoder = device.createCommandEncoder()
  let normalTexture

  if (renderNormals) {
    assert(prePassTexture.normal, "Normal pre-pass texture missing")
    normalTexture = caches.getTexture(device, prePassTexture.normal)
  }

  const pass = commandEncoder.beginRenderPass({
    colorAttachments: normalTexture ? [{
      view: normalTexture.view,
      mipLevel: 0,
      layer: 0,
      loadOp: "clear",
      storeOp: "store",
      clearValue: [0, 0, 0, 0]
    }] : [],
    depthStencilAttachment: {
      view: sourceDepthTexture.view,
      mipLevel: view.depthMipmapLevel,
      layer: view.depthLayer,
      depthLoadOp: "clear",
      depthStoreOp: "store",
      depthClearValue: camera.clearDepth ?? 1
    }
  })

  const { width, height } = getMipLevelSize(
    sourceDepthTexture.texture.type,
    sourceDepthTexture.texture.width,
    sourceDepthTexture.texture.height,
    sourceDepthTexture.texture.depth,
    view.depthMipmapLevel
  )
  pass.setViewport(0, 0, width, height, view.depthRange.start, view.depthRange.end)

  const alignment = device.limits.minUniformBufferOffsetAlignment
  const viewDynamicOffset = viewIndex * snapUp(View.BlockSize, alignment)
  const ambientDynamicOffset = viewIndex * snapUp(AmbientLightUniformBuffer.BlockSize, alignment)
  const viewBindGroup = viewBindGroupState.createBindGroup(device, caches)
  const pipelineKind = renderNormals ? "normal" : "depth"

  pass.setBindGroup(0, viewBindGroup, [viewDynamicOffset, ambientDynamicOffset])

  for (let i = 0; i < meshItems.length; i++) {
    const item = /** @type {import("../../../renderer/index.js").MeshRenderItem} */ (meshItems[i])
    const sourcePipeline = caches.getRenderPipeline(item.pipelineId)
    const materialBindGroup = materialBindGroups.get(item.material)
    const materialBindGroupLayout = materialBindGroups.getLayout(item.material)

    if (!sourcePipeline || !materialBindGroup || !materialBindGroupLayout) {
      continue
    }

    const skinned = isSkinned(sourcePipeline, phaseState.instances[i])
    const morphed = Boolean(item.morphBindGroup)
    const pipelineKey = createPrePassPipelineKey(pipelineKind, sourcePipeline, item.material, skinned, morphed)
    const viewBindGroupLayout = /** @type {import("../../../core/layouts/bindgroup.js").WebGLBindGroupLayout} */ (viewBindGroupState.layout)

    assert(viewBindGroupLayout, "View bind group layout missing")

    const pipelineId = prePassPipelines.getOrSetCompute(
      sourcePipeline.vertexLayout,
      pipelineKey,
      () => createPrePassPipeline(
        device,
        renderer,
        sourcePipeline,
        item.material,
        materialBindGroupLayout,
        skinned,
        morphed,
        renderNormals,
        viewBindGroupLayout,
        meshInstanceBindGroups.getBindGroupLayout(device),
        morphTargetTextures
      )
    )
    const pipeline = caches.getRenderPipeline(pipelineId)

    if (!pipeline) {
      continue
    }

    pass.setPipeline(pipeline)
    item.bindings.apply(pass, renderer, view)

    const mesh = item.mesh
    for (let slot = 0; slot < mesh.vertexBuffers.length; slot++) {
      const binding = mesh.vertexBuffers[slot]

      if (!binding) {
        continue
      }

      pass.setVertexBuffer(slot, binding.buffer, binding.offset, binding.size)
    }

    if (mesh.indexBuffer) {
      assert(mesh.indexFormat, "Indexed mesh is missing an index format")
      pass.setIndexBuffer(mesh.indexBuffer, mesh.indexFormat, 0, mesh.indexBuffer.size)
      pass.drawIndexed(mesh.count)
    } else {
      pass.draw(mesh.count)
    }
  }

  pass.end()

  const destinationDepthTexture = caches.getTexture(device, prePassTexture.depth)

  commandEncoder.copyTextureToTexture(
    { texture: sourceDepthTexture.texture },
    { texture: destinationDepthTexture.texture },
    {
      width: sourceDepthTexture.texture.width,
      height: sourceDepthTexture.texture.height,
      depthOrArrayLayers: 1
    }
  )
}

/**
 * @param {string} kind
 * @param {import("../../../core/index.js").WebGLRenderPipeline} sourcePipeline
 * @param {import("../../../material/index.js").Material} material
 * @param {boolean} skinned
 * @param {boolean} morphed
 * @returns {string}
 */
function createPrePassPipelineKey(kind, sourcePipeline, material, skinned, morphed) {
  return [
    kind,
    material.constructor.name,
    material.getPipelineBits().toString(),
    sourcePipeline.topology,
    sourcePipeline.cullMode,
    sourcePipeline.frontFace,
    skinned ? 1 : 0,
    morphed ? 1 : 0
  ].join(":")
}

/**
 * @param {WebGLRenderDevice} device
 * @param {import("../../../renderer/renderer.js").WebGLRenderer} renderer
 * @param {import("../../../core/index.js").WebGLRenderPipeline} sourcePipeline
 * @param {import("../../../material/index.js").Material} material
 * @param {import("../../../core/layouts/bindgroup.js").WebGLBindGroupLayout} materialBindGroupLayout
 * @param {boolean} skinned
 * @param {boolean} morphed
 * @param {boolean} renderNormals
 * @param {import("../../../core/layouts/bindgroup.js").WebGLBindGroupLayout} viewBindGroupLayout
 * @param {import("../../../core/layouts/bindgroup.js").WebGLBindGroupLayout} meshInstanceBindGroupLayout
 * @param {MorphTargetTextures} morphTargetTextures
 * @returns {number}
 */
function createPrePassPipeline(
  device,
  renderer,
  sourcePipeline,
  material,
  materialBindGroupLayout,
  skinned,
  morphed,
  renderNormals,
  viewBindGroupLayout,
  meshInstanceBindGroupLayout,
  morphTargetTextures
) {
  const materialClass = /** @type {typeof import("../../../material/index.js").Material} */ (material.constructor)
  const [vertexSource, vertexSourceType] = materialClass.prepassVertex()
  const vertexShader = new Shader({
    source: vertexSource,
    sourceType: vertexSourceType,
    defines: new Map(renderer.defines),
    includes: new Map(renderer.includes)
  })

  if (skinned) {
    vertexShader.defines.set("SKINNED", true)
  }
  if (morphed) {
    vertexShader.defines.set("MORPH_TARGETS", true)
  }

  const meshLayout = sourcePipeline.vertexLayout

  if (meshLayout.hasAttribute(Attribute.UV)) {
    vertexShader.defines.set("VERTEX_UVS", true)
  }

  if (meshLayout.hasAttribute(Attribute.Color)) {
    vertexShader.defines.set("VERTEX_COLORS", true)
  }

  if (meshLayout.hasAttribute(Attribute.Normal)) {
    vertexShader.defines.set("VERTEX_NORMALS", true)
  }

  if (meshLayout.hasAttribute(Attribute.Tangent)) {
    vertexShader.defines.set("VERTEX_TANGENTS", true)
  }

  /** @type {import("../../../caches/cache.js").ShaderRenderPipelineDescriptor["fragment"]} */
  let fragment = undefined

  if (renderNormals) {
    const [fragmentSource, fragmentSourceType] = materialClass.prepassFragment()
    const fragmentShader = new Shader({
      source: fragmentSource,
      sourceType: fragmentSourceType,
      defines: new Map(renderer.defines),
      includes: new Map(renderer.includes)
    })
    fragmentShader.defines.set("NORMAL_PASS", true)

    for (const [name, value] of vertexShader.defines) {
      fragmentShader.defines.set(name, value)
    }

    fragment = {
      source: fragmentShader,
      targets: [{
        format: TextureFormat.RG16Float
      }]
    }
  }

  const descriptor = {
    layout: device.createPipelineLayout({
      bindGroupLayouts: [
        viewBindGroupLayout,
        materialBindGroupLayout,
        meshInstanceBindGroupLayout,
        ...(morphed ? [morphTargetTextures.getBindGroupLayout(device)] : [])
      ]
    }),
    depthWrite: true,
    depthCompare: CompareFunction.Less,
    cullFace: sourcePipeline.cullMode,
    frontFace: sourcePipeline.frontFace,
    topology: sourcePipeline.topology,
    vertexLayout: meshLayout,
    vertex: vertexShader,
    fragment
  }

  const newId = renderer.caches.createRenderPipelineTask(device, descriptor)
  return newId
}

/**
 * @param {import("../../../core/index.js").WebGLRenderPipeline} sourcePipeline
 * @param {import("../../../renderer/index.js").MeshInstanceUniform | undefined} meshInstance
 * @returns {boolean}
 */
function isSkinned(sourcePipeline, meshInstance) {
  const meshLayout = sourcePipeline.vertexLayout

  return Boolean(
    meshInstance &&
    meshInstance.boneCount > 0 &&
    meshLayout.hasAttribute(Attribute.JointIndex) &&
    meshLayout.hasAttribute(Attribute.JointWeight)
  )
}
