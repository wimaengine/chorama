import { UniformBuffer } from "../../../../core/resources/index.js"

/** Per-view GPU header (grid dimensions and ranges): two uvec2 ranges per uvec4. */
export class ClusterHeadersUniformBuffer {
  static HeaderBytes = 4 * Uint32Array.BYTES_PER_ELEMENT
  static VectorBytes = 4 * Uint32Array.BYTES_PER_ELEMENT

  /**
   * @param {import("../../../../core/index.js").WebGLRenderDevice} renderDevice
   */
  constructor(renderDevice) {
    this.maxVectors = Math.floor(
      (renderDevice.limits.maxUniformBufferBindingSize - ClusterHeadersUniformBuffer.HeaderBytes) /
      ClusterHeadersUniformBuffer.VectorBytes
    )
    this.blockSize = ClusterHeadersUniformBuffer.HeaderBytes + this.maxVectors * ClusterHeadersUniformBuffer.VectorBytes
  }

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
