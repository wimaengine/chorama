import { TextureFilter, TextureFormat, TextureType } from "../../../constants/index.js"
import { Sampler, Texture } from "../../../texture/index.js"

const DIFFUSE_MAP_SIZE = 16
const DIFFUSE_SAMPLE_COUNT = 64
const SPECULAR_SAMPLE_COUNT = 32

/** @typedef {[number, number, number]} EnvVec3 */

export class EnvironmentMap {
  /** @type {Texture} */
  diffuseMap

  /** @type {Texture} */
  specularMap

  /** @type {Sampler} */
  sampler

  /**
   * @param {EnvironmentMapSettings} settings
   */
  constructor({
    diffuseMap,
    specularMap,
    sampler = new Sampler({ mipmapFilter: TextureFilter.Linear })
  }) {
    if (!diffuseMap || !specularMap) {
      throw new Error("EnvironmentMap requires both diffuseMap and specularMap textures")
    }
    this.diffuseMap = diffuseMap
    this.specularMap = specularMap
    this.sampler = sampler
  }

  /**
   * Replaces the diffuse and specular environment maps.
   * @param {Texture} diffuseMap
   * @param {Texture} specularMap
   * @param {Sampler} [sampler]
   * @returns {this}
   */
  set(diffuseMap, specularMap, sampler = this.sampler) {
    this.diffuseMap = diffuseMap
    this.specularMap = specularMap
    this.sampler = sampler
    return this
  }

  /**
   * Creates diffuse irradiance and GGX prefiltered specular maps from a loaded cubemap.
   * @param {Texture} texture
   * @returns {EnvironmentMap}
   */
  static fromTexture(texture) {
    if (texture.type !== TextureType.TextureCubeMap || texture.width < 1 || texture.height < 1 || texture.depth !== 6) {
      throw new Error("EnvironmentMap.fromTexture requires a loaded cubemap texture")
    }
    const sourceLevel = texture.data[0]
    if (!sourceLevel || sourceLevel.byteLength < texture.width * texture.height * 6 * 4) {
      throw new Error("EnvironmentMap.fromTexture requires loaded cubemap pixel data")
    }

    const sourceWidth = texture.width
    const sourceHeight = texture.height
    const sourcePixels = new Uint8Array(sourceLevel)
    const sourceRadiance = new Float32Array(sourcePixels.length)
    for (let offset = 0; offset < sourcePixels.length; offset += 4) {
      const red = (sourcePixels[offset] ?? 0) / 255
      const green = (sourcePixels[offset + 1] ?? 0) / 255
      const blue = (sourcePixels[offset + 2] ?? 0) / 255
      sourceRadiance[offset] = red <= 0.04045 ? red / 12.92 : ((red + 0.055) / 1.055) ** 2.4
      sourceRadiance[offset + 1] = green <= 0.04045 ? green / 12.92 : ((green + 0.055) / 1.055) ** 2.4
      sourceRadiance[offset + 2] = blue <= 0.04045 ? blue / 12.92 : ((blue + 0.055) / 1.055) ** 2.4
      sourceRadiance[offset + 3] = 1
    }

    /** @type {number[]} */
    const sampleSequence = []
    for (let sampleIndex = 0; sampleIndex < DIFFUSE_SAMPLE_COUNT; sampleIndex++) {
      let bits = sampleIndex
      bits = (bits << 16) | (bits >>> 16)
      bits = ((bits & 0x55555555) << 1) | ((bits & 0xaaaaaaaa) >>> 1)
      bits = ((bits & 0x33333333) << 2) | ((bits & 0xcccccccc) >>> 2)
      bits = ((bits & 0x0f0f0f0f) << 4) | ((bits & 0xf0f0f0f0) >>> 4)
      bits = ((bits & 0x00ff00ff) << 8) | ((bits & 0xff00ff00) >>> 8)
      sampleSequence.push(sampleIndex, (bits >>> 0) * 2.3283064365386963e-10)
    }

    const diffuseData = createDiffuseIrradianceMap(
      sourceLevel,
      sourceWidth,
      sourceHeight,
      sampleSequence
    )

    const specularMipData = createSpecularPrefilterMap(
      sourceLevel,
      sourceRadiance,
      sourceWidth,
      sourceHeight,
      sampleSequence
    )
    const diffuseMap = new Texture({
      width: Math.max(1, Math.min(DIFFUSE_MAP_SIZE, sourceWidth)),
      height: Math.max(1, Math.min(DIFFUSE_MAP_SIZE, sourceWidth)),
      depth: 6,
      data: [diffuseData],
      type: TextureType.TextureCubeMap,
      format: TextureFormat.RGBA8Unorm
    })
    const specularMap = new Texture({
      width: Math.min(sourceWidth, 128),
      height: Math.min(sourceHeight, 128),
      depth: 6,
      data: specularMipData,
      type: TextureType.TextureCubeMap,
      format: TextureFormat.RGBA8Unorm
    })
    return new EnvironmentMap({ diffuseMap, specularMap })
  }
}

/**
 * @typedef EnvironmentMapSettings
 * @property {Texture} diffuseMap
 * @property {Texture} specularMap
 * @property {Sampler} [sampler]
 */

/**
 * @param {ArrayBuffer} sourceLevel
 * @param {number} sourceWidth
 * @param {number} sourceHeight
 * @param {number[]} sampleSequence
 * @returns {ArrayBuffer}
 */
function createDiffuseIrradianceMap(sourceLevel, sourceWidth, sourceHeight, sampleSequence) {
  const diffuseSize = Math.max(1, Math.min(DIFFUSE_MAP_SIZE, sourceWidth))
  const diffusePixels = new Uint8Array(diffuseSize * diffuseSize * 6 * 4)
  const sourcePixels = new Uint8Array(sourceLevel)

  for (let face = 0; face < 6; face++) {
    for (let y = 0; y < diffuseSize; y++) {
      for (let x = 0; x < diffuseSize; x++) {
        const u = (x + 0.5) / diffuseSize
        const v = (y + 0.5) / diffuseSize
        const cubeX = 2 * u - 1
        const cubeY = 2 * v - 1
        /** @type {EnvVec3} */
        let normal
        switch (face) {
          case 0: normal = [1, -cubeY, -cubeX]; break
          case 1: normal = [-1, -cubeY, cubeX]; break
          case 2: normal = [cubeX, 1, cubeY]; break
          case 3: normal = [cubeX, -1, -cubeY]; break
          case 4: normal = [cubeX, -cubeY, 1]; break
          default: normal = [-cubeX, -cubeY, -1]
        }
        let normalLength = Math.hypot(normal[0], normal[1], normal[2]) || 1
        normal = [normal[0] / normalLength, normal[1] / normalLength, normal[2] / normalLength]

        /** @type {EnvVec3} */
        const up = Math.abs(normal[2]) < 0.999 ? [0, 0, 1] : [0, 1, 0]
        /** @type {EnvVec3} */
        let tangent = [
          up[1] * normal[2] - up[2] * normal[1],
          up[2] * normal[0] - up[0] * normal[2],
          up[0] * normal[1] - up[1] * normal[0]
        ]
        const tangentLength = Math.hypot(tangent[0], tangent[1], tangent[2]) || 1
        tangent = [tangent[0] / tangentLength, tangent[1] / tangentLength, tangent[2] / tangentLength]
        /** @type {EnvVec3} */
        const bitangent = [
          normal[1] * tangent[2] - normal[2] * tangent[1],
          normal[2] * tangent[0] - normal[0] * tangent[2],
          normal[0] * tangent[1] - normal[1] * tangent[0]
        ]

        let red = 0
        let green = 0
        let blue = 0
        for (let sampleIndex = 0; sampleIndex < DIFFUSE_SAMPLE_COUNT; sampleIndex++) {
          const sampleX = (sampleSequence[sampleIndex * 2] ?? 0) / DIFFUSE_SAMPLE_COUNT
          const sampleY = sampleSequence[sampleIndex * 2 + 1] ?? 0
          const radius = Math.sqrt(sampleX)
          const phi = 2 * Math.PI * sampleY
          const localX = radius * Math.cos(phi)
          const localY = radius * Math.sin(phi)
          const localZ = Math.sqrt(1 - sampleX)
          /** @type {EnvVec3} */
          let direction = [
            tangent[0] * localX + bitangent[0] * localY + normal[0] * localZ,
            tangent[1] * localX + bitangent[1] * localY + normal[1] * localZ,
            tangent[2] * localX + bitangent[2] * localY + normal[2] * localZ
          ]
          const directionLength = Math.hypot(direction[0], direction[1], direction[2]) || 1
          direction = [direction[0] / directionLength, direction[1] / directionLength, direction[2] / directionLength]

          const ax = Math.abs(direction[0])
          const ay = Math.abs(direction[1])
          const az = Math.abs(direction[2])
          const isXFace = ax >= ay && ax >= az
          const isYFace = !isXFace && ay >= az
          const major = isXFace ? ax : isYFace ? ay : az
          const sourceFace = isXFace
            ? (direction[0] >= 0 ? 0 : 1)
            : isYFace
              ? (direction[1] >= 0 ? 2 : 3)
              : (direction[2] >= 0 ? 4 : 5)
          const sc = isXFace
            ? (direction[0] >= 0 ? -direction[2] : direction[2])
            : isYFace
              ? direction[0]
              : (direction[2] >= 0 ? direction[0] : -direction[0])
          const tc = isXFace
            ? -direction[1]
            : isYFace
              ? (direction[1] >= 0 ? direction[2] : -direction[2])
              : -direction[1]
          const sourceU = (sc / major + 1) * 0.5
          const sourceV = (tc / major + 1) * 0.5
          const sourceX = Math.min(sourceWidth - 1, Math.max(0, Math.floor(sourceU * sourceWidth)))
          const sourceY = Math.min(sourceHeight - 1, Math.max(0, Math.floor(sourceV * sourceHeight)))
          const sourceOffset = (sourceFace * sourceWidth * sourceHeight + sourceY * sourceWidth + sourceX) * 4
          const sourceRed = (sourcePixels[sourceOffset] ?? 0) / 255
          const sourceGreen = (sourcePixels[sourceOffset + 1] ?? 0) / 255
          const sourceBlue = (sourcePixels[sourceOffset + 2] ?? 0) / 255
          red += sourceRed <= 0.04045 ? sourceRed / 12.92 : ((sourceRed + 0.055) / 1.055) ** 2.4
          green += sourceGreen <= 0.04045 ? sourceGreen / 12.92 : ((sourceGreen + 0.055) / 1.055) ** 2.4
          blue += sourceBlue <= 0.04045 ? sourceBlue / 12.92 : ((sourceBlue + 0.055) / 1.055) ** 2.4
        }
        const outputOffset = (face * diffuseSize * diffuseSize + y * diffuseSize + x) * 4
        diffusePixels[outputOffset] = Math.round(Math.min(1, red / DIFFUSE_SAMPLE_COUNT) * 255)
        diffusePixels[outputOffset + 1] = Math.round(Math.min(1, green / DIFFUSE_SAMPLE_COUNT) * 255)
        diffusePixels[outputOffset + 2] = Math.round(Math.min(1, blue / DIFFUSE_SAMPLE_COUNT) * 255)
        diffusePixels[outputOffset + 3] = 255
      }
    }
  }

  return diffusePixels.buffer
}

/**
 * @param {ArrayBuffer} sourceLevel
 * @param {Float32Array} sourceRadiance
 * @param {number} sourceWidth
 * @param {number} sourceHeight
 * @param {number[]} sampleSequence
 * @returns {ArrayBuffer[]}
 */
function createSpecularPrefilterMap(sourceLevel, sourceRadiance, sourceWidth, sourceHeight, sampleSequence) {
  if (sourceLevel.byteLength < sourceWidth * sourceHeight * 6 * 4) {
    throw new Error("EnvironmentMap specular prefilter requires source cubemap pixel data")
  }
  const specularWidth = Math.min(sourceWidth, 128)
  const specularHeight = Math.min(sourceHeight, 128)
  const mipCount = Texture.getMipmapCount(TextureType.TextureCubeMap, specularWidth, specularHeight, 6)
  const specularMipData = []

  for (let level = 0; level < mipCount; level++) {
    const mipSize = Texture.getMipLevelSize(TextureType.TextureCubeMap, specularWidth, specularHeight, 6, level)
    const mipPixels = new Uint8Array(mipSize.width * mipSize.height * 6 * 4)
    const roughness = mipCount > 1 ? level / (mipCount - 1) : 0
    const alpha = Math.max(roughness * roughness, 0.001)
    const alphaSquared = alpha * alpha

    for (let face = 0; face < 6; face++) {
      for (let y = 0; y < mipSize.height; y++) {
        for (let x = 0; x < mipSize.width; x++) {
          const u = (x + 0.5) / mipSize.width
          const v = (y + 0.5) / mipSize.height
          const cubeX = 2 * u - 1
          const cubeY = 2 * v - 1
          /** @type {EnvVec3} */
          let normal
          switch (face) {
            case 0: normal = [1, -cubeY, -cubeX]; break
            case 1: normal = [-1, -cubeY, cubeX]; break
            case 2: normal = [cubeX, 1, cubeY]; break
            case 3: normal = [cubeX, -1, -cubeY]; break
            case 4: normal = [cubeX, -cubeY, 1]; break
            default: normal = [-cubeX, -cubeY, -1]
          }
          let normalLength = Math.hypot(normal[0], normal[1], normal[2]) || 1
          normal = [normal[0] / normalLength, normal[1] / normalLength, normal[2] / normalLength]

          /** @type {EnvVec3} */
          const up = Math.abs(normal[2]) < 0.999 ? [0, 0, 1] : [0, 1, 0]
          /** @type {EnvVec3} */
          let tangent = [
            up[1] * normal[2] - up[2] * normal[1],
            up[2] * normal[0] - up[0] * normal[2],
            up[0] * normal[1] - up[1] * normal[0]
          ]
          const tangentLength = Math.hypot(tangent[0], tangent[1], tangent[2]) || 1
          tangent = [tangent[0] / tangentLength, tangent[1] / tangentLength, tangent[2] / tangentLength]
          /** @type {EnvVec3} */
          const bitangent = [
            normal[1] * tangent[2] - normal[2] * tangent[1],
            normal[2] * tangent[0] - normal[0] * tangent[2],
            normal[0] * tangent[1] - normal[1] * tangent[0]
          ]

          let red = 0
          let green = 0
          let blue = 0
          let totalWeight = 0
          for (let sampleIndex = 0; sampleIndex < SPECULAR_SAMPLE_COUNT; sampleIndex++) {
            const phi = 2 * Math.PI * (sampleSequence[sampleIndex * 2] ?? 0) / SPECULAR_SAMPLE_COUNT
            const xi = sampleSequence[sampleIndex * 2 + 1] ?? 0
            const cosTheta = Math.sqrt((1 - xi) / (1 + (alphaSquared - 1) * xi))
            const sinTheta = Math.sqrt(Math.max(1 - cosTheta * cosTheta, 0))
            const localX = Math.cos(phi) * sinTheta
            const localY = Math.sin(phi) * sinTheta
            const localZ = cosTheta
            /** @type {EnvVec3} */
            let halfVector = [
              tangent[0] * localX + bitangent[0] * localY + normal[0] * localZ,
              tangent[1] * localX + bitangent[1] * localY + normal[1] * localZ,
              tangent[2] * localX + bitangent[2] * localY + normal[2] * localZ
            ]
            const halfLength = Math.hypot(halfVector[0], halfVector[1], halfVector[2]) || 1
            halfVector = [halfVector[0] / halfLength, halfVector[1] / halfLength, halfVector[2] / halfLength]
            const dotNH = Math.max(normal[0] * halfVector[0] + normal[1] * halfVector[1] + normal[2] * halfVector[2], 0)
            /** @type {EnvVec3} */
            let direction = [
              2 * dotNH * halfVector[0] - normal[0],
              2 * dotNH * halfVector[1] - normal[1],
              2 * dotNH * halfVector[2] - normal[2]
            ]
            const directionLength = Math.hypot(direction[0], direction[1], direction[2]) || 1
            direction = [direction[0] / directionLength, direction[1] / directionLength, direction[2] / directionLength]
            const dotNL = Math.max(normal[0] * direction[0] + normal[1] * direction[1] + normal[2] * direction[2], 0)
            if (dotNL <= 0) continue

            const ax = Math.abs(direction[0])
            const ay = Math.abs(direction[1])
            const az = Math.abs(direction[2])
            const isXFace = ax >= ay && ax >= az
            const isYFace = !isXFace && ay >= az
            const major = isXFace ? ax : isYFace ? ay : az
            const sourceFace = isXFace
              ? (direction[0] >= 0 ? 0 : 1)
              : isYFace
                ? (direction[1] >= 0 ? 2 : 3)
                : (direction[2] >= 0 ? 4 : 5)
            const sc = isXFace
              ? (direction[0] >= 0 ? -direction[2] : direction[2])
              : isYFace
                ? direction[0]
                : (direction[2] >= 0 ? direction[0] : -direction[0])
            const tc = isXFace
              ? -direction[1]
              : isYFace
                ? (direction[1] >= 0 ? direction[2] : -direction[2])
                : -direction[1]
            const sourceU = (sc / major + 1) * 0.5
            const sourceV = (tc / major + 1) * 0.5
            const sourceX = Math.min(sourceWidth - 1, Math.max(0, Math.floor(sourceU * sourceWidth)))
            const sourceY = Math.min(sourceHeight - 1, Math.max(0, Math.floor(sourceV * sourceHeight)))
            const sourceOffset = (sourceFace * sourceWidth * sourceHeight + sourceY * sourceWidth + sourceX) * 4
            red += (sourceRadiance[sourceOffset] ?? 0) * dotNL
            green += (sourceRadiance[sourceOffset + 1] ?? 0) * dotNL
            blue += (sourceRadiance[sourceOffset + 2] ?? 0) * dotNL
            totalWeight += dotNL
          }
          const outputOffset = (face * mipSize.width * mipSize.height + y * mipSize.width + x) * 4
          const weight = totalWeight > 0 ? 1 / totalWeight : 0
          mipPixels[outputOffset] = Math.round(Math.min(1, red * weight) * 255)
          mipPixels[outputOffset + 1] = Math.round(Math.min(1, green * weight) * 255)
          mipPixels[outputOffset + 2] = Math.round(Math.min(1, blue * weight) * 255)
          mipPixels[outputOffset + 3] = 255
        }
      }
    }
    specularMipData.push(mipPixels.buffer)
  }
  return specularMipData
}
