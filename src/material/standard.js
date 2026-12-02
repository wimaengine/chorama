import { Color } from "../math/index.js";
import { AlphaMaskMode, OpaqueMode } from "./alphablend.js";
import { basicVertex, standardFragment, standardPrepassFragment } from "../shader/index.js";
import { Sampler, Texture } from "../texture/index.js";
import { Material, MaterialKey } from "./material.js";

export class StandardMaterial extends Material {
  /** @type {boolean} */
  unlit = false

  /** @type {number} */
  clearcoat

  /** @type {Texture | undefined} */
  clearcoatTexture

  /** @type {Sampler | undefined} */
  clearcoatSampler

  /** @type {number} */
  clearcoatRoughness

  /** @type {Texture | undefined} */
  clearcoatRoughnessTexture

  /** @type {Sampler | undefined} */
  clearcoatRoughnessSampler

  /** @type {Texture | undefined} */
  clearcoatNormalTexture

  /** @type {Sampler | undefined} */
  clearcoatNormalSampler

  /** @type {number} */
  clearcoatNormalScale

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
   * @type {Texture | undefined}
   */
  normalTexture

  /**
   * @type {Sampler | undefined}
   */
  normalSampler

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

  /**
   * @type {import("./alphablend.js").AlphaBlend}
   */
  alphaBlend = new OpaqueMode()

  /**
   * @param {StandardMaterialOptions} param0 
   */
  constructor({
    color = new Color(1, 1, 1),
    mainTexture,
    mainSampler,
    normalTexture,
    normalSampler,
    metallic = 1,
    metallicTexture,
    metallicSampler,
    roughness = 0,
    roughnessTexture,
    roughnessSampler,
    occlusionStrength = 1,
    occlusionTexture,
    occlusionSampler,
    emissiveColor = new Color(0, 0, 0),
    emissiveIntensity = 1,
    reflectionStrength = 1,
    transmission = 0,
    transmissionTexture,
    transmissionSampler,
    thickness = 0,
    thicknessTexture,
    thicknessSampler,
    ior = 1.5,
    emissiveTexture,
    emissiveSampler,
    unlit = false,
    clearcoat = 0,
    clearcoatTexture,
    clearcoatSampler,
    clearcoatRoughness = 0,
    clearcoatRoughnessTexture,
    clearcoatRoughnessSampler,
    clearcoatNormalTexture,
    clearcoatNormalSampler,
    clearcoatNormalScale = 1
  } = {}) {
    super()
    this.unlit = unlit
    this.clearcoat = clearcoat
    this.clearcoatTexture = clearcoatTexture
    this.clearcoatSampler = clearcoatSampler
    this.clearcoatRoughness = clearcoatRoughness
    this.clearcoatRoughnessTexture = clearcoatRoughnessTexture
    this.clearcoatRoughnessSampler = clearcoatRoughnessSampler
    this.clearcoatNormalTexture = clearcoatNormalTexture
    this.clearcoatNormalSampler = clearcoatNormalSampler
    this.clearcoatNormalScale = clearcoatNormalScale
    this.color = color;
    this.mainTexture = mainTexture;
    this.mainSampler = mainSampler;

    this.normalTexture = normalTexture;
    this.normalSampler = normalSampler;

    this.metallic = metallic;
    this.metallicTexture = metallicTexture;
    this.metallicSampler = metallicSampler;

    this.roughness = roughness;
    this.roughnessTexture = roughnessTexture;
    this.roughnessSampler = roughnessSampler;

    this.occlusionStrength = occlusionStrength
    this.occlusionTexture = occlusionTexture;
    this.occlusionSampler = occlusionSampler;

    this.emissiveColor = emissiveColor;
    this.emissiveIntensity = emissiveIntensity;
    this.reflectionStrength = reflectionStrength;
    this.transmission = transmission;
    this.transmissionTexture = transmissionTexture;
    this.transmissionSampler = transmissionSampler;
    this.thickness = thickness;
    this.thicknessTexture = thicknessTexture;
    this.thicknessSampler = thicknessSampler;
    this.ior = ior;
    this.emissiveTexture = emissiveTexture;
    this.emissiveSampler = emissiveSampler;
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
    const floats = new Float32Array(data.buffer, data.byteOffset, 20)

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
    floats[16] = alphaCutoff
    floats[17] = clearcoat
    floats[18] = clearcoatRoughness
    floats[19] = clearcoatNormalScale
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
 * @property {number} [clearcoat] Clearcoat layer intensity, from 0 to 1.
 * @property {Texture} [clearcoatTexture] Texture whose red channel modulates clearcoat intensity.
 * @property {Sampler} [clearcoatSampler] Sampler for the clearcoat intensity texture.
 * @property {number} [clearcoatRoughness] Clearcoat layer roughness, from 0 to 1.
 * @property {Texture} [clearcoatRoughnessTexture] Texture whose green channel modulates clearcoat roughness.
 * @property {Sampler} [clearcoatRoughnessSampler] Sampler for the clearcoat roughness texture.
 * @property {Texture} [clearcoatNormalTexture] Tangent-space normal map for the clearcoat layer.
 * @property {Sampler} [clearcoatNormalSampler] Sampler for the clearcoat normal texture.
 * @property {number} [clearcoatNormalScale] Scale applied to the clearcoat normal map XY components.
 * @property {Color} [color] The base color of the material.
 * @property {Texture} [mainTexture] The color texture applied to the material.
 * @property {Sampler} [mainSampler] The sampler for the color texture.
 * @property {Texture} [normalTexture] The texture used for normal mapping to simulate surface detail.
 * @property {Sampler} [normalSampler] The sampler for the normal map.
 * @property {number} [metallic] The metallic value of the material, typically between 0 and 1.
 * @property {Texture} [metallicTexture] A texture representing metallic values, typically a grayscale image.
 * @property {Sampler} [metallicSampler] The sampler for the metallic texture.
 * @property {number} [roughness] The roughness value of the material, typically between 0 and 1.
 * @property {Texture} [roughnessTexture] A texture representing the roughness values, typically a grayscale image.
 * @property {Sampler} [roughnessSampler] The sampler for the roughness texture.
 * @property {number} [occlusionStrength]  The strength of the ambient occlusion. 
 * @property {Texture} [occlusionTexture] A texture used for ambient occlusion to simulate shadowing of surfaces.
 * @property {Sampler} [occlusionSampler] The sampler for the ambient occlusion texture.
 * @property {Color} [emissiveColor] The color of emissive light emitted by the material.
 * @property {number} [emissiveIntensity] The intensity of the emissive color.
 * @property {number} [reflectionStrength] The strength of the environment reflection contribution.
 * @property {number} [transmission] The strength of the environment refraction contribution.
 * @property {Texture} [transmissionTexture] A texture that modulates transmission by its red channel.
 * @property {Sampler} [transmissionSampler] The sampler for the transmission texture.
 * @property {number} [thickness] The thickness used to attenuate transmission.
 * @property {Texture} [thicknessTexture] A texture that modulates thickness by its red channel.
 * @property {Sampler} [thicknessSampler] The sampler for the thickness texture.
 * @property {number} [ior] The index of refraction used for transmission.
 * @property {Texture} [emissiveTexture] A texture representing the emissive map.
 * @property {Sampler} [emissiveSampler] The sampler for the emissive texture.
 */
