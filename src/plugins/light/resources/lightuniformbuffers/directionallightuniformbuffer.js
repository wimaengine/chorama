import { UniformBuffer } from "../../../../core/resources/index.js"
import { DirectionalLight } from "../../../../objects/index.js"

const FLOAT_BYTES = Float32Array.BYTES_PER_ELEMENT
const HEADER_SIZE = 4 * FLOAT_BYTES

export class DirectionalLightUniformBuffer {
  /**
   * @param {import("../../../../core/index.js").WebGLRenderDevice} renderDevice
   */
  constructor(renderDevice) {
    this.maxLights = Math.floor(
      (renderDevice.limits.maxUniformBufferBindingSize - HEADER_SIZE) / DirectionalLight.BlockSize
    )
    this.blockSize = HEADER_SIZE + this.maxLights * DirectionalLight.BlockSize
  }

  /** @type {number} */
  maxLights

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
