import { TextureFormat, TextureType } from "../../../../constants/index.js"
import { Texture } from "../../../../texture/index.js"

/** Per-view uint texture containing packed cluster-to-item indices. */
export class ClusterItemIndicesBuffer {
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
        format: TextureFormat.R32Uint,
        width: 1,
        height: 1,
        data: [new ArrayBuffer(Uint32Array.BYTES_PER_ELEMENT)]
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

  /**
   * @param {number} indexCount
   * @returns {{width: number, height: number}}
   */
  static getTextureSize(indexCount) {
    let width = 1
    let height = 1
    while (indexCount > width * height) {
      if (width <= height) width *= 2
      else height *= 2
    }
    return { width, height }
  }
}
