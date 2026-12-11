import { Camera } from "../../../objects/index.js"
import { View, Views, ViewBindGroups } from "../../../renderer/index.js"
import { assert } from "../../../utils/index.js"
import { snapUp } from "../../../math/index.js"
import { AmbientLightUniformBuffer } from "../../light/resources/lightuniformbuffers.js"
import { ShadowMap } from "../resources/index.js"

/**
 * @param {View} view
 * @param {number} viewIndex
 * @param {import("../../../core/index.js").WebGLRenderDevice} device
 * @param {import("../../../renderer/renderer.js").WebGLRenderer} renderer
 * @param {ViewBindGroups} viewBindGroups
 * @param {ShadowMap} shadowMap
 */
function renderItems(view, viewIndex, device, renderer, viewBindGroups, shadowMap) {
  if (!view.object || view.object instanceof Camera) {
    return
  }

  const object = view.object
  const { opaque3D: opaqueStage } = view
  const caches = renderer.caches
  const depthTexture = caches.getTexture(device, shadowMap.shadowAtlas)
  assert(depthTexture, "Shadow atlas depth texture missing")
  const { width, height } = depthTexture.texture

  const pass = device.createCommandEncoder().beginRenderPass({
    colorAttachments: [],
    depthStencilAttachment: {
      view: depthTexture.view,
      mipLevel: 0,
      layer: view.depthLayer,
      depthLoadOp: "load",
      depthStoreOp: "store"
    }
  })

  pass.setViewport(
    Math.round(view.viewport.offset.x * width),
    Math.round(view.viewport.offset.y * height),
    Math.round(view.viewport.size.x * width),
    Math.round(view.viewport.size.y * height)
  )
  const scissor = view.scissor || view.viewport
  pass.setScissorRect(
    Math.round(scissor.offset.x * width),
    Math.round(scissor.offset.y * height),
    Math.round(scissor.size.x * width),
    Math.round(scissor.size.y * height)
  )
  pass.clearDepth()

  const alignment = device.limits.minUniformBufferOffsetAlignment
  const viewDynamicOffset = viewIndex * snapUp(View.BlockSize, alignment)
  const ambientDynamicOffset = viewIndex * snapUp(AmbientLightUniformBuffer.BlockSize, alignment)
  const viewBindGroup = viewBindGroups.getOrSet(device, object).createBindGroup(device, caches)
  pass.setBindGroup(0, viewBindGroup, [viewDynamicOffset, ambientDynamicOffset])
  opaqueStage.renderItems(pass, renderer, view)
  pass.end()
}

export class ShadowOpaquePassNode {
  subgraph() {
    return undefined
  }

  /**
   * @param {import("../../../renderer/graph/index.js").RenderGraphContext} context
   */
  execute(context) {
    const { renderer, renderDevice } = context
    const views = renderer.getResource(Views)
    const viewBindGroups = renderer.getResource(ViewBindGroups)
    const shadowMap = renderer.getResource(ShadowMap)

    assert(views, "Views resource missing")
    assert(viewBindGroups, "ViewBindGroups resource missing")
    assert(shadowMap, "Shadow map resource missing")

    const viewsItems = views.items()
    for (let i = 0; i < viewsItems.length; i++) {
      renderItems(/** @type {View} */(viewsItems[i]), i, renderDevice, renderer, viewBindGroups, shadowMap)
    }
  }
}
