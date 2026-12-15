import { Color } from '../../math/index.js'
import { Object3D } from '../object3d.js'

export class AmbientLight extends Object3D {
  intensity = 1
  color = new Color(1, 1, 1)

  /**
   * Packs ambient light data at the given byte offset.
   *
   * @param {DataView} data
   * @param {number} offset
   */
  pack(data, offset) {
    data.setFloat32(offset, this.intensity, true)
    data.setFloat32(offset + 4 * Float32Array.BYTES_PER_ELEMENT, this.color.r, true)
    data.setFloat32(offset + 5 * Float32Array.BYTES_PER_ELEMENT, this.color.g, true)
    data.setFloat32(offset + 6 * Float32Array.BYTES_PER_ELEMENT, this.color.b, true)
    data.setFloat32(offset + 7 * Float32Array.BYTES_PER_ELEMENT, this.color.a, true)
  }

  /**
   * @override
   * @param {AmbientLight} object
   * @param {Map<Object3D, Object3D>} [entityMap]
   */
  copy(object, entityMap) {
    super.copy(/** @type {any} */ (object), entityMap)
    this.intensity = object.intensity
    this.color.copy(object.color)
    return this
  }

  /**
   * @override
   * @param {Map<Object3D, Object3D>} [entityMap]
   * @returns {this}
   */
  clone(entityMap) {
    return super.clone(entityMap)
  }
}
