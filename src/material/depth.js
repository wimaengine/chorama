import { Material } from "./material.js"
import { BlendParams } from "../core/index.js"
import { AlphaMaskMode, OpaqueMode, TransparentMode } from "./alphablend.js"
import { basicVertex, depthFragment, depthPrepassFragment } from "../shader/index.js"
import { Texture } from "../texture/index.js"
import { Sampler } from "../texture/sampler.js"
import { CullFace, FrontFaceDirection, TextureFilter } from "../constants/index.js"
import { ShaderSourceType } from "../core/shader.js"

// This should be a post processing effect as it renders the entire scene.
export class DepthMaterial extends Material {
  /** @type {FrontFaceDirection} */
  frontFace = FrontFaceDirection.CCW
  /** @type {CullFace} */
  cullFace = CullFace.Back
  depthWrite = true

  /**
   * @type {Texture | undefined}
   */
  depth

  near = 0.1

  far = 1000
  /**
   * @type {Sampler | undefined}
   */
  mainSampler

  /**
   * @type {import("./alphablend.js").AlphaBlend}
   */
  alphaBlend = new OpaqueMode()

  /**
   * @param {DepthMaterialOptions} options 
   */
  constructor({
    depth
  }) {
    super()
    this.depth = depth
    this.mainSampler = new Sampler({
      minificationFilter: TextureFilter.Nearest,
      magnificationFilter: TextureFilter.Nearest
    })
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
    const floats = new Float32Array(data.buffer, data.byteOffset, 2)

    floats[0] = this.near
    floats[1] = this.far
  }

  /** @override */
  getPipelineBits() {
    const alphaBlendMode = this.alphaBlendMode()
    let bits = DepthMaterialKey.None
    if (this.cullFace === CullFace.Front) bits |= DepthMaterialKey.CullFaceFront
    else if (this.cullFace === CullFace.Back) bits |= DepthMaterialKey.CullFaceBack
    else if (this.cullFace === CullFace.FrontAndBack) bits |= DepthMaterialKey.CullFaceBoth
    if (this.depthWrite && !(alphaBlendMode instanceof TransparentMode)) bits |= DepthMaterialKey.DepthWrite
    if (this.frontFace === FrontFaceDirection.CW) bits |= DepthMaterialKey.FrontFaceCW
    if (alphaBlendMode instanceof AlphaMaskMode) bits |= DepthMaterialKey.AlphaBlendMask
    else if (alphaBlendMode instanceof TransparentMode) bits |= DepthMaterialKey.AlphaBlendTransparent
    return bits
  }


  /**
   * @override
   * @returns {[string, number, Texture | undefined, Sampler | undefined][]}
   */
  getTextures() {
    return [['depth_texture', 0, this.depth, this.mainSampler]]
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
    return [depthFragment, ShaderSourceType.WESL]
  }

  /**
   * @override
   * @returns {[string, ShaderSourceType]}
   */
  static prepassFragment() {
    return [depthPrepassFragment, ShaderSourceType.WESL]
  }

  /**
   * @override
   * @param {bigint} pipelineBits
   * @param {import("./material.js").MaterialSpecializeDescriptor} descriptor
   */
  static specialize(pipelineBits, descriptor) {
    const cullBits = pipelineBits & DepthMaterialKey.CullFaceBoth
    if (cullBits === DepthMaterialKey.CullFaceFront) descriptor.cullFace = CullFace.Front
    else if (cullBits === DepthMaterialKey.CullFaceBack) descriptor.cullFace = CullFace.Back
    else if (cullBits === DepthMaterialKey.CullFaceBoth) descriptor.cullFace = CullFace.FrontAndBack
    else descriptor.cullFace = CullFace.None
    descriptor.frontFace = pipelineBits & DepthMaterialKey.FrontFaceCW ? FrontFaceDirection.CW : FrontFaceDirection.CCW
    const isDepthWrite = Boolean(pipelineBits & DepthMaterialKey.DepthWrite)
    const isMask = Boolean(pipelineBits & DepthMaterialKey.AlphaBlendMask)
    const isTransparent = Boolean(pipelineBits & DepthMaterialKey.AlphaBlendTransparent)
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

const DepthMaterialKey = /** @type {const} */ ({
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
 * @typedef DepthMaterialOptions
 * @property {Texture} depth
 */
