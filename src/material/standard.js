import { Affine2, Color } from "../math/index.js";
import { AlphaMaskMode, OpaqueMode, TransparentMode } from "./alphablend.js";
import { basicVertex, standardFragment, standardPrepassFragment } from "../shader/index.js";
import { Sampler, Texture } from "../texture/index.js";
import { Material } from "./material.js";
import { ShaderSourceType } from "../core/shader.js";
import { BlendParams } from "../core/index.js";
import { CullFace, FrontFaceDirection } from "../constants/index.js";

/**
 * @enum {number}
 */
export const UVChannel = /** @type {const} */ ({
  UVA: 0,
  UVB: 1
})

/**
 * @enum {number}
 */
export const UVChannelMasks = /** @type {const} */ ({
  Main: 1 << 0,
  Normal: 1 << 1,
  Metallic: 1 << 2,
  Roughness: 1 << 3,
  Occlusion: 1 << 4,
  Emissive: 1 << 5,
  Transmission: 1 << 6,
  Thickness: 1 << 7,
  Clearcoat: 1 << 8,
  ClearcoatRoughness: 1 << 9,
  ClearcoatNormal: 1 << 10,
  SheenColor: 1 << 11,
  SheenRoughness: 1 << 12,
  Anisotropy: 1 << 13,
  Parallax: 1 << 14
})

export class StandardMaterial extends Material {
  /** @type {FrontFaceDirection} */
  frontFace = FrontFaceDirection.CCW
  /** @type {CullFace} */
  cullFace = CullFace.Back
  depthWrite = true

  /** @type {boolean} */
  unlit = false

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

  /** @type {number} */
  mainTextureUVChannel = UVChannel.UVA

  /** @type {Affine2} */
  mainTextureTransform

  /**
   * @type {Texture | undefined}
   */
  normalTexture

  /**
   * @type {Sampler | undefined}
   */
  normalSampler

  /** @type {number} */
  normalTextureUVChannel = UVChannel.UVA

  /** @type {Affine2} */
  normalTextureTransform

  /**
   * @type {number}
   */
  metallic

  /**
   * @type {Texture | undefined}
   */
  metallicTexture
  /**
   * @type {Sampler | undefined}
   */
  metallicSampler

  /** @type {number} */
  metallicTextureUVChannel = UVChannel.UVA

  /** @type {Affine2} */
  metallicTextureTransform

  /**
   * @type {number}
   */
  roughness

  /**
   * @type {Texture | undefined}
   */
  roughnessTexture

  /**
   * @type {Sampler | undefined}
   */
  roughnessSampler

  /** @type {number} */
  roughnessTextureUVChannel = UVChannel.UVA

  /** @type {Affine2} */
  roughnessTextureTransform

  /**
   * @type {number}
   */
  occlusionStrength
  /**
   * @type {Texture | undefined}
   */
  occlusionTexture

  /**
   * @type {Sampler | undefined}
   */
  occlusionSampler

  /** @type {number} */
  occlusionTextureUVChannel = UVChannel.UVA

  /** @type {Affine2} */
  occlusionTextureTransform

  /**
   * @type {Color}
   */
  emissiveColor

  /**
   * @type {number}
   */
  emissiveIntensity

  /**
   * @type {number}
   */
  reflectionStrength

  /**
   * @type {number}
   */
  transmission

  /**
   * @type {Texture | undefined}
   */
  transmissionTexture

  /**
   * @type {Sampler | undefined}
   */
  transmissionSampler

  /** @type {number} */
  transmissionTextureUVChannel = UVChannel.UVA

  /** @type {Affine2} */
  transmissionTextureTransform

  /**
   * @type {number}
   */
  thickness

  /**
   * @type {Texture | undefined}
   */
  thicknessTexture

  /**
   * @type {Sampler | undefined}
   */
  thicknessSampler

  /** @type {number} */
  thicknessTextureUVChannel = UVChannel.UVA

  /** @type {Affine2} */
  thicknessTextureTransform

  /**
   * @type {number}
   */
  ior

  /**
   * @type {Texture | undefined}
   */
  emissiveTexture

  /**
   * @type {Sampler | undefined}
   */
  emissiveSampler

  /** @type {number} */
  emissiveTextureUVChannel = UVChannel.UVA

  /** @type {Affine2} */
  emissiveTextureTransform

  /**
   * @type {import("./alphablend.js").AlphaBlend}
   */
  alphaBlend = new OpaqueMode()

  /** @type {number} */
  clearcoat

  /** @type {Texture | undefined} */
  clearcoatTexture

  /** @type {Sampler | undefined} */
  clearcoatSampler

  /** @type {number} */
  clearcoatTextureUVChannel = UVChannel.UVA

  /** @type {Affine2} */
  clearcoatTextureTransform

  /** @type {number} */
  clearcoatRoughness

  /** @type {Texture | undefined} */
  clearcoatRoughnessTexture

  /** @type {Sampler | undefined} */
  clearcoatRoughnessSampler

  /** @type {number} */
  clearcoatRoughnessTextureUVChannel = UVChannel.UVA

  /** @type {Affine2} */
  clearcoatRoughnessTextureTransform

  /** @type {Texture | undefined} */
  clearcoatNormalTexture

  /** @type {Sampler | undefined} */
  clearcoatNormalSampler

  /** @type {number} */
  clearcoatNormalTextureUVChannel = UVChannel.UVA

  /** @type {Affine2} */
  clearcoatNormalTextureTransform

  /** @type {number} */
  clearcoatNormalScale

  /** @type {Color} */
  sheenColor

  /** @type {number} */
  sheenRoughness

  /** @type {Texture | undefined} */
  sheenColorTexture

  /** @type {Sampler | undefined} */
  sheenColorSampler

  /** @type {number} */
  sheenColorTextureUVChannel = UVChannel.UVA

  /** @type {Affine2} */
  sheenColorTextureTransform

  /** @type {Texture | undefined} */
  sheenRoughnessTexture

  /** @type {Sampler | undefined} */
  sheenRoughnessSampler

  /** @type {number} */
  sheenRoughnessTextureUVChannel = UVChannel.UVA

  /** @type {Affine2} */
  sheenRoughnessTextureTransform

  /** @type {number} */
  anisotropyStrength

  /** @type {number} */
  anisotropyRotation

  /** @type {Texture | undefined} */
  anisotropyTexture

  /** @type {Sampler | undefined} */
  anisotropySampler

  /** @type {number} */
  anisotropyTextureUVChannel = UVChannel.UVA

  /** @type {Affine2} */
  anisotropyTextureTransform

  /** @type {Texture | undefined} */
  heightTexture

  /** @type {Sampler | undefined} */
  heightSampler

  /** @type {number} */
  heightScale

  /** @type {number} */
  heightTextureUVChannel = UVChannel.UVA

  /** @type {Affine2} */
  heightTextureTransform

  /**
   * @param {StandardMaterialOptions} param0 
   */
  constructor({
    color = new Color(1, 1, 1),
    mainTexture,
    mainSampler,
    mainTextureUVChannel = UVChannel.UVA,
    mainTextureTransform = new Affine2(),
    normalTexture,
    normalSampler,
    normalTextureUVChannel = UVChannel.UVA,
    normalTextureTransform = new Affine2(),
    metallic = 1,
    metallicTexture,
    metallicSampler,
    metallicTextureUVChannel = UVChannel.UVA,
    metallicTextureTransform = new Affine2(),
    roughness = 0,
    roughnessTexture,
    roughnessSampler,
    roughnessTextureUVChannel = UVChannel.UVA,
    roughnessTextureTransform = new Affine2(),
    occlusionStrength = 1,
    occlusionTexture,
    occlusionSampler,
    occlusionTextureUVChannel = UVChannel.UVA,
    occlusionTextureTransform = new Affine2(),
    emissiveColor = new Color(0, 0, 0),
    emissiveIntensity = 1,
    reflectionStrength = 1,
    transmission = 0,
    transmissionTexture,
    transmissionSampler,
    transmissionTextureUVChannel = UVChannel.UVA,
    transmissionTextureTransform = new Affine2(),
    thickness = 0,
    thicknessTexture,
    thicknessSampler,
    thicknessTextureUVChannel = UVChannel.UVA,
    thicknessTextureTransform = new Affine2(),
    ior = 1.5,
    emissiveTexture,
    emissiveSampler,
    emissiveTextureUVChannel = UVChannel.UVA,
    emissiveTextureTransform = new Affine2(),
    unlit = false,
    clearcoat = 0,
    clearcoatTexture,
    clearcoatSampler,
    clearcoatTextureUVChannel = UVChannel.UVA,
    clearcoatTextureTransform = new Affine2(),
    clearcoatRoughness = 0,
    clearcoatRoughnessTexture,
    clearcoatRoughnessSampler,
    clearcoatRoughnessTextureUVChannel = UVChannel.UVA,
    clearcoatRoughnessTextureTransform = new Affine2(),
    clearcoatNormalTexture,
    clearcoatNormalSampler,
    clearcoatNormalTextureUVChannel = UVChannel.UVA,
    clearcoatNormalTextureTransform = new Affine2(),
    clearcoatNormalScale = 1,
    sheenColor = new Color(0, 0, 0),
    sheenRoughness = 0,
    sheenColorTexture,
    sheenColorSampler,
    sheenColorTextureUVChannel = UVChannel.UVA,
    sheenColorTextureTransform = new Affine2(),
    sheenRoughnessTexture,
    sheenRoughnessSampler,
    sheenRoughnessTextureUVChannel = UVChannel.UVA,
    sheenRoughnessTextureTransform = new Affine2(),
    anisotropyStrength = 0,
    anisotropyRotation = 0,
    anisotropyTexture,
    anisotropySampler,
    anisotropyTextureUVChannel = UVChannel.UVA,
    anisotropyTextureTransform = new Affine2(),
    heightTexture,
    heightSampler,
    heightScale = 0.05,
    heightTextureUVChannel = UVChannel.UVA,
    heightTextureTransform = new Affine2()
  } = {}) {
    super()
    this.unlit = unlit
    this.color = color;
    this.mainTexture = mainTexture;
    this.mainSampler = mainSampler;
    this.mainTextureUVChannel = mainTextureUVChannel
    this.mainTextureTransform = mainTextureTransform

    this.normalTexture = normalTexture;
    this.normalSampler = normalSampler;
    this.normalTextureUVChannel = normalTextureUVChannel
    this.normalTextureTransform = normalTextureTransform

    this.metallic = metallic;
    this.metallicTexture = metallicTexture;
    this.metallicSampler = metallicSampler;
    this.metallicTextureUVChannel = metallicTextureUVChannel
    this.metallicTextureTransform = metallicTextureTransform

    this.roughness = roughness;
    this.roughnessTexture = roughnessTexture;
    this.roughnessSampler = roughnessSampler;
    this.roughnessTextureUVChannel = roughnessTextureUVChannel
    this.roughnessTextureTransform = roughnessTextureTransform

    this.occlusionStrength = occlusionStrength
    this.occlusionTexture = occlusionTexture;
    this.occlusionSampler = occlusionSampler;
    this.occlusionTextureUVChannel = occlusionTextureUVChannel
    this.occlusionTextureTransform = occlusionTextureTransform

    this.emissiveColor = emissiveColor;
    this.emissiveIntensity = emissiveIntensity;
    this.reflectionStrength = reflectionStrength;
    this.transmission = transmission;
    this.transmissionTexture = transmissionTexture;
    this.transmissionSampler = transmissionSampler;
    this.transmissionTextureUVChannel = transmissionTextureUVChannel
    this.transmissionTextureTransform = transmissionTextureTransform
    this.thickness = thickness;
    this.thicknessTexture = thicknessTexture;
    this.thicknessSampler = thicknessSampler;
    this.thicknessTextureUVChannel = thicknessTextureUVChannel
    this.thicknessTextureTransform = thicknessTextureTransform
    this.ior = ior;
    this.emissiveTexture = emissiveTexture;
    this.emissiveSampler = emissiveSampler;
    this.emissiveTextureUVChannel = emissiveTextureUVChannel
    this.emissiveTextureTransform = emissiveTextureTransform

    this.clearcoat = clearcoat
    this.clearcoatTexture = clearcoatTexture
    this.clearcoatSampler = clearcoatSampler
    this.clearcoatTextureUVChannel = clearcoatTextureUVChannel
    this.clearcoatTextureTransform = clearcoatTextureTransform
    this.clearcoatRoughness = clearcoatRoughness
    this.clearcoatRoughnessTexture = clearcoatRoughnessTexture
    this.clearcoatRoughnessSampler = clearcoatRoughnessSampler
    this.clearcoatRoughnessTextureUVChannel = clearcoatRoughnessTextureUVChannel
    this.clearcoatRoughnessTextureTransform = clearcoatRoughnessTextureTransform
    this.clearcoatNormalTexture = clearcoatNormalTexture
    this.clearcoatNormalSampler = clearcoatNormalSampler
    this.clearcoatNormalTextureUVChannel = clearcoatNormalTextureUVChannel
    this.clearcoatNormalTextureTransform = clearcoatNormalTextureTransform
    this.clearcoatNormalScale = clearcoatNormalScale

    this.sheenColor = sheenColor
    this.sheenRoughness = sheenRoughness
    this.sheenColorTexture = sheenColorTexture
    this.sheenColorSampler = sheenColorSampler
    this.sheenColorTextureUVChannel = sheenColorTextureUVChannel
    this.sheenColorTextureTransform = sheenColorTextureTransform
    this.sheenRoughnessTexture = sheenRoughnessTexture
    this.sheenRoughnessSampler = sheenRoughnessSampler
    this.sheenRoughnessTextureUVChannel = sheenRoughnessTextureUVChannel
    this.sheenRoughnessTextureTransform = sheenRoughnessTextureTransform

    this.anisotropyStrength = anisotropyStrength
    this.anisotropyRotation = anisotropyRotation
    this.anisotropyTexture = anisotropyTexture
    this.anisotropySampler = anisotropySampler
    this.anisotropyTextureUVChannel = anisotropyTextureUVChannel
    this.anisotropyTextureTransform = anisotropyTextureTransform

    this.heightTexture = heightTexture
    this.heightSampler = heightSampler
    this.heightScale = heightScale
    this.heightTextureUVChannel = heightTextureUVChannel
    this.heightTextureTransform = heightTextureTransform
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
   */
  getPipelineBits() {
    const alphaBlendMode = this.alphaBlendMode()
    let bits = StandardMaterialKey.None
    if (this.cullFace === CullFace.Front) bits |= StandardMaterialKey.CullFaceFront
    else if (this.cullFace === CullFace.Back) bits |= StandardMaterialKey.CullFaceBack
    else if (this.cullFace === CullFace.FrontAndBack) bits |= StandardMaterialKey.CullFaceBoth
    if (this.depthWrite && !(alphaBlendMode instanceof TransparentMode)) bits |= StandardMaterialKey.DepthWrite
    if (this.frontFace === FrontFaceDirection.CW) bits |= StandardMaterialKey.FrontFaceCW
    if (alphaBlendMode instanceof AlphaMaskMode) bits |= StandardMaterialKey.AlphaBlendMask
    else if (alphaBlendMode instanceof TransparentMode) bits |= StandardMaterialKey.AlphaBlendTransparent
    return bits |
      (this.unlit ? StandardMaterialKey.Unlit : StandardMaterialKey.None) |
      (this.clearcoat > 0 ? StandardMaterialKey.Clearcoat : StandardMaterialKey.None) |
      (this.clearcoat > 0 && this.clearcoatNormalTexture ? StandardMaterialKey.ClearcoatNormal : StandardMaterialKey.None) |
      (this.sheenColor.r > 0 || this.sheenColor.g > 0 || this.sheenColor.b > 0 ? StandardMaterialKey.Sheen : StandardMaterialKey.None) |
      (this.anisotropyStrength > 0 ? StandardMaterialKey.Anisotropy : StandardMaterialKey.None) |
      (this.anisotropyStrength > 0 && this.anisotropyTexture ? StandardMaterialKey.AnisotropyTexture : StandardMaterialKey.None) |
      (this.heightTexture && this.heightScale > 0 ? StandardMaterialKey.Parallax : StandardMaterialKey.None)
  }

  /**
   * @override
   * @param {DataView} data
   */
  getData(data) {
    const {
      color,
      metallic,
      roughness,
      occlusionStrength,
      emissiveColor,
      emissiveIntensity,
      reflectionStrength,
      transmission,
      thickness,
      ior,
      clearcoat,
      clearcoatRoughness,
      clearcoatNormalScale,
      sheenColor,
      sheenRoughness
    } = this
    const alphaCutoff = this.alphaBlend instanceof AlphaMaskMode ? this.alphaBlend.cutoff : 0.5
    const floats = new Float32Array(data.buffer, data.byteOffset, 28)

    floats[0] = color.r
    floats[1] = color.g
    floats[2] = color.b
    floats[3] = color.a
    floats[4] = metallic
    floats[5] = roughness
    floats[6] = occlusionStrength
    floats[7] = 0
    floats[8] = emissiveColor.r
    floats[9] = emissiveColor.g
    floats[10] = emissiveColor.b
    floats[11] = emissiveIntensity
    floats[12] = reflectionStrength
    floats[13] = transmission
    floats[14] = thickness
    floats[15] = ior
    floats[17] = alphaCutoff
    floats[18] = clearcoat
    floats[19] = clearcoatRoughness
    floats[20] = clearcoatNormalScale
    floats[21] = this.anisotropyStrength
    floats[22] = this.anisotropyRotation
    floats[23] = this.heightScale
    floats[24] = sheenColor.r
    floats[25] = sheenColor.g
    floats[26] = sheenColor.b
    floats[27] = sheenRoughness

    new Int32Array(data.buffer, data.byteOffset + 64, 1)[0] =
      (this.mainTextureUVChannel === UVChannel.UVB ? UVChannelMasks.Main : 0) |
      (this.normalTextureUVChannel === UVChannel.UVB ? UVChannelMasks.Normal : 0) |
      (this.metallicTextureUVChannel === UVChannel.UVB ? UVChannelMasks.Metallic : 0) |
      (this.roughnessTextureUVChannel === UVChannel.UVB ? UVChannelMasks.Roughness : 0) |
      (this.occlusionTextureUVChannel === UVChannel.UVB ? UVChannelMasks.Occlusion : 0) |
      (this.emissiveTextureUVChannel === UVChannel.UVB ? UVChannelMasks.Emissive : 0) |
      (this.transmissionTextureUVChannel === UVChannel.UVB ? UVChannelMasks.Transmission : 0) |
      (this.thicknessTextureUVChannel === UVChannel.UVB ? UVChannelMasks.Thickness : 0) |
      (this.clearcoatTextureUVChannel === UVChannel.UVB ? UVChannelMasks.Clearcoat : 0) |
      (this.clearcoatRoughnessTextureUVChannel === UVChannel.UVB ? UVChannelMasks.ClearcoatRoughness : 0) |
      (this.clearcoatNormalTextureUVChannel === UVChannel.UVB ? UVChannelMasks.ClearcoatNormal : 0) |
      (this.sheenColorTextureUVChannel === UVChannel.UVB ? UVChannelMasks.SheenColor : 0) |
      (this.sheenRoughnessTextureUVChannel === UVChannel.UVB ? UVChannelMasks.SheenRoughness : 0) |
      (this.anisotropyTextureUVChannel === UVChannel.UVB ? UVChannelMasks.Anisotropy : 0) |
      (this.heightTextureUVChannel === UVChannel.UVB ? UVChannelMasks.Parallax : 0)

    const uvTransforms = [
      this.mainTextureTransform,
      this.normalTextureTransform,
      this.metallicTextureTransform,
      this.roughnessTextureTransform,
      this.occlusionTextureTransform,
      this.emissiveTextureTransform,
      this.transmissionTextureTransform,
      this.thicknessTextureTransform,
      this.clearcoatTextureTransform,
      this.clearcoatRoughnessTextureTransform,
      this.clearcoatNormalTextureTransform,
      this.sheenColorTextureTransform,
      this.sheenRoughnessTextureTransform,
      this.anisotropyTextureTransform,
      this.heightTextureTransform
    ]
    const transformFloats = new Float32Array(data.buffer, data.byteOffset + 112, 120)

    let offset = 0
    for (const transform of uvTransforms) {
      transformFloats[offset] = transform.a
      transformFloats[offset + 1] = transform.c
      transformFloats[offset + 2] = transform.x
      transformFloats[offset + 4] = transform.b
      transformFloats[offset + 5] = transform.d
      transformFloats[offset + 6] = transform.y
      offset += 8
    }
  }

  /**
   * @override
   * @returns {[string, number, Texture | undefined, Sampler | undefined][]}
   */
  getTextures() {
    return [
      ['mainTexture', 0, this.mainTexture, this.mainSampler],
      ['normal_texture', 0, this.normalTexture, this.normalSampler],
      ['metallic_texture', 0, this.metallicTexture, this.metallicSampler],
      ['roughness_texture', 0, this.roughnessTexture, this.roughnessSampler],
      ['transmission_texture', 0, this.transmissionTexture, this.transmissionSampler],
      ['thickness_texture', 0, this.thicknessTexture, this.thicknessSampler],
      ['clearcoat_texture', 0, this.clearcoatTexture, this.clearcoatSampler],
      ['clearcoat_roughness_texture', 0, this.clearcoatRoughnessTexture, this.clearcoatRoughnessSampler],
      ['clearcoat_normal_texture', 0, this.clearcoatNormalTexture, this.clearcoatNormalSampler],
      ['sheen_color_texture', 0, this.sheenColorTexture, this.sheenColorSampler],
      ['sheen_roughness_texture', 0, this.sheenRoughnessTexture, this.sheenRoughnessSampler],
      ['occlusion_texture', 0, this.occlusionTexture, this.occlusionSampler],
      ['emissive_texture', 0, this.emissiveTexture, this.emissiveSampler],
      ['anisotropy_texture', 0, this.anisotropyTexture, this.anisotropySampler],
      ['height_texture', 0, this.heightTexture, this.heightSampler]
    ]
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
    return [standardFragment, ShaderSourceType.WESL]
  }

  /**
   * @override
   * @returns {[string, ShaderSourceType]}
   */
  static prepassFragment() {
    return [standardPrepassFragment, ShaderSourceType.WESL]
  }

  /**
   * @override
   * @param {bigint} pipelineBits
   * @param {import("./material.js").MaterialSpecializeDescriptor} descriptor
   */
  static specialize(pipelineBits, descriptor) {
    const cullBits = pipelineBits & StandardMaterialKey.CullFaceBoth
    if (cullBits === StandardMaterialKey.CullFaceFront) descriptor.cullFace = CullFace.Front
    else if (cullBits === StandardMaterialKey.CullFaceBack) descriptor.cullFace = CullFace.Back
    else if (cullBits === StandardMaterialKey.CullFaceBoth) descriptor.cullFace = CullFace.FrontAndBack
    else descriptor.cullFace = CullFace.None
    descriptor.frontFace = pipelineBits & StandardMaterialKey.FrontFaceCW ? FrontFaceDirection.CW : FrontFaceDirection.CCW
    const isDepthWrite = Boolean(pipelineBits & StandardMaterialKey.DepthWrite)
    const isMask = Boolean(pipelineBits & StandardMaterialKey.AlphaBlendMask)
    const isTransparent = Boolean(pipelineBits & StandardMaterialKey.AlphaBlendTransparent)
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
    if (pipelineBits & StandardMaterialKey.Unlit) defines?.set("UNLIT", true)
    else defines?.delete("UNLIT")
    if (pipelineBits & StandardMaterialKey.Clearcoat) defines?.set("CLEARCOAT", true)
    else defines?.delete("CLEARCOAT")
    if (pipelineBits & StandardMaterialKey.ClearcoatNormal) defines?.set("CLEARCOAT_NORMAL", true)
    else defines?.delete("CLEARCOAT_NORMAL")
    if (pipelineBits & StandardMaterialKey.Sheen) defines?.set("SHEEN", true)
    else defines?.delete("SHEEN")
    if (pipelineBits & StandardMaterialKey.Anisotropy) defines?.set("ANISOTROPY", true)
    else defines?.delete("ANISOTROPY")
    if (pipelineBits & StandardMaterialKey.AnisotropyTexture) defines?.set("ANISOTROPY_TEXTURE", true)
    else defines?.delete("ANISOTROPY_TEXTURE")
    if (pipelineBits & StandardMaterialKey.Parallax) defines?.set("PARALLAX_OCCLUSION", true)
    else defines?.delete("PARALLAX_OCCLUSION")
  }
}

const StandardMaterialKey = /** @type {const} */ ({
  None: 0n,
  CullFaceFront: 1n << 0n,
  CullFaceBack: 2n << 0n,
  CullFaceBoth: 3n << 0n,
  FrontFaceCW: 1n << 2n,
  DepthWrite: 1n << 3n,
  AlphaBlendMask: 1n << 4n,
  AlphaBlendTransparent: 2n << 4n,
  Unlit: 1n << 6n,
  Clearcoat: 1n << 7n,
  ClearcoatNormal: 1n << 8n,
  Sheen: 1n << 9n,
  Anisotropy: 1n << 10n,
  AnisotropyTexture: 1n << 11n,
  Parallax: 1n << 12n
})


/**
 * @typedef StandardMaterialOptions
 * @property {boolean} [unlit] Render the base color without lighting.
 * @property {Color} [color] The base color of the material.
 * @property {Texture} [mainTexture] The color texture applied to the material.
 * @property {Sampler} [mainSampler] The sampler for the color texture.
 * @property {UVChannel} [mainTextureUVChannel] UV channel for the color texture.
 * @property {Affine2} [mainTextureTransform] Affine transform for the color texture coordinates.
 * @property {Texture} [normalTexture] The texture used for normal mapping to simulate surface detail.
 * @property {Sampler} [normalSampler] The sampler for the normal map.
 * @property {UVChannel} [normalTextureUVChannel] UV channel for the normal texture.
 * @property {Affine2} [normalTextureTransform] Affine transform for the normal texture coordinates.
 * @property {number} [metallic] The metallic value of the material, typically between 0 and 1.
 * @property {Texture} [metallicTexture] A texture representing metallic values, typically a grayscale image.
 * @property {Sampler} [metallicSampler] The sampler for the metallic texture.
 * @property {UVChannel} [metallicTextureUVChannel] UV channel for the metallic texture.
 * @property {Affine2} [metallicTextureTransform] Affine transform for the metallic texture coordinates.
 * @property {number} [roughness] The roughness value of the material, typically between 0 and 1.
 * @property {Texture} [roughnessTexture] A texture representing the roughness values, typically a grayscale image.
 * @property {Sampler} [roughnessSampler] The sampler for the roughness texture.
 * @property {UVChannel} [roughnessTextureUVChannel] UV channel for the roughness texture.
 * @property {Affine2} [roughnessTextureTransform] Affine transform for the roughness texture coordinates.
 * @property {number} [occlusionStrength]  The strength of the ambient occlusion. 
 * @property {Texture} [occlusionTexture] A texture used for ambient occlusion to simulate shadowing of surfaces.
 * @property {Sampler} [occlusionSampler] The sampler for the ambient occlusion texture.
 * @property {UVChannel} [occlusionTextureUVChannel] UV channel for the occlusion texture.
 * @property {Affine2} [occlusionTextureTransform] Affine transform for the occlusion texture coordinates.
 * @property {Color} [emissiveColor] The color of emissive light emitted by the material.
 * @property {number} [emissiveIntensity] The intensity of the emissive color.
 * @property {number} [reflectionStrength] The strength of the environment reflection contribution.
 * @property {number} [transmission] The strength of the environment refraction contribution.
 * @property {Texture} [transmissionTexture] A texture that modulates transmission by its red channel.
 * @property {Sampler} [transmissionSampler] The sampler for the transmission texture.
 * @property {UVChannel} [transmissionTextureUVChannel] UV channel for the transmission texture.
 * @property {Affine2} [transmissionTextureTransform] Affine transform for the transmission texture coordinates.
 * @property {number} [thickness] The thickness used to attenuate transmission.
 * @property {Texture} [thicknessTexture] A texture that modulates thickness by its red channel.
 * @property {Sampler} [thicknessSampler] The sampler for the thickness texture.
 * @property {UVChannel} [thicknessTextureUVChannel] UV channel for the thickness texture.
 * @property {Affine2} [thicknessTextureTransform] Affine transform for the thickness texture coordinates.
 * @property {number} [ior] The index of refraction used for transmission.
 * @property {Texture} [emissiveTexture] A texture representing the emissive map.
 * @property {Sampler} [emissiveSampler] The sampler for the emissive texture.
 * @property {UVChannel} [emissiveTextureUVChannel] UV channel for the emissive texture.
 * @property {Affine2} [emissiveTextureTransform] Affine transform for the emissive texture coordinates.
 * @property {number} [clearcoat] Clearcoat layer intensity, from 0 to 1.
 * @property {Texture} [clearcoatTexture] Texture whose red channel modulates clearcoat intensity.
 * @property {Sampler} [clearcoatSampler] Sampler for the clearcoat intensity texture.
 * @property {UVChannel} [clearcoatTextureUVChannel] UV channel for the clearcoat texture.
 * @property {Affine2} [clearcoatTextureTransform] Affine transform for the clearcoat texture coordinates.
 * @property {number} [clearcoatRoughness] Clearcoat layer roughness, from 0 to 1.
 * @property {Texture} [clearcoatRoughnessTexture] Texture whose green channel modulates clearcoat roughness.
 * @property {Sampler} [clearcoatRoughnessSampler] Sampler for the clearcoat roughness texture.
 * @property {UVChannel} [clearcoatRoughnessTextureUVChannel] UV channel for the clearcoat roughness texture.
 * @property {Affine2} [clearcoatRoughnessTextureTransform] Affine transform for the clearcoat roughness texture coordinates.
 * @property {Texture} [clearcoatNormalTexture] Tangent-space normal map for the clearcoat layer.
 * @property {Sampler} [clearcoatNormalSampler] Sampler for the clearcoat normal texture.
 * @property {UVChannel} [clearcoatNormalTextureUVChannel] UV channel for the clearcoat normal texture.
 * @property {Affine2} [clearcoatNormalTextureTransform] Affine transform for the clearcoat normal texture coordinates.
 * @property {number} [clearcoatNormalScale] Scale applied to the clearcoat normal map XY components.
 * @property {Color} [sheenColor] Sheen layer color in linear space.
 * @property {number} [sheenRoughness] Sheen layer roughness, typically between 0 and 1.
 * @property {Texture} [sheenColorTexture] sRGB texture whose RGB channels modulate sheen color.
 * @property {Sampler} [sheenColorSampler] Sampler for the sheen color texture.
 * @property {UVChannel} [sheenColorTextureUVChannel] UV channel for the sheen color texture.
 * @property {Affine2} [sheenColorTextureTransform] Affine transform for the sheen color texture coordinates.
 * @property {Texture} [sheenRoughnessTexture] Texture whose alpha channel modulates sheen roughness.
 * @property {Sampler} [sheenRoughnessSampler] Sampler for the sheen roughness texture.
 * @property {UVChannel} [sheenRoughnessTextureUVChannel] UV channel for the sheen roughness texture.
 * @property {Affine2} [sheenRoughnessTextureTransform] Affine transform for the sheen roughness texture coordinates.
 * @property {number} [anisotropyStrength] Anisotropy strength, from 0 to 1.
 * @property {number} [anisotropyRotation] Rotation of the anisotropy direction in radians.
 * @property {Texture} [anisotropyTexture] Linear texture whose RG channels encode direction and B channel modulates strength.
 * @property {Sampler} [anisotropySampler] Sampler for the anisotropy texture.
 * @property {UVChannel} [anisotropyTextureUVChannel] UV channel for the anisotropy texture.
 * @property {Affine2} [anisotropyTextureTransform] Affine transform for the anisotropy texture coordinates.
 * @property {Texture} [heightTexture] Linear height map used for parallax occlusion mapping.
 * @property {Sampler} [heightSampler] Sampler for the height texture.
 * @property {number} [heightScale] Maximum apparent height in UV-space units; defaults to 0.05.
 * @property {UVChannel} [heightTextureUVChannel] UV channel for the height texture.
 * @property {Affine2} [heightTextureTransform] Affine transform for the height texture coordinates.
 */
