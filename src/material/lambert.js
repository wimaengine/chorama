import { Material } from "./material.js"
import { AlphaMaskMode, OpaqueMode, TransparentMode } from "./alphablend.js"
import { BlendParams } from "../core/index.js"
import { CullFace, FrontFaceDirection } from "../constants/index.js"
import { Color } from "../math/index.js"
import { basicVertex, lambertFragment, lambertPrepassFragment } from "../shader/index.js"
import { Texture, Sampler } from "../texture/index.js"
import { ShaderSourceType } from "../core/shader.js"

export class LambertMaterial extends Material {
  /** @type {FrontFaceDirection} */
  frontFace = FrontFaceDirection.CCW
  /** @type {CullFace} */
  cullFace = CullFace.Back
  depthWrite = true

  /**
   * @type {Color}
   */
  color

  /**
   * @type {Texture | undefined}
   */
  mainTexture

  /**
   * @type {Sampler | undefined}
   */
  mainSampler

  /**
   * @type {import("./alphablend.js").AlphaBlend}
   */
  alphaBlend = new OpaqueMode()

  /**
   * @param {LambertMaterialOptions} param0 
   */
  constructor({
    mainTexture = undefined,
    mainSampler = undefined,
    color = new Color(1, 1, 1)
  } = {}) {
    super()
    this.color = color
    this.mainTexture = mainTexture
    this.mainSampler = mainSampler
  }

  /**
   * @override
   * @returns {[string, ShaderSourceType]}
   */
  vertex() {
    return [basicVertex, ShaderSourceType.WESL]
  }

  /**
   * @override
   * @returns {[string, ShaderSourceType]}
   */
  fragment() {
    return [lambertFragment, ShaderSourceType.WESL]
  }

  /**
   * @override
   * @returns {[string, ShaderSourceType]}
   */
  prepassFragment() {
    return [lambertPrepassFragment, ShaderSourceType.WESL]
  }

  /**
   * @override
   */
  getmainTexture() {
    return this.mainTexture
  }

  /**
   * @override
   * @returns {import("./alphablend.js").AlphaBlend}
   */
  alphaBlendMode() {
    return this.alphaBlend
  }

  /**
   * @override
   * @param {DataView} data
   */
  getData(data) {
    const { color } = this
    const alphaCutoff = this.alphaBlend instanceof AlphaMaskMode ? this.alphaBlend.cutoff : 0.5
    const floats = new Float32Array(data.buffer, data.byteOffset, 5)

    floats[0] = color.r
    floats[1] = color.g
    floats[2] = color.b
    floats[3] = color.a
    floats[4] = alphaCutoff
  }

  /** @override */
  getPipelineBits() {
    const alphaBlendMode = this.alphaBlendMode()
    let bits = LambertMaterialKey.None
    if (this.cullFace === CullFace.Front) bits |= LambertMaterialKey.CullFaceFront
    else if (this.cullFace === CullFace.Back) bits |= LambertMaterialKey.CullFaceBack
    else if (this.cullFace === CullFace.FrontAndBack) bits |= LambertMaterialKey.CullFaceBoth
    if (this.depthWrite && !(alphaBlendMode instanceof TransparentMode)) bits |= LambertMaterialKey.DepthWrite
    if (this.frontFace === FrontFaceDirection.CW) bits |= LambertMaterialKey.FrontFaceCW
    if (alphaBlendMode instanceof AlphaMaskMode) bits |= LambertMaterialKey.AlphaBlendMask
    else if (alphaBlendMode instanceof TransparentMode) bits |= LambertMaterialKey.AlphaBlendTransparent
    return bits
  }

  /**
   * @override
   * @param {import("./material.js").MaterialSpecializeDescriptor} descriptor
   */
  specialize(descriptor) {
    const alphaBlendMode = this.alphaBlendMode()
    const isTransparent = alphaBlendMode instanceof TransparentMode
    descriptor.cullFace = this.cullFace
    descriptor.frontFace = this.frontFace
    descriptor.depthWrite = isTransparent ? false : this.depthWrite
    const target = descriptor.fragment?.targets?.[0]
    if (target) {
      target.blend = isTransparent ? {
        color: BlendParams.AlphaBlend,
        alpha: BlendParams.PremultiplyAlpha
      } : undefined
    }
    if (alphaBlendMode instanceof AlphaMaskMode) descriptor.fragment?.source?.defines.set("ALPHA_MASK_MODE", true)
    else descriptor.fragment?.source?.defines.delete("ALPHA_MASK_MODE")
    if (isTransparent) descriptor.fragment?.source?.defines.set("ALPHA_TRANSPARENT_MODE", true)
  }

  /**
   * @returns {[string, number, Texture | undefined, Sampler | undefined][]}
   * @override
   */
  getTextures() {
    return [['mainTexture', 0, this.mainTexture, this.mainSampler]]
  }
}

const LambertMaterialKey = /** @type {const} */ ({
  None: 0n,
  CullFaceFront: 1n << 0n,
  CullFaceBack: 2n << 0n,
  CullFaceBoth: 3n << 0n,
  FrontFaceCW: 1n << 2n,
  DepthWrite: 1n << 3n,
  AlphaBlendMask: 1n << 4n,
  AlphaBlendTransparent: 2n << 4n
})

/**
 * @typedef LambertMaterialOptions
 * @property {Color} [color]
 * @property {Texture} [mainTexture]
 * @property {Sampler} [mainSampler]
 */
