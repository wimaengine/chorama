import { UniformBuffer } from "../../../../core/resources/index.js"

const FLOAT_BYTES = Float32Array.BYTES_PER_ELEMENT

export class AmbientLightUniformBuffer {
  static BlockSize = 8 * FLOAT_BYTES

  /** @readonly @type {UniformBuffer} */
  buffer = new UniformBuffer(new ArrayBuffer(AmbientLightUniformBuffer.BlockSize))

  /**
   * @param {ArrayBuffer} data
   */
  setData(data) {
    this.buffer.data = data
  }
}
