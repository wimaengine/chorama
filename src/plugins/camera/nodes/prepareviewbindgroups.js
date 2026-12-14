import { Camera, CameraPrepasses } from "../../../objects/index.js"
import { ViewBindGroups, ViewBindings, Views } from "../../../renderer/index.js"
import { ViewUniformBuffer } from "../../../renderer/resources/index.js"
import { EnvironmentMap } from "../../meshmaterial/resources/index.js"
import { ShadowCasterUniformBuffer, ShadowMap, ShadowViewBindings } from "../../shadow/resources/index.js"
import {
  AmbientLightUniformBuffer,
  DirectionalLightUniformBuffer,
  ClusterItemsBuffer,
  ClusterHeadersUniformBuffer,
  ClusterItemIndicesUniformBuffer
} from "../../light/resources/lightuniformbuffers/index.js"
import { LightViewBindings } from "../../light/resources/viewbindings.js"
import { PrePassTextures } from "../resources/index.js"
import { assert } from "../../../utils/index.js"

export class PrepareCameraViewBindGroupsNode {
  /**
   * @param {import("../../../renderer/graph/index.js").RenderGraphContext} context
   */
  execute(context) {
    const { renderer, renderDevice } = context
    const views = renderer.getResource(Views)
    const viewBindGroups = renderer.getResource(ViewBindGroups)

    assert(views, "Views resource missing")
    assert(viewBindGroups, "ViewBindGroups resource missing")

    for (const view of views.items()) {
      if (!(view.object instanceof Camera)) {
        continue
      }

      const viewBindGroup = viewBindGroups.getOrSet(renderDevice, view.object)
      populateCameraViewBindGroup(viewBindGroup, renderer, view.object)
    }
  }
}

/**
 * @param {import("../../../renderer/resources/viewbindgroup.js").ViewBindGroup} viewBindGroup
 * @param {import("../../../renderer/renderer.js").WebGLRenderer} renderer
 * @param {Camera} camera
 */
function populateCameraViewBindGroup(viewBindGroup, renderer, camera) {
  const viewUniformBuffer = renderer.getResource(ViewUniformBuffer)
  const ambientLightUniformBuffer = renderer.getResource(AmbientLightUniformBuffer)
  const directionalLightUniformBuffer = renderer.getResource(DirectionalLightUniformBuffer)
  const clusterItemsBuffer = renderer.getResource(ClusterItemsBuffer)
  const clusterHeadersUniformBuffer = renderer.getResource(ClusterHeadersUniformBuffer)
  const clusterItemIndicesUniformBuffer = renderer.getResource(ClusterItemIndicesUniformBuffer)
  const shadowCasterUniformBuffer = renderer.getResource(ShadowCasterUniformBuffer)
  const prePassTextures = renderer.getResource(PrePassTextures)
  const environmentMap = renderer.getResource(EnvironmentMap)
  const shadowMap = renderer.getResource(ShadowMap)
  const { defaults } = renderer

  assert(viewUniformBuffer, "ViewUniformBuffer resource missing")
  viewBindGroup.setOrReplace(ViewBindings.camera, viewUniformBuffer.buffer)

  if (ambientLightUniformBuffer) {
    viewBindGroup.setOrReplace(LightViewBindings.ambientLight, ambientLightUniformBuffer.buffer)
  }

  if (directionalLightUniformBuffer) {
    viewBindGroup.setOrReplace(LightViewBindings.directionalLights, directionalLightUniformBuffer.getOrSet(camera))
  }

  if (clusterItemsBuffer) {
    viewBindGroup.setOrReplace(LightViewBindings.clusterItems, clusterItemsBuffer.getOrSet(camera))
  }

  if (clusterHeadersUniformBuffer) {
    viewBindGroup.setOrReplace(LightViewBindings.clusterHeaders, clusterHeadersUniformBuffer.getOrSet(camera))
  }

  if (clusterItemIndicesUniformBuffer) {
    viewBindGroup.setOrReplace(LightViewBindings.clusterItemIndices, clusterItemIndicesUniformBuffer.getOrSet(camera))
  }

  if (shadowCasterUniformBuffer) {
    viewBindGroup.setOrReplace(ShadowViewBindings.shadowCasterBlock, shadowCasterUniformBuffer.buffer)
  }

  if (environmentMap) {
    viewBindGroup.setOrReplace(ViewBindings.environmentMap.diffuseTexture, environmentMap.diffuseMap ?? defaults.textureCube)
    viewBindGroup.setOrReplace(ViewBindings.environmentMap.diffuseSampler, environmentMap.sampler ?? defaults.textureSampler)
    viewBindGroup.setOrReplace(ViewBindings.environmentMap.specularTexture, environmentMap.specularMap ?? defaults.textureCube)
    viewBindGroup.setOrReplace(ViewBindings.environmentMap.specularSampler, environmentMap.sampler ?? defaults.textureSampler)
  }

  if (shadowMap) {
    viewBindGroup.setOrReplace(ShadowViewBindings.shadowAtlas.texture, shadowMap.shadowAtlas)
    viewBindGroup.setOrReplace(ShadowViewBindings.shadowAtlas.sampler, shadowMap.sampler)
  }

  if (prePassTextures) {
    const prePassTexture = prePassTextures.get(camera)
    const renderNormals = (camera.prepasses & CameraPrepasses.Normal) !== 0
    const renderDepth = (camera.prepasses & CameraPrepasses.Depth) !== 0 || renderNormals

    if (prePassTexture) {
      if (renderDepth) {
        assert(prePassTexture.depth, "Depth pre-pass texture missing")
        viewBindGroup.setOrReplace(ViewBindings.depthPrePass.texture, prePassTexture.depth)
        viewBindGroup.setOrReplace(ViewBindings.depthPrePass.sampler, defaults.textureNearestSampler)
      }

      if (renderNormals) {
        assert(prePassTexture.normal, "Normal pre-pass texture missing")
        viewBindGroup.setOrReplace(ViewBindings.normalPrePass.texture, prePassTexture.normal)
        viewBindGroup.setOrReplace(ViewBindings.normalPrePass.sampler, defaults.textureNearestSampler)
      }
    }
  }

}
