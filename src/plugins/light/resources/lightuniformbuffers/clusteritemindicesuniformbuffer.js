import { UniformBuffer } from "../../../../core/resources/index.js"

/** Per-view uniform buffer containing compact cluster-to-item indices. */
export class ClusterItemIndicesUniformBuffer {
  /**
   * @param {import("../../../../core/index.js").WebGLRenderDevice} renderDevice
   */
  constructor(renderDevice) {
    this.maxVectors = Math.floor(renderDevice.limits.maxUniformBufferBindingSize / (4 * Uint32Array.BYTES_PER_ELEMENT))
    this.blockSize = this.maxVectors * 4 * Uint32Array.BYTES_PER_ELEMENT
  }

  /** @type {number} */
  maxVectors

  /** @type {number} */
  blockSize

  /** @type {Map<import("../../../../objects/index.js").Object3D, UniformBuffer>} */
  buffers = new Map()

  /**
   * @param {import("../../../../objects/index.js").Object3D} viewObject
   * @returns {UniformBuffer}
   */
  getOrSet(viewObject) {
    let buffer = this.buffers.get(viewObject)
    if (!buffer) {
      buffer = new UniformBuffer(new ArrayBuffer(this.blockSize))
      this.buffers.set(viewObject, buffer)
    }
    return buffer
  }

  /**
   * @param {import("../../../../objects/index.js").Object3D} viewObject
   * @param {ArrayBuffer} data
   */
  setData(viewObject, data) {
    this.getOrSet(viewObject).data = data
  }
}
