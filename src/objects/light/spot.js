import { Color, Vector3 } from '../../math/index.js'
import { Object3D } from '../object3d.js'
import { SpotLightShadow } from './shadow/index.js'

export class SpotLight extends Object3D {
  static BlockSize = 16 * Float32Array.BYTES_PER_ELEMENT

  /**
   * Luminous intensity in candela (lm/sr).
   * @type {number}
   */
  intensity = 1.0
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
   * Distance attenuation exponent: 2 is inverse-square, 1 is inverse, and 0 has no distance decay.
   * @type {number}
   */
  decay = 2.0
  /**
   * @type {number}
   */
  innerAngle = 0
  /**
   * @type {number}
   */
  outerAngle = Math.PI / 2
  /**
   * @type {SpotLightShadow | undefined}
   */
  shadow

  /**
   * Packs the spot light cluster item at the given byte offset.
   *
   * @param {DataView} data
   * @param {number} offset
   */
  pack(data, offset) {
    const direction = this.transform.world.transformWithoutTranslation(
      new Vector3(0, 0, -1)
    )
    const halfInnerAngle = this.innerAngle / 2
    const halfOuterAngle = this.outerAngle / 2
    const position = this.transform.world

    data.setFloat32(offset, this.color.r, true)
    data.setFloat32(offset + 4, this.color.g, true)
    data.setFloat32(offset + 8, this.color.b, true)
    data.setFloat32(offset + 16, position.x, true)
    data.setFloat32(offset + 20, position.y, true)
    data.setFloat32(offset + 24, position.z, true)
    data.setFloat32(offset + 28, this.intensity, true)
    data.setFloat32(offset + 32, direction.x, true)
    data.setFloat32(offset + 36, direction.y, true)
    data.setFloat32(offset + 40, direction.z, true)
    data.setFloat32(offset + 44, Math.max(0, this.range), true)
    data.setFloat32(offset + 48, this.decay, true)
    data.setFloat32(offset + 52, Math.cos(Math.min(halfInnerAngle, halfOuterAngle)), true)
    data.setFloat32(offset + 56, Math.cos(halfOuterAngle), true)
  }

  /**
   * @override
   * @param {SpotLight} object
   * @param {Map<Object3D, Object3D>} [entityMap]
   */
  copy(object, entityMap) {
    super.copy(/** @type {any} */ (object), entityMap)
    this.intensity = object.intensity
    this.color.copy(object.color)
    this.range = object.range
    this.decay = object.decay
    this.innerAngle = object.innerAngle
    this.outerAngle = object.outerAngle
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
   * Converts luminous flux in lumens to the spot's peak luminous intensity in candela.
   * Angles are full cone angles in radians; the conversion accounts for the spot's
   * squared linear-in-cosine falloff from the inner to outer cone.
   * @param {number} lumens
   * @param {number} innerAngle
   * @param {number} outerAngle
   * @returns {number}
   */
  static intensityFromLumens(lumens, innerAngle = 0, outerAngle = Math.PI / 2) {
    return lumens / getSpotLightEffectiveSolidAngle(innerAngle, outerAngle)
  }

  /**
   * Converts the spot's peak luminous intensity in candela to luminous flux in lumens.
   * Angles are full cone angles in radians.
   * @param {number} intensity
   * @param {number} innerAngle
   * @param {number} outerAngle
   * @returns {number}
   */
  static lumensFromIntensity(intensity, innerAngle = 0, outerAngle = Math.PI / 2) {
    return intensity * getSpotLightEffectiveSolidAngle(innerAngle, outerAngle)
  }
}

/**
 * Effective solid angle of a spot with a squared linear-in-cosine cone falloff.
 * @param {number} innerAngle Full inner cone angle in radians.
 * @param {number} outerAngle Full outer cone angle in radians.
 * @returns {number}
 */
function getSpotLightEffectiveSolidAngle(innerAngle, outerAngle) {
  const innerHalfAngle = Math.min(innerAngle, outerAngle) / 2
  const outerHalfAngle = Math.max(innerAngle, outerAngle) / 2
  const cosInner = Math.cos(innerHalfAngle)
  const cosOuter = Math.cos(outerHalfAngle)

  return 2 * Math.PI * (1 - cosInner + (cosInner - cosOuter) / 3)
}
