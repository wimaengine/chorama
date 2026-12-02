import { Color } from "../math/index.js";
import { AlphaMaskMode, OpaqueMode } from "./alphablend.js";
import { basicVertex, standardFragment, standardPrepassFragment } from "../shader/index.js";
import { Sampler, Texture } from "../texture/index.js";
import { Material, MaterialKey } from "./material.js";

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
  ClearcoatNormal: 1 << 10
})

export class StandardMaterial extends Material {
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

  /** @type {number} */
  clearcoatRoughness

  /** @type {Texture | undefined} */
  clearcoatRoughnessTexture

  /** @type {Sampler | undefined} */
  clearcoatRoughnessSampler

  /** @type {number} */
  clearcoatRoughnessTextureUVChannel = UVChannel.UVA

  /** @type {Texture | undefined} */
  clearcoatNormalTexture

  /** @type {Sampler | undefined} */
  clearcoatNormalSampler

  /** @type {number} */
  clearcoatNormalTextureUVChannel = UVChannel.UVA

  /** @type {number} */
  clearcoatNormalScale

  /**
   * @param {StandardMaterialOptions} param0 
   */
  constructor({
    color = new Color(1, 1, 1),
    mainTexture,
    mainSampler,
    mainTextureUVChannel = UVChannel.UVA,
    normalTexture,
    normalSampler,
    normalTextureUVChannel = UVChannel.UVA,
    metallic = 1,
    metallicTexture,
    metallicSampler,
    metallicTextureUVChannel = UVChannel.UVA,
    roughness = 0,
    roughnessTexture,
    roughnessSampler,
    roughnessTextureUVChannel = UVChannel.UVA,
    occlusionStrength = 1,
    occlusionTexture,
    occlusionSampler,
    occlusionTextureUVChannel = UVChannel.UVA,
    emissiveColor = new Color(0, 0, 0),
    emissiveIntensity = 1,
    reflectionStrength = 1,
    transmission = 0,
    transmissionTexture,
    transmissionSampler,
    transmissionTextureUVChannel = UVChannel.UVA,
    thickness = 0,
    thicknessTexture,
    thicknessSampler,
    thicknessTextureUVChannel = UVChannel.UVA,
    ior = 1.5,
    emissiveTexture,
    emissiveSampler,
    emissiveTextureUVChannel = UVChannel.UVA,
    unlit = false,
    clearcoat = 0,
    clearcoatTexture,
    clearcoatSampler,
    clearcoatTextureUVChannel = UVChannel.UVA,
    clearcoatRoughness = 0,
    clearcoatRoughnessTexture,
    clearcoatRoughnessSampler,
    clearcoatRoughnessTextureUVChannel = UVChannel.UVA,
    clearcoatNormalTexture,
    clearcoatNormalSampler,
    clearcoatNormalTextureUVChannel = UVChannel.UVA,
    clearcoatNormalScale = 1
  } = {}) {
    super()
    this.unlit = unlit
    this.color = color;
    this.mainTexture = mainTexture;
    this.mainSampler = mainSampler;
    this.mainTextureUVChannel = mainTextureUVChannel

    this.normalTexture = normalTexture;
    this.normalSampler = normalSampler;
    this.normalTextureUVChannel = normalTextureUVChannel

    this.metallic = metallic;
    this.metallicTexture = metallicTexture;
    this.metallicSampler = metallicSampler;
    this.metallicTextureUVChannel = metallicTextureUVChannel

    this.roughness = roughness;
    this.roughnessTexture = roughnessTexture;
    this.roughnessSampler = roughnessSampler;
    this.roughnessTextureUVChannel = roughnessTextureUVChannel

    this.occlusionStrength = occlusionStrength
    this.occlusionTexture = occlusionTexture;
    this.occlusionSampler = occlusionSampler;
    this.occlusionTextureUVChannel = occlusionTextureUVChannel

    this.emissiveColor = emissiveColor;
    this.emissiveIntensity = emissiveIntensity;
    this.reflectionStrength = reflectionStrength;
    this.transmission = transmission;
    this.transmissionTexture = transmissionTexture;
    this.transmissionSampler = transmissionSampler;
    this.transmissionTextureUVChannel = transmissionTextureUVChannel
    this.thickness = thickness;
    this.thicknessTexture = thicknessTexture;
    this.thicknessSampler = thicknessSampler;
    this.thicknessTextureUVChannel = thicknessTextureUVChannel
    this.ior = ior;
    this.emissiveTexture = emissiveTexture;
    this.emissiveSampler = emissiveSampler;
    this.emissiveTextureUVChannel = emissiveTextureUVChannel

    this.clearcoat = clearcoat
    this.clearcoatTexture = clearcoatTexture
    this.clearcoatSampler = clearcoatSampler
    this.clearcoatTextureUVChannel = clearcoatTextureUVChannel
    this.clearcoatRoughness = clearcoatRoughness
    this.clearcoatRoughnessTexture = clearcoatRoughnessTexture
    this.clearcoatRoughnessSampler = clearcoatRoughnessSampler
    this.clearcoatRoughnessTextureUVChannel = clearcoatRoughnessTextureUVChannel
    this.clearcoatNormalTexture = clearcoatNormalTexture
    this.clearcoatNormalSampler = clearcoatNormalSampler
    this.clearcoatNormalTextureUVChannel = clearcoatNormalTextureUVChannel
    this.clearcoatNormalScale = clearcoatNormalScale
  }

  /**
   * @override
   */
  vertex() {
    return basicVertex
  }

  /**
   * @override
   */
  fragment() {
    return standardFragment
  }

  /** @override */
  prepassFragment() {
    return standardPrepassFragment
  }

  /** @override */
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

  /** @override */
  getPipelineBits() {
    return super.getPipelineBits() |
      (this.unlit ? MaterialKey.Unlit : MaterialKey.None) |
      (this.clearcoat > 0 ? MaterialKey.Clearcoat : MaterialKey.None) |
      (this.clearcoat > 0 && this.clearcoatNormalTexture ? MaterialKey.ClearcoatNormal : MaterialKey.None)
  }

  /**
   * @override
   * @param {import("./raw.js").MaterialSpecializeDescriptor} descriptor
   */
  specialize(descriptor) {
    super.specialize(descriptor)

    const fragmentShader = descriptor.fragment?.source
    if (this.unlit) {
      fragmentShader?.defines.set("UNLIT", "")
    } else {
      fragmentShader?.defines.delete("UNLIT")
    }

    if (this.clearcoat > 0) {
      fragmentShader?.defines.set("CLEARCOAT", "")
    } else {
      fragmentShader?.defines.delete("CLEARCOAT")
    }

    if (this.clearcoat > 0 && this.clearcoatNormalTexture) {
      fragmentShader?.defines.set("CLEARCOAT_NORMAL", "")
    } else {
      fragmentShader?.defines.delete("CLEARCOAT_NORMAL")
    }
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
      clearcoatNormalScale
    } = this
    const alphaCutoff = this.alphaBlend instanceof AlphaMaskMode ? this.alphaBlend.cutoff : 0.5
    const floats = new Float32Array(data.buffer, data.byteOffset, 21)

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
      (this.clearcoatNormalTextureUVChannel === UVChannel.UVB ? UVChannelMasks.ClearcoatNormal : 0)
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
      ['occlusion_texture', 0, this.occlusionTexture, this.occlusionSampler],
      ['emissive_texture', 0, this.emissiveTexture, this.emissiveSampler]
    ]
  }
}


/**
 * @typedef StandardMaterialOptions
 * @property {boolean} [unlit] Render the base color without lighting.
 * @property {Color} [color] The base color of the material.
 * @property {Texture} [mainTexture] The color texture applied to the material.
 * @property {Sampler} [mainSampler] The sampler for the color texture.
 * @property {UVChannel} [mainTextureUVChannel] UV channel for the color texture.
 * @property {Texture} [normalTexture] The texture used for normal mapping to simulate surface detail.
 * @property {Sampler} [normalSampler] The sampler for the normal map.
 * @property {UVChannel} [normalTextureUVChannel] UV channel for the normal texture.
 * @property {number} [metallic] The metallic value of the material, typically between 0 and 1.
 * @property {Texture} [metallicTexture] A texture representing metallic values, typically a grayscale image.
 * @property {Sampler} [metallicSampler] The sampler for the metallic texture.
 * @property {UVChannel} [metallicTextureUVChannel] UV channel for the metallic texture.
 * @property {number} [roughness] The roughness value of the material, typically between 0 and 1.
 * @property {Texture} [roughnessTexture] A texture representing the roughness values, typically a grayscale image.
 * @property {Sampler} [roughnessSampler] The sampler for the roughness texture.
 * @property {UVChannel} [roughnessTextureUVChannel] UV channel for the roughness texture.
 * @property {number} [occlusionStrength]  The strength of the ambient occlusion. 
 * @property {Texture} [occlusionTexture] A texture used for ambient occlusion to simulate shadowing of surfaces.
 * @property {Sampler} [occlusionSampler] The sampler for the ambient occlusion texture.
 * @property {UVChannel} [occlusionTextureUVChannel] UV channel for the occlusion texture.
 * @property {Color} [emissiveColor] The color of emissive light emitted by the material.
 * @property {number} [emissiveIntensity] The intensity of the emissive color.
 * @property {number} [reflectionStrength] The strength of the environment reflection contribution.
 * @property {number} [transmission] The strength of the environment refraction contribution.
 * @property {Texture} [transmissionTexture] A texture that modulates transmission by its red channel.
 * @property {Sampler} [transmissionSampler] The sampler for the transmission texture.
 * @property {UVChannel} [transmissionTextureUVChannel] UV channel for the transmission texture.
 * @property {number} [thickness] The thickness used to attenuate transmission.
 * @property {Texture} [thicknessTexture] A texture that modulates thickness by its red channel.
 * @property {Sampler} [thicknessSampler] The sampler for the thickness texture.
 * @property {UVChannel} [thicknessTextureUVChannel] UV channel for the thickness texture.
 * @property {number} [ior] The index of refraction used for transmission.
 * @property {Texture} [emissiveTexture] A texture representing the emissive map.
 * @property {Sampler} [emissiveSampler] The sampler for the emissive texture.
 * @property {UVChannel} [emissiveTextureUVChannel] UV channel for the emissive texture.
 * @property {number} [clearcoat] Clearcoat layer intensity, from 0 to 1.
 * @property {Texture} [clearcoatTexture] Texture whose red channel modulates clearcoat intensity.
 * @property {Sampler} [clearcoatSampler] Sampler for the clearcoat intensity texture.
 * @property {UVChannel} [clearcoatTextureUVChannel] UV channel for the clearcoat texture.
 * @property {number} [clearcoatRoughness] Clearcoat layer roughness, from 0 to 1.
 * @property {Texture} [clearcoatRoughnessTexture] Texture whose green channel modulates clearcoat roughness.
 * @property {Sampler} [clearcoatRoughnessSampler] Sampler for the clearcoat roughness texture.
 * @property {UVChannel} [clearcoatRoughnessTextureUVChannel] UV channel for the clearcoat roughness texture.
 * @property {Texture} [clearcoatNormalTexture] Tangent-space normal map for the clearcoat layer.
 * @property {Sampler} [clearcoatNormalSampler] Sampler for the clearcoat normal texture.
 * @property {UVChannel} [clearcoatNormalTextureUVChannel] UV channel for the clearcoat normal texture.
 * @property {number} [clearcoatNormalScale] Scale applied to the clearcoat normal map XY components.
 */
