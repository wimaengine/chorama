import { Material } from "./material.js"
import { BlendParams } from "../core/index.js"
import { AlphaMaskMode, OpaqueMode, TransparentMode } from "./alphablend.js"
import { CullFace, FrontFaceDirection } from "../constants/index.js"
import { basicVertex, normalFragment, normalPrepass} from "../shader/index.js"
import { ShaderSourceType } from "../core/shader.js"

export class NormalMaterial extends Material {
  /** @type {FrontFaceDirection} */
  frontFace = FrontFaceDirection.CCW
  /** @type {CullFace} */
  cullFace = CullFace.Back
  depthWrite = true

  /**
   * @type {import("./alphablend.js").AlphaBlend}
   */
  alphaBlend = new OpaqueMode()

  constructor() {
    super()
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
   * @param {DataView} _data
   */
  getData(_data) {
  }

  /** @override */
  getPipelineBits() {
    const alphaBlendMode = this.alphaBlendMode()
    let bits = NormalMaterialKey.None
    if (this.cullFace === CullFace.Front) bits |= NormalMaterialKey.CullFaceFront
    else if (this.cullFace === CullFace.Back) bits |= NormalMaterialKey.CullFaceBack
    else if (this.cullFace === CullFace.FrontAndBack) bits |= NormalMaterialKey.CullFaceBoth
    if (this.depthWrite && !(alphaBlendMode instanceof TransparentMode)) bits |= NormalMaterialKey.DepthWrite
    if (this.frontFace === FrontFaceDirection.CW) bits |= NormalMaterialKey.FrontFaceCW
    if (alphaBlendMode instanceof AlphaMaskMode) bits |= NormalMaterialKey.AlphaBlendMask
    else if (alphaBlendMode instanceof TransparentMode) bits |= NormalMaterialKey.AlphaBlendTransparent
    return bits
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
    return [normalFragment, ShaderSourceType.WESL]
  }

  /**
   * @override
   * @returns {[string, ShaderSourceType]}
   */
  static prepassFragment() {
    return [normalPrepass, ShaderSourceType.WESL]
  }

  /**
   * @override
   * @param {bigint} pipelineBits
   * @param {import("./material.js").MaterialSpecializeDescriptor} descriptor
   */
  static specialize(pipelineBits, descriptor) {
    const cullBits = pipelineBits & NormalMaterialKey.CullFaceBoth
    if (cullBits === NormalMaterialKey.CullFaceFront) descriptor.cullFace = CullFace.Front
    else if (cullBits === NormalMaterialKey.CullFaceBack) descriptor.cullFace = CullFace.Back
    else if (cullBits === NormalMaterialKey.CullFaceBoth) descriptor.cullFace = CullFace.FrontAndBack
    else descriptor.cullFace = CullFace.None
    descriptor.frontFace = pipelineBits & NormalMaterialKey.FrontFaceCW ? FrontFaceDirection.CW : FrontFaceDirection.CCW
    const isDepthWrite = Boolean(pipelineBits & NormalMaterialKey.DepthWrite)
    const isMask = Boolean(pipelineBits & NormalMaterialKey.AlphaBlendMask)
    const isTransparent = Boolean(pipelineBits & NormalMaterialKey.AlphaBlendTransparent)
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

const NormalMaterialKey = /** @type {const} */ ({
  None: 0n,
  CullFaceFront: 1n << 0n,
  CullFaceBack: 2n << 0n,
  CullFaceBoth: 3n << 0n,
  FrontFaceCW: 1n << 2n,
  DepthWrite: 1n << 3n,
  AlphaBlendMask: 1n << 4n,
  AlphaBlendTransparent: 2n << 4n
})
