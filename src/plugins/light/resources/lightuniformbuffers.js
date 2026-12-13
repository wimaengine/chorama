import { UniformBuffer } from "../../../core/resources/index.js"
import { DirectionalLight } from "../../../objects/index.js"
import { Texture } from "../../../texture/index.js"
import { TextureFormat, TextureType } from "../../../constants/index.js"

const FLOAT_BYTES = Float32Array.BYTES_PER_ELEMENT
const HEADER_SIZE = 4 * FLOAT_BYTES

export class AmbientLightUniformBuffer {
  static BlockSize = 8 * FLOAT_BYTES

  /**
   * Backing CPU-side buffer used by the renderer's GPU cache.
   * @readonly
   * @type {UniformBuffer}
   */
  buffer = new UniformBuffer(new ArrayBuffer(AmbientLightUniformBuffer.BlockSize))

  /**
   * Replaces the backing payload with the provided fixed-size data.
   *
   * @param {ArrayBuffer} data
   */
  setData(data) {
    this.buffer.data = data
  }
}

export class DirectionalLightUniformBuffer {
  /**
   * @param {import("../../../core/index.js").WebGLRenderDevice} renderDevice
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

  /**
   * @type {Map<import("../../../objects/index.js").Object3D, UniformBuffer>}
   */
  buffers = new Map()

  /**
   * @param {import("../../../objects/index.js").Object3D} viewObject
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
   * Replaces one view's payload with the provided fixed-size data.
   *
   * @param {import("../../../objects/index.js").Object3D} viewObject
   * @param {ArrayBuffer} data
   */
  setData(viewObject, data) {
    this.getOrSet(viewObject).data = data
  }
}

/** Per-view float texture containing point and spot cluster items. */
export class ClusterItemsBuffer {
  static TexelsPerItem = 4
  static FloatsPerTexel = 4
  static FloatsPerItem = ClusterItemsBuffer.TexelsPerItem * ClusterItemsBuffer.FloatsPerTexel

  /**
   * Returns power-of-two dimensions that fit the header and all item texels.
   * @param {number} itemCount
   * @returns {{width: number, height: number}}
   */
  static getClusterItemTextureSize(itemCount) {
    const requiredTexels = 1 + itemCount * ClusterItemsBuffer.TexelsPerItem
    let width = 1
    let height = 1

    while (requiredTexels > width * height) {
      if (width <= height) width *= 2
      else height *= 2
    }

    return { width, height }
  }

  /**
   * Creates a level-zero texture payload sized for the requested number of items.
   * @param {number} itemCount
   * @returns {{data: ArrayBuffer, width: number, height: number}}
   */
  static createTextureData(itemCount) {
    const { width, height } = ClusterItemsBuffer.getClusterItemTextureSize(itemCount)
    const data = new ArrayBuffer(width * height * ClusterItemsBuffer.FloatsPerTexel * FLOAT_BYTES)
    return { data, width, height }
  }

  /**
   * @param {import("../../../core/index.js").WebGLRenderDevice} renderDevice
   */
  constructor(renderDevice) {
    const maxTextureDimension = 2 ** Math.floor(Math.log2(renderDevice.limits.maxTextureDimension2D))
    const maxTexels = maxTextureDimension * maxTextureDimension
    this.maxItems = Math.max(0, Math.floor((maxTexels - 1) / ClusterItemsBuffer.TexelsPerItem))
  }

  /** @type {number} */
  maxItems

  /**
   * @type {Map<import("../../../objects/index.js").Object3D, Texture>}
   */
  textures = new Map()

  /**
   * @param {import("../../../objects/index.js").Object3D} viewObject
   * @returns {Texture}
   */
  getOrSet(viewObject) {
    let texture = this.textures.get(viewObject)

    if (!texture) {
      texture = new Texture({
        type: TextureType.Texture2D,
        format: TextureFormat.RGBA32Float,
        width: 1,
        height: 1,
        data: [new ArrayBuffer(ClusterItemsBuffer.FloatsPerTexel * FLOAT_BYTES)]
      })
      this.textures.set(viewObject, texture)
    }

    return texture
  }

  /**
   * Sets the complete level-zero texture payload and its dimensions.
   * @param {import("../../../objects/index.js").Object3D} viewObject
   * @param {ArrayBuffer} data
   * @param {number} width
   * @param {number} height
   */
  setData(viewObject, data, width, height) {
    const texture = this.getOrSet(viewObject)
    texture.width = width
    texture.height = height
    texture.data = [data]
  }
}
