/** @import { Camera } from "../../../objects/index.js" */
/** @import { Texture } from "../../../texture/index.js" */
import { TextureFormat } from "../../../constants/index.js"
import { UniformBuffer } from "../../../core/resources/index.js"

/** @typedef {{ raw: Texture, filtered: Texture }} SSAOTarget */

export class SSAOTextures {
  /** @type {Map<Camera, SSAOTarget>} */
  targets = new Map()

  /** @param {Camera} camera */
  get(camera) {
    return this.targets.get(camera)?.filtered
  }

  /**
   * @param {Camera} camera
   * @param {number} width
   * @param {number} height
   * @param {import("../RenderTarget2DPool.js").Texture2DPool} pool
   * @returns {SSAOTarget}
   */
  getOrSet(camera, width, height, pool) {
    const current = this.targets.get(camera)
    if (
      current &&
      current.raw.width === width && current.raw.height === height && current.raw.format === TextureFormat.R8Unorm &&
      current.filtered.width === width && current.filtered.height === height && current.filtered.format === TextureFormat.R8Unorm
    ) return current

    if (current) {
      pool.recycle(current.raw)
      pool.recycle(current.filtered)
    }

    const descriptor = { width, height, depth: 1, format: TextureFormat.R8Unorm }
    const target = {
      raw: pool.get(descriptor),
      filtered: pool.get(descriptor)
    }
    this.targets.set(camera, target)
    return target
  }

  /** @param {Set<Camera>} cameras @param {import("../RenderTarget2DPool.js").Texture2DPool} pool */
  retain(cameras, pool) {
    for (const [camera, target] of this.targets) {
      if (cameras.has(camera)) continue
      pool.recycle(target.raw)
      pool.recycle(target.filtered)
      this.targets.delete(camera)
    }
  }
}

export class SSAOSettingsBuffers {
  /** @type {WeakMap<Camera, UniformBuffer>} */
  buffers = new WeakMap()

  /** @param {Camera} camera @returns {UniformBuffer} */
  getOrSet(camera) {
    let buffer = this.buffers.get(camera)
    if (!buffer) {
      buffer = new UniformBuffer()
      this.buffers.set(camera, buffer)
    }
    return buffer
  }
}
