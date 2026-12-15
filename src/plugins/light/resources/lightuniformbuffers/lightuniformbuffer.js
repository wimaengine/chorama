import { UniformBuffer } from "../../../../core/resources/index.js"

const FLOAT_BYTES = Float32Array.BYTES_PER_ELEMENT
const LIGHTS_HEADER_SIZE = 4 * FLOAT_BYTES
const LIGHT_PAYLOAD_SIZE = 3 * 4 * FLOAT_BYTES
const LIGHT_RECORD_SIZE = LIGHTS_HEADER_SIZE + LIGHT_PAYLOAD_SIZE

/** Per-camera tagged uniform array for ambient and directional lights. */
export class LightUniformBuffer {
  /** @type {number} */
  maxLights

  /** @type {number} */
  blockSize

  /** @type {Map<import("../../../../objects/index.js").Object3D, UniformBuffer>} */
  buffers = new Map()

  /**
   * @param {import("../../../../core/index.js").WebGLRenderDevice} renderDevice
   */
  constructor(renderDevice) {
    this.maxLights = Math.floor(
      (renderDevice.limits.maxUniformBufferBindingSize - LightUniformBuffer.HeaderSize) /
      LightUniformBuffer.RecordSize
    )
    this.blockSize = LightUniformBuffer.HeaderSize + this.maxLights * LightUniformBuffer.RecordSize
  }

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

  static HeaderSize = LIGHTS_HEADER_SIZE
  static PayloadSize = LIGHT_PAYLOAD_SIZE
  static RecordSize = LIGHT_RECORD_SIZE
}

/** @enum {number} */
export const LightKind = /** @type {const} */ ({
  Ambient: 0,
  Directional: 1
})
