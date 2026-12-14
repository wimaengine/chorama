/** @import { CachedTexture } from "../../../caches/index.js" */
import { Camera } from "../../../objects/index.js"
import { View, Views } from "../../../renderer/index.js"
import { ViewUniformBuffer } from "../../../renderer/resources/index.js"
import { snapUp } from "../../../math/index.js"
import { assert } from "../../../utils/index.js"
import { ViewDebugOutput, ViewDebugOutputType } from "../resources/index.js"
import { CameraColorTargets, PrePassTextures } from "../../camera/resources/index.js"
import { ViewDebugPipeline } from "../resources/index.js"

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
    const pipelineState = renderer.getResource(ViewDebugPipeline)
    const viewUniformBuffer = renderer.getResource(ViewUniformBuffer)

    assert(views, "Views resource missing")
    assert(output, "ViewDebugOutput resource missing")
    assert(colorTargets, "CameraColorTargets resource missing")
    assert(prePassTextures, "PrePassTextures resource missing")
    assert(pipelineState, "ViewDebugPipeline resource missing")
    assert(viewUniformBuffer, "ViewUniformBuffer resource missing")

    if (output.type === ViewDebugOutputType.None) {
      return
    }

    const colorPipeline = renderer.caches.getRenderPipeline(pipelineState.colorPipelineId)
    const depthPipeline = renderer.caches.getRenderPipeline(pipelineState.depthPipelineId)
    const sampler = renderer.caches.getSampler(renderDevice, renderer.defaults.textureNearestSampler)
    const cameraBuffer = renderer.caches.getUniformBuffer(renderDevice, viewUniformBuffer.buffer)
    const viewStride = snapUp(View.BlockSize, renderDevice.limits.minUniformBufferOffsetAlignment)

    if (!colorPipeline || !depthPipeline) {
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

      const camera = view.object
      const cameraColorTarget = colorTargets.get(camera)
      const sourceTexture = getDebugTexture(output.type, view, prePassTextures)

      if (!cameraColorTarget || !sourceTexture) {
        continue
      }

      const source = renderer.caches.getTexture(renderDevice, sourceTexture)
      const isDepth = output.type === ViewDebugOutputType.ViewDepth || output.type === ViewDebugOutputType.DepthPrepass
      const bindGroup = isDepth
        ? createDepthBindGroup(renderDevice, pipelineState, source, sampler, cameraBuffer, View.BlockSize)
        : createColorBindGroup(renderDevice, pipelineState, source, sampler)
      const pipeline = isDepth ? depthPipeline : colorPipeline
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
      if (isDepth) {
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
 * @returns {import("../../../texture/index.js").Texture | undefined}
 */
function getDebugTexture(type, view, prePassTextures) {
  if (type === ViewDebugOutputType.ViewDepth) {
    return view.depthTexture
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
