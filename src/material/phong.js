import { Material } from "./material.js"
import { BlendParams } from "../core/index.js"
import { AlphaMaskMode, OpaqueMode, TransparentMode } from "./alphablend.js"
import { CullFace, FrontFaceDirection } from "../constants/index.js"
import { Color } from "../math/index.js"
import { basicVertex, phongFragment, phongPrepassFragment } from "../shader/index.js"
import { Sampler, Texture } from "../texture/index.js"
import { ShaderSourceType } from "../core/shader.js"

export class PhongMaterial extends Material {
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
   * @param {PhongMaterialOptions} param0 
   */
  constructor({
    color = new Color(1, 1, 1),
    mainTexture = undefined,
    mainSampler = undefined,
    specularStrength = 0.5,
    specularShininess = 32,
  } = {}) {
    super()
    this.color = color
    this.mainTexture = mainTexture
    this.mainSampler = mainSampler
    this.specularStrength = specularStrength
    this.specularShininess = specularShininess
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
    const {
      color,
      specularShininess,
      specularStrength
    } = this
    const alphaCutoff = this.alphaBlend instanceof AlphaMaskMode ? this.alphaBlend.cutoff : 0.5
    const floats = new Float32Array(data.buffer, data.byteOffset, 7)

    floats[0] = color.r
    floats[1] = color.g
    floats[2] = color.b
    floats[3] = color.a
    floats[4] = specularShininess
    floats[5] = specularStrength
    floats[6] = alphaCutoff
  }

  /** @override */
  getPipelineBits() {
    const alphaBlendMode = this.alphaBlendMode()
    let bits = PhongMaterialKey.None
    if (this.cullFace === CullFace.Front) bits |= PhongMaterialKey.CullFaceFront
    else if (this.cullFace === CullFace.Back) bits |= PhongMaterialKey.CullFaceBack
    else if (this.cullFace === CullFace.FrontAndBack) bits |= PhongMaterialKey.CullFaceBoth
    if (this.depthWrite && !(alphaBlendMode instanceof TransparentMode)) bits |= PhongMaterialKey.DepthWrite
    if (this.frontFace === FrontFaceDirection.CW) bits |= PhongMaterialKey.FrontFaceCW
    if (alphaBlendMode instanceof AlphaMaskMode) bits |= PhongMaterialKey.AlphaBlendMask
    else if (alphaBlendMode instanceof TransparentMode) bits |= PhongMaterialKey.AlphaBlendTransparent
    return bits
  }

  /**
   * @returns {[string, number, Texture | undefined, Sampler | undefined][]}
   * @override
   */
  getTextures() {
    return [['mainTexture', 0, this.mainTexture, this.mainSampler]]
  }

  /**
   * @override
   * @returns {[string, ShaderSourceType]}
   */
  static vertex() {
    return [basicVertex, ShaderSourceType.WESL]
  }

  /**
   * @override
   * @returns {[string, ShaderSourceType]}
   */
  static fragment() {
    return [phongFragment, ShaderSourceType.WESL]
  }

  /**
   * @override
   * @returns {[string, ShaderSourceType]}
   */
  static prepassFragment() {
    return [phongPrepassFragment, ShaderSourceType.WESL]
  }

  /**
   * @override
   * @param {bigint} pipelineBits
   * @param {import("./material.js").MaterialSpecializeDescriptor} descriptor
   */
  static specialize(pipelineBits, descriptor) {
    const cullBits = pipelineBits & PhongMaterialKey.CullFaceBoth
    if (cullBits === PhongMaterialKey.CullFaceFront) descriptor.cullFace = CullFace.Front
    else if (cullBits === PhongMaterialKey.CullFaceBack) descriptor.cullFace = CullFace.Back
    else if (cullBits === PhongMaterialKey.CullFaceBoth) descriptor.cullFace = CullFace.FrontAndBack
    else descriptor.cullFace = CullFace.None
    descriptor.frontFace = pipelineBits & PhongMaterialKey.FrontFaceCW ? FrontFaceDirection.CW : FrontFaceDirection.CCW
    const isDepthWrite = Boolean(pipelineBits & PhongMaterialKey.DepthWrite)
    const isMask = Boolean(pipelineBits & PhongMaterialKey.AlphaBlendMask)
    const isTransparent = Boolean(pipelineBits & PhongMaterialKey.AlphaBlendTransparent)
    descriptor.depthWrite = isDepthWrite && !isTransparent
    const target = descriptor.fragment?.targets?.[0]
    if (target) {
      target.blend = isTransparent ? {
        color: BlendParams.AlphaBlend,
        alpha: BlendParams.PremultiplyAlpha
      } : undefined
    }
    const defines = descriptor.fragment?.source?.defines
    if (isMask) defines?.set("ALPHA_MASK_MODE", true)
    else defines?.delete("ALPHA_MASK_MODE")
    if (isTransparent) defines?.set("ALPHA_TRANSPARENT_MODE", true)
    else defines?.delete("ALPHA_TRANSPARENT_MODE")
  }
}

const PhongMaterialKey = /** @type {const} */ ({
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
 * @typedef PhongMaterialOptions
 * @property {Color} [color]
 * @property {Texture} [mainTexture]
 * @property {Sampler} [mainSampler]
 * @property {number} [specularShininess]
 * @property {number} [specularStrength]
 */
