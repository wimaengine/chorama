import { TextureFormat, TextureType } from "../../../../constants/index.js"
import { Texture } from "../../../../texture/index.js"

const FLOAT_BYTES = Float32Array.BYTES_PER_ELEMENT

/** Per-view float texture containing point and spot cluster items. */
export class ClusterItemsBuffer {
  static TexelsPerItem = 4
  static FloatsPerTexel = 4
  static FloatsPerItem = ClusterItemsBuffer.TexelsPerItem * ClusterItemsBuffer.FloatsPerTexel

  /**
   * Returns power-of-two dimensions that fit the count header and all item texels.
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
   * @param {number} itemCount
   * @returns {{data: ArrayBuffer, width: number, height: number}}
   */
  static createTextureData(itemCount) {
    const { width, height } = ClusterItemsBuffer.getClusterItemTextureSize(itemCount)
    const data = new ArrayBuffer(width * height * ClusterItemsBuffer.FloatsPerTexel * FLOAT_BYTES)
    return { data, width, height }
  }

  /**
   * @param {import("../../../../core/index.js").WebGLRenderDevice} renderDevice
   */
  constructor(renderDevice) {
    const maxTextureDimension = 2 ** Math.floor(Math.log2(renderDevice.limits.maxTextureDimension2D))
    const maxTexels = maxTextureDimension * maxTextureDimension
    const maxTextureItems = Math.floor((maxTexels - 1) / ClusterItemsBuffer.TexelsPerItem)
    this.maxItems = Math.min(maxTextureItems, 2 ** 24)
  }

  /** @type {number} */
  maxItems

  /** @type {Map<import("../../../../objects/index.js").Object3D, Texture>} */
  textures = new Map()

  /**
   * @param {import("../../../../objects/index.js").Object3D} viewObject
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
   * @param {import("../../../../objects/index.js").Object3D} viewObject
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
