import { UniformBuffer } from "../../../../core/resources/index.js"
import { Vector2, Vector3 } from "../../../../math/index.js"

/** Per-view grid header and packed cluster ranges: two logical uvec2 pairs per uvec4. */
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
    this.grid = new ClusterGrid()
  }

  /** @type {ClusterGrid} */
  grid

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


class ClusterGrid {
  /** @type {Vector3} Cluster counts along x, y, and z. */
  size

  constructor() {
    this.size = new Vector3(16, 16, 24)
  }

  get count() {
    return this.size.x * this.size.y * this.size.z
  }

  getClusterTileSizeNDC() {
    return new Vector2(2 / this.size.x, 2 / this.size.y)
  }
}
