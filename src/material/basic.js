import { Material } from "./material.js"
import { BlendParams } from "../core/index.js"
import { AlphaMaskMode, OpaqueMode, TransparentMode } from "./alphablend.js"
import { CullFace, FrontFaceDirection } from "../constants/index.js"
import { Color } from "../math/index.js"
import { basicVertex, basicFragment, basicPrepassFragment } from "../shader/index.js"
import { Texture } from "../texture/index.js"
import { Sampler } from "../texture/sampler.js"
import { ShaderSourceType } from "../core/shader.js"

export class BasicMaterial extends Material {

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
   * @param {BasicMaterialOptions} param0 
   */
  constructor({
    color = new Color(1, 1, 1),
    mainTexture = undefined,
    mainSampler = undefined
  } = {}) {
    super()
    this.color = color
    this.mainTexture = mainTexture
    this.mainSampler = mainSampler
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
    let bits = BasicMaterialKey.None
    if (this.cullFace === CullFace.Front) bits |= BasicMaterialKey.CullFaceFront
    else if (this.cullFace === CullFace.Back) bits |= BasicMaterialKey.CullFaceBack
    else if (this.cullFace === CullFace.FrontAndBack) bits |= BasicMaterialKey.CullFaceBoth
    if (this.depthWrite && !(alphaBlendMode instanceof TransparentMode)) bits |= BasicMaterialKey.DepthWrite
    if (this.frontFace === FrontFaceDirection.CW) bits |= BasicMaterialKey.FrontFaceCW
    if (alphaBlendMode instanceof AlphaMaskMode) bits |= BasicMaterialKey.AlphaBlendMask
    else if (alphaBlendMode instanceof TransparentMode) bits |= BasicMaterialKey.AlphaBlendTransparent
    return bits
  }


  /**
   * @override
   * @returns {[string, number, Texture | undefined, Sampler | undefined][]}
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
    return [basicFragment, ShaderSourceType.WESL]
  }

  /**
   * @override
   * @returns {[string, ShaderSourceType]}
   */
  static prepassFragment() {
    return [basicPrepassFragment, ShaderSourceType.WESL]
  }

  /**
   * @override
   * @param {bigint} pipelineBits
   * @param {import("./material.js").MaterialSpecializeDescriptor} descriptor
   */
  static specialize(pipelineBits, descriptor) {
    const cullBits = pipelineBits & BasicMaterialKey.CullFaceBoth
    if (cullBits === BasicMaterialKey.CullFaceFront) descriptor.cullFace = CullFace.Front
    else if (cullBits === BasicMaterialKey.CullFaceBack) descriptor.cullFace = CullFace.Back
    else if (cullBits === BasicMaterialKey.CullFaceBoth) descriptor.cullFace = CullFace.FrontAndBack
    else descriptor.cullFace = CullFace.None
    descriptor.frontFace = pipelineBits & BasicMaterialKey.FrontFaceCW ? FrontFaceDirection.CW : FrontFaceDirection.CCW
    const isDepthWrite = Boolean(pipelineBits & BasicMaterialKey.DepthWrite)
    const isMask = Boolean(pipelineBits & BasicMaterialKey.AlphaBlendMask)
    const isTransparent = Boolean(pipelineBits & BasicMaterialKey.AlphaBlendTransparent)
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

const BasicMaterialKey = /** @type {const} */ ({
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
 * @typedef BasicMaterialOptions
 * @property {Color} [color]
 * @property {Texture | undefined} [mainTexture]
 * @property {Sampler | undefined} [mainSampler]
 */
