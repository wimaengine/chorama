import { Camera } from "../../../objects/index.js"
import { View, Views, ViewBindGroups } from "../../../renderer/index.js"
import { assert } from "../../../utils/index.js"
import { snapUp } from "../../../math/index.js"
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
    view.viewport.offset.x * width,
    view.viewport.offset.y * height,
    view.viewport.size.x * width,
    view.viewport.size.y * height
  )
  pass.setScissorRect(
    (view.scissor || view.viewport).offset.x * width,
    (view.scissor || view.viewport).offset.y * height,
    (view.scissor || view.viewport).size.x * width,
    (view.scissor || view.viewport).size.y * height
  )

  const alignment = device.limits.minUniformBufferOffsetAlignment
  const dynamicOffset = viewIndex * snapUp(View.BlockSize, alignment)
  pass.setBindGroup(0, viewBindGroups.getOrSet(device, object).createBindGroup(device, caches), [dynamicOffset])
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
