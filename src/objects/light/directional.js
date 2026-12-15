import { Color, Vector3 } from '../../math/index.js'
import { Object3D } from '../object3d.js'
import { CascadedShadow, OrthographicShadow } from './shadow/index.js'

export class DirectionalLight extends Object3D {
  static BlockSize = 12 * Float32Array.BYTES_PER_ELEMENT

  /** Illuminance at the surface in lux (lm/m²). */
  illuminance = 1.0
  color = new Color()

  /**
   * @type {OrthographicShadow | CascadedShadow | undefined}
   */
  shadow

  /**
   * Packs directional light data at the given byte offset.
   *
   * @param {DataView} data
   * @param {number} offset
   */
  pack(data, offset) {
    const direction = this.transform.world.transformWithoutTranslation(new Vector3(0, 0, -1))

    data.setFloat32(offset, this.color.r, true)
    data.setFloat32(offset + 4, this.color.g, true)
    data.setFloat32(offset + 8, this.color.b, true)
    data.setFloat32(offset + 12, this.color.a, true)
    data.setFloat32(offset + 16, direction.x, true)
    data.setFloat32(offset + 20, direction.y, true)
    data.setFloat32(offset + 24, direction.z, true)
    data.setFloat32(offset + 28, this.illuminance, true)
  }

  /**
   * @override
   * @param {DirectionalLight} object
   * @param {Map<Object3D, Object3D>} [entityMap]
   */
  copy(object, entityMap) {
    super.copy(/** @type {any} */ (object), entityMap)
    this.illuminance = object.illuminance
    this.color.copy(object.color)
    this.shadow = object.shadow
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
