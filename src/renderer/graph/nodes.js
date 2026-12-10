/** @import { RenderGraphContext } from "./rendergraph.js" */
import { assert } from "../../utils/index.js"
import { View } from "../core/index.js"
import { Views } from "../views.js"
import {
  MeshInstanceBindGroups,
  MeshInstancePhaseBindGroup,
  ViewUniformBuffer
} from "../resources/index.js"
import { snapUp } from "../../math/index.js"
import { BoneTextureResource } from "../../plugins/meshmaterial/resources/index.js"

export class SortViewsNode {
  subgraph() {
    return undefined
  }

  /**
   * @param {RenderGraphContext} context
   */
  execute(context) {
    const { renderDevice, renderer } = context
    const views = renderer.getResource(Views)
    const viewUniformBuffer = renderer.getResource(ViewUniformBuffer)

    assert(views, "Views resource missing")
    assert(viewUniformBuffer, "ViewUniformBuffer resource missing")

    const alignment = renderDevice.limits.minUniformBufferOffsetAlignment
    const sorted = views.items()
      .map((view, index) => ({ view, index }))
      .sort((a, b) => {
        const order = a.view.order - b.view.order

        if (order !== 0) {
          return order
        }

        return a.index - b.index
      })
      .map((entry) => entry.view)

    views.clear()
    views.push(...sorted)

    const orderedViews = views.items()
    const stride = snapUp(View.BlockSize, alignment)
    const data = new ArrayBuffer(orderedViews.length * stride)

    for (let i = 0; i < orderedViews.length; i++) {
      const view = /**@type {View}*/(orderedViews[i])
      view.getData(new DataView(data, i * stride, stride))
    }

    viewUniformBuffer.buffer.data = data
  }
}

export class PrepareMeshInstanceBindGroupsNode {
  subgraph() {
    return undefined
  }

  /**
   * @param {RenderGraphContext} context
   */
  execute(context) {
    const { renderer, renderDevice } = context
    const views = renderer.getResource(Views)
    const meshInstanceBindGroups = renderer.getResource(MeshInstanceBindGroups)
    const boneTexture = renderer.getResource(BoneTextureResource)
    const caches = renderer.caches

    assert(views, "Views resource missing")
    assert(meshInstanceBindGroups, "MeshInstanceBindGroups resource missing")
    const boneSampler = renderer.defaults.textureNearestSampler

    const viewItems = views.items()

    for (let i = 0; i < viewItems.length; i++) {
      const view = /** @type {View} */ (viewItems[i])
      const object = view.object

      if (!object) {
        continue
      }

      const entry = meshInstanceBindGroups.getOrSet(object)

      prepareMeshInstancePhaseBindGroupState(renderDevice, caches, meshInstanceBindGroups, entry.opaque3D, boneTexture?.texture, boneSampler)
      prepareMeshInstancePhaseBindGroupState(renderDevice, caches, meshInstanceBindGroups, entry.alphaMask3D, boneTexture?.texture, boneSampler)
      prepareMeshInstancePhaseBindGroupState(renderDevice, caches, meshInstanceBindGroups, entry.transparent3D, boneTexture?.texture, boneSampler)
      prepareMeshInstancePhaseBindGroupState(renderDevice, caches, meshInstanceBindGroups, entry.opaque2D, boneTexture?.texture, boneSampler)
      prepareMeshInstancePhaseBindGroupState(renderDevice, caches, meshInstanceBindGroups, entry.alphaMask2D, boneTexture?.texture, boneSampler)
      prepareMeshInstancePhaseBindGroupState(renderDevice, caches, meshInstanceBindGroups, entry.transparent2D, boneTexture?.texture, boneSampler)
    }
  }
}


/**
 * Prepares a phase-local mesh-instance bind group before rendering starts.
 *
 * @param {import("../../core/index.js").WebGLRenderDevice} device
 * @param {import("../../caches/index.js").Caches} caches
 * @param {MeshInstanceBindGroups} meshInstanceBindGroups
 * @param {MeshInstancePhaseBindGroup} phaseState
 * @param {import("../../texture/index.js").Texture | undefined} boneTexture
 * @param {import("../../texture/index.js").Sampler} boneSampler
 * @returns {boolean}
 */
export function prepareMeshInstancePhaseBindGroupState(device, caches, meshInstanceBindGroups, phaseState, boneTexture, boneSampler) {
  const instanceCount = phaseState.instances.length

  if (instanceCount === 0) {
    return false
  }

  assert(boneTexture, "BoneTextureResource missing")
  phaseState.reserve(instanceCount)
  const bindGroupLayout = meshInstanceBindGroups.getBindGroupLayout(device)
  for (let i = 0; i < instanceCount; i++) {
    const meshInstance = phaseState.instances[i]

    assert(meshInstance, "Mesh instance uniform missing")
    phaseState.setData(i, meshInstance)
  }

  phaseState.getBindGroup(device, caches, bindGroupLayout, boneTexture, boneSampler)

  return true
}
