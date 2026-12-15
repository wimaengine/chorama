import { Color } from '../../math/index.js'
import { Object3D } from '../object3d.js'
import { SpotLightShadow } from './shadow/index.js'

export class PointLight extends Object3D {
  static BlockSize = 12 * Float32Array.BYTES_PER_ELEMENT

  /**
   * @type {Color}
   */
  color = new Color()
  /**
   * Cutoff distance in meters; zero means no cutoff.
   * @type {number}
   */
  range = 0
  /**
   * Luminous intensity in candela (lm/sr).
   * @type {number}
   */
  intensity = 1.0
  /**
   * Distance attenuation exponent: 2 is inverse-square, 1 is inverse, and 0 has no distance decay.
   * @type {number}
   */
  decay = 2.0

  /**
   * @type {SpotLightShadow | undefined}
   */
  shadow

  /**
   * Packs the point light cluster item at the given byte offset.
   *
   * @param {DataView} data
   * @param {number} offset
   */
  pack(data, offset) {
    const position = this.transform.world

    data.setFloat32(offset, this.color.r, true)
    data.setFloat32(offset + 4, this.color.g, true)
    data.setFloat32(offset + 8, this.color.b, true)
    data.setFloat32(offset + 16, position.x, true)
    data.setFloat32(offset + 20, position.y, true)
    data.setFloat32(offset + 24, position.z, true)
    data.setFloat32(offset + 28, this.intensity, true)
    data.setFloat32(offset + 32, 0, true)
    data.setFloat32(offset + 36, 0, true)
    data.setFloat32(offset + 40, 0, true)
    data.setFloat32(offset + 44, Math.max(0, this.range), true)
    data.setFloat32(offset + 48, this.decay, true)
    data.setFloat32(offset + 52, 0, true)
    data.setFloat32(offset + 56, 0, true)
  }

  /**
   * @override
   * @param {PointLight} object
   * @param {Map<Object3D, Object3D>} [entityMap]
   */
  copy(object, entityMap) {
    super.copy(/** @type {any} */ (object), entityMap)
    this.color.copy(object.color)
    this.range = object.range
    this.intensity = object.intensity
    this.decay = object.decay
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

  /**
   * Converts luminous flux in lumens to isotropic luminous intensity in candela.
   * @param {number} lumens
   * @returns {number}
   */
  static intensityFromLumens(lumens) {
    return lumens / (4 * Math.PI)
  }

  /**
   * Converts isotropic luminous intensity in candela to luminous flux in lumens.
   * @param {number} intensity
   * @returns {number}
   */
  static lumensFromIntensity(intensity) {
    return intensity * 4 * Math.PI
  }
}
