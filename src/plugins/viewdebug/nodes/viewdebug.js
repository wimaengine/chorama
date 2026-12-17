/** @import { CachedTexture } from "../../../caches/index.js" */
import { Camera, CameraViewPipelineKey } from "../../../objects/index.js"
import { View, Views } from "../../../renderer/index.js"
import { ViewUniformBuffer } from "../../../renderer/resources/index.js"
import { snapUp } from "../../../math/index.js"
import { assert } from "../../../utils/index.js"
import { ViewDebugOutput, ViewDebugOutputType } from "../resources/index.js"
import { CameraColorTargets, PrePassTextures, SSAOTextures } from "../../camera/resources/index.js"
import { ViewDebugPipeline } from "../resources/index.js"
import { ClusterHeadersUniformBuffer } from "../../light/resources/lightuniformbuffers/index.js"

export class ViewDebugNode {
  /**
   * @param {import("../../../renderer/graph/index.js").RenderGraphContext} context
   */
  execute(context) {
    const { renderer, renderDevice } = context
    const views = renderer.getResource(Views)
    const output = renderer.getResource(ViewDebugOutput)
    const colorTargets = renderer.getResource(CameraColorTargets)
    const prePassTextures = renderer.getResource(PrePassTextures)
    const ssaoTextures = renderer.getResource(SSAOTextures)
    const pipelineState = renderer.getResource(ViewDebugPipeline)
    const viewUniformBuffer = renderer.getResource(ViewUniformBuffer)
    const clusterHeadersUniformBuffer = renderer.getResource(ClusterHeadersUniformBuffer)

    assert(views, "Views resource missing")
    assert(output, "ViewDebugOutput resource missing")
    assert(colorTargets, "CameraColorTargets resource missing")
    assert(prePassTextures, "PrePassTextures resource missing")
    assert(ssaoTextures, "SSAOTextures resource missing")
    assert(pipelineState, "ViewDebugPipeline resource missing")
    assert(viewUniformBuffer, "ViewUniformBuffer resource missing")

    if (output.type === ViewDebugOutputType.None) {
      return
    }

    const needsDepthPipeline =
      output.type === ViewDebugOutputType.ViewDepth ||
      output.type === ViewDebugOutputType.DepthPrepass
    const needsColorPipeline = output.type === ViewDebugOutputType.NormalPrepass
    const colorPipeline = needsColorPipeline
      ? renderer.caches.getRenderPipeline(pipelineState.colorPipelineId)
      : undefined
    const depthPipeline = needsDepthPipeline
      ? renderer.caches.getRenderPipeline(pipelineState.depthPipelineId)
      : undefined
    const nearestSampler = renderer.caches.getSampler(renderDevice, renderer.defaults.textureNearestSampler)
    const linearSampler = renderer.caches.getSampler(renderDevice, renderer.defaults.textureSampler)
    const cameraBuffer = renderer.caches.getUniformBuffer(renderDevice, viewUniformBuffer.buffer)
    const viewStride = snapUp(View.BlockSize, renderDevice.limits.minUniformBufferOffsetAlignment)

    if ((needsColorPipeline && !colorPipeline) || (needsDepthPipeline && !depthPipeline)) {
      return
    }

    const viewItems = views.items()

    for (let viewIndex = 0; viewIndex < viewItems.length; viewIndex++) {
      const view = viewItems[viewIndex]

      if (!view) {
        continue
      }

      if (!(view.object instanceof Camera)) {
        continue
      }

      const isClusters = output.type === ViewDebugOutputType.Clusters
      const isSSAO = output.type === ViewDebugOutputType.AmbientOcclusion
      const sampler = isSSAO ? linearSampler : nearestSampler
      if (
        isClusters &&
        !clusterHeadersUniformBuffer &&
        (view.pipelineKeyBits & CameraViewPipelineKey.ForwardPlus) === 0n
      ) {
        continue
      }

      const camera = view.object
      const cameraColorTarget = colorTargets.get(camera)
      const sourceTexture = getDebugTexture(output.type, view, prePassTextures, ssaoTextures)

      if (!cameraColorTarget || !sourceTexture) {
        continue
      }

      const source = renderer.caches.getTexture(renderDevice, sourceTexture)
      const isDepth = output.type === ViewDebugOutputType.ViewDepth || output.type === ViewDebugOutputType.DepthPrepass
      const clusterPipeline = isClusters
        ? renderer.caches.getRenderPipeline(pipelineState.getClusterPipelineId(renderer, renderDevice))
        : undefined
      const ssaoPipeline = isSSAO
        ? renderer.caches.getRenderPipeline(pipelineState.ssaoPipelineId)
        : undefined
      if (isClusters && !clusterPipeline) {
        continue
      }
      if (isSSAO && !ssaoPipeline) {
        continue
      }
      const clusterHeaderBuffer = isClusters
        ? renderer.caches.getUniformBuffer(renderDevice, /** @type {ClusterHeadersUniformBuffer} */ (clusterHeadersUniformBuffer).getOrSet(camera))
        : undefined
      const bindGroup = isClusters
        ? createClusterBindGroup(
          renderDevice,
          pipelineState,
          source,
          sampler,
          cameraBuffer,
          View.BlockSize,
          /** @type {import("../../../core/resources/index.js").GPUBuffer} */ (clusterHeaderBuffer),
          /** @type {ClusterHeadersUniformBuffer} */ (clusterHeadersUniformBuffer).blockSize
        )
        : isDepth
          ? createDepthBindGroup(renderDevice, pipelineState, source, sampler, cameraBuffer, View.BlockSize)
          : createColorBindGroup(renderDevice, pipelineState, source, sampler)
      const pipeline = isClusters
        ? clusterPipeline
        : isSSAO
          ? ssaoPipeline
          : isDepth
            ? depthPipeline
            : colorPipeline
      if (!pipeline) {
        continue
      }
      const [, outputColor] = cameraColorTarget.getColorPair()
      const target = renderer.caches.getTexture(renderDevice, outputColor)
      const pass = renderDevice.createCommandEncoder().beginRenderPass({
        colorAttachments: [{
          view: target.view,
          layer: 0,
          loadOp: "clear",
          storeOp: "store",
          clearValue: [0, 0, 0, 1]
        }]
      })

      pass.setPipeline(pipeline)
      if (isDepth || isClusters) {
        pass.setBindGroup(0, bindGroup, [viewIndex * viewStride])
      } else {
        pass.setBindGroup(0, bindGroup)
      }
      pass.draw(3)
      pass.end()
    }
  }
}

/**
 * @param {number} type
 * @param {import("../../../renderer/index.js").View} view
 * @param {PrePassTextures} prePassTextures
 * @param {SSAOTextures} ssaoTextures
 * @returns {import("../../../texture/index.js").Texture | undefined}
 */
function getDebugTexture(type, view, prePassTextures, ssaoTextures) {
  if (type === ViewDebugOutputType.ViewDepth) {
    return view.depthTexture
  }

  if (type === ViewDebugOutputType.Clusters) {
    return view.depthTexture
  }

  if (type === ViewDebugOutputType.AmbientOcclusion) {
    return view.object instanceof Camera && view.object.ambientOcclusion
      ? ssaoTextures.get(view.object)
      : undefined
  }

  const prePass = view.object instanceof Camera ? prePassTextures.get(view.object) : undefined

  if (type === ViewDebugOutputType.DepthPrepass) {
    return prePass?.depth
  }

  if (type === ViewDebugOutputType.NormalPrepass) {
    return prePass?.normal
  }

  return undefined
}

/**
 * @param {import("../../../core/index.js").WebGLRenderDevice} device
 * @param {ViewDebugPipeline} pipelineState
 * @param {CachedTexture} source
 * @param {import("../../../core/resources/index.js").GPUSampler} sampler
 */
function createColorBindGroup(device, pipelineState, source, sampler) {
  return device.createBindGroup({
    label: "ViewDebugColorBindGroup",
    layout: pipelineState.colorBindGroupLayout,
    entries: [
      { binding: 1, resource: { view: source.view } },
      { binding: 2, resource: { sampler } }
    ]
  })
}

/**
 * @param {import("../../../core/index.js").WebGLRenderDevice} device
 * @param {ViewDebugPipeline} pipelineState
 * @param {CachedTexture} source
 * @param {import("../../../core/resources/index.js").GPUSampler} sampler
 * @param {import("../../../core/resources/index.js").GPUBuffer} cameraBuffer
 * @param {number} cameraBindingSize
 */
function createDepthBindGroup(device, pipelineState, source, sampler, cameraBuffer, cameraBindingSize) {
  return device.createBindGroup({
    label: "ViewDebugDepthBindGroup",
    layout: pipelineState.depthBindGroupLayout,
    entries: [
      { binding: 0, resource: { view: source.view } },
      { binding: 1, resource: { sampler } },
      { binding: 2, resource: { buffer: cameraBuffer, size: cameraBindingSize } }
    ]
  })
}

/**
 * @param {import("../../../core/index.js").WebGLRenderDevice} device
 * @param {ViewDebugPipeline} pipelineState
 * @param {CachedTexture} source
 * @param {import("../../../core/resources/index.js").GPUSampler} sampler
 * @param {import("../../../core/resources/index.js").GPUBuffer} cameraBuffer
 * @param {number} cameraBindingSize
 * @param {import("../../../core/resources/index.js").GPUBuffer} clusterHeaderBuffer
 * @param {number} clusterHeaderBindingSize
 */
function createClusterBindGroup(
  device,
  pipelineState,
  source,
  sampler,
  cameraBuffer,
  cameraBindingSize,
  clusterHeaderBuffer,
  clusterHeaderBindingSize
) {
  return device.createBindGroup({
    label: "ViewDebugClustersBindGroup",
    layout: pipelineState.clusterBindGroupLayout,
    entries: [
      { binding: 0, resource: { view: source.view } },
      { binding: 1, resource: { sampler } },
      { binding: 2, resource: { buffer: cameraBuffer, size: cameraBindingSize } },
      { binding: 3, resource: { buffer: clusterHeaderBuffer, size: clusterHeaderBindingSize } }
    ]
  })
}
