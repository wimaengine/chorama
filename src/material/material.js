import {
  CullFace,
  FrontFaceDirection
} from "../constants/index.js"
import { abstractClass, abstractMethod } from "../utils/index.js"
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
   * @returns {[string, ShaderSourceType]}
   */
  vertex() {
    abstractMethod(this, Material, Material.prototype.vertex)
  }

  /**
   * @returns {[string, ShaderSourceType]}
   */
  fragment() {
    abstractMethod(this, Material, Material.prototype.fragment)
  }

  /**
   * Returns the vertex shader used by camera and shadow prepasses.
   * @returns {[string, ShaderSourceType]}
   */
  prepassVertex() {
    return this.vertex()
  }

  /**
   * Returns the fragment shader used by camera and shadow prepasses.
   * @returns {[string, ShaderSourceType]}
   */
  prepassFragment() {
    return this.fragment()
  }

  /**
   * Returns the material's primary color texture, when one exists.
   * @returns {import("../texture/index.js").Texture | undefined}
   */
  getmainTexture() {
    return undefined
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

  /**
   * @param {MaterialSpecializeDescriptor} _descriptor
   */
  specialize(_descriptor) {}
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
