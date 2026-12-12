import {
  CullFace,
  FrontFaceDirection
} from "../constants/index.js"
import { abstractClass } from "../utils/index.js"
import { OpaqueMode } from "./alphablend.js"
/**
 * @import { ShaderSourceType } from "../core/shader.js"
 */


/**
 * @abstract
 */
export class Material {
  /**
   * Returns the material's alpha classification.
   * @returns {import("./alphablend.js").AlphaBlend}
   */
  alphaBlendMode() {
    return new OpaqueMode()
  }

  constructor(){
    abstractClass(this, Material)
  }
  /**
   * @returns {[string, number, import("../texture/index.js").Texture | undefined, import("../texture/index.js").Sampler | undefined][]}
   */
  getTextures() {
    return []
  }

  /**
   * @param {DataView} _data
   */
  getData(_data) {
    throw `Implement \`${this.constructor.name}.uploadUniforms()\``
  }

  /**
   * @returns {bigint}
   */
  getPipelineBits() {
    return 0n
  }

  /** @returns {[string, ShaderSourceType]} */
  static vertex() {
    throw `Implement \`${this.name}.vertex()\``
  }

  /** @returns {[string, ShaderSourceType]} */
  static fragment() {
    throw `Implement \`${this.name}.fragment()\``
  }

  /** @returns {[string, ShaderSourceType]} */
  static prepassVertex() {
    return this.vertex()
  }

  /** @returns {[string, ShaderSourceType]} */
  static prepassFragment() {
    return this.fragment()
  }

  /**
   * @param {bigint} _pipelineBits
   * @param {MaterialSpecializeDescriptor} _descriptor
   */
  static specialize(_pipelineBits, _descriptor) {}
}

/**
 * Descriptor passed to `specialize()` before shaders are compiled.
 * @typedef {object} MaterialSpecializeDescriptor
 * @property {CullFace} [cullFace]
 * @property {FrontFaceDirection} [frontFace]
 * @property {boolean} [depthWrite]
 * @property {{
 *   source?: import("../core/shader.js").Shader,
 *   targets?: Array<{ format?: import("../constants/index.js").TextureFormat, blend?: unknown }>
 * }} [fragment]
 */
