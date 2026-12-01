import { Object3D } from "../../../objects";
import { TextureType, TextureFormat, TextureWrap, TextureFilter } from "../../../constants";
import { Texture, Sampler } from "../../../texture";
import { Vector2, Vector3, clamp } from "../../../math/index.js"

/**
 * @typedef {object} ShadowMapOptions
 * @property {Vector3} [size] Maximum width, height and array layers. Defaults to 4096 × 4096 and the device layer limit.
 * @property {typeof TextureFormat.Depth16Unorm | typeof TextureFormat.Depth24Plus | typeof TextureFormat.Depth32Float} [format]
 */

export class ShadowMap {
  /**
   * Packed shadow rectangles tracked per active atlas layer.
   * @private
   * @type {ShadowAtlasPage[]}
   */
  pages = []

  /** @readonly */
  shadowAtlas

  sampler = new Sampler({
    wrapR: TextureWrap.Clamp,
    wrapS: TextureWrap.Clamp,
    wrapT: TextureWrap.Clamp,
    minificationFilter: TextureFilter.Nearest,
    magnificationFilter: TextureFilter.Nearest,
    mipmapFilter: undefined
  });

  /** @readonly */
  maxWidth
  /** @readonly */
  maxHeight
  /** @readonly */
  maxDepth

  /**
   * @param {import("../../../core/index.js").WebGLRenderDevice} renderDevice
   * @param {ShadowMapOptions} [options]
   */
  constructor(renderDevice, {
    size = new Vector3(4096, 4096, renderDevice.limits.maxTextureArrayLayers),
    format = TextureFormat.Depth16Unorm
  } = {}) {
    const { maxTextureArrayLayers, maxTextureDimension2D } = renderDevice.limits

    this.maxWidth = clamp(Math.floor(size.x), 1, maxTextureDimension2D)
    this.maxHeight = clamp(Math.floor(size.y), 1, maxTextureDimension2D)
    this.maxDepth = clamp(Math.floor(size.z), 1, maxTextureArrayLayers)
    this.shadowAtlas = new Texture({
      type: TextureType.Texture2DArray,
      format,
      width: 1,
      height: 1,
      depth: 1
    })
  }

  /**
   * @type {Map<Object3D, ShadowIndex>}
   */
  inner = new Map();

  reset() {
    this.pages.length = 0
    this.shadowAtlas.width = 1
    this.shadowAtlas.height = 1
    this.shadowAtlas.depth = 1
    this.inner.forEach((area) => {
      area.enabled = false;
      area.spaceIndex = -1;
      area.spaceCount = 0;
    });
  }

  /**
   * Allocates a packed rectangle across one or more consecutive layers.
   *
   * @param {Vector2} resolution
   * @param {number} [layers=1]
   * @returns {ShadowAllocation | undefined}
   */
  allocate(resolution, layers = 1) {
    const atlasWidth = this.maxWidth
    const atlasHeight = this.maxHeight
    const width = Math.max(1, Math.ceil(resolution?.x ?? atlasWidth))
    const height = Math.max(1, Math.ceil(resolution?.y ?? atlasHeight))
    const layerCount = Math.max(1, Math.ceil(layers))

    if (width > atlasWidth || height > atlasHeight) {
      console.error("Shadow resolution exceeds the atlas size")
      return undefined
    }

    if (layerCount > this.maxDepth) {
      console.error("Shadow allocation requires more layers than the atlas provides")
      return undefined
    }

    for (let baseLayer = 0; baseLayer + layerCount <= this.maxDepth; baseLayer++) {
      const location = findAllocationLocation(this.pages, baseLayer, layerCount, width, height, atlasWidth, atlasHeight)

      if (!location) {
        continue
      }

      const allocation = new ShadowAllocation()
      allocation.layer = baseLayer
      allocation.offset.x = location.x
      allocation.offset.y = location.y
      allocation.size.x = width
      allocation.size.y = height

      ensurePageCount(this.pages, this.shadowAtlas, baseLayer + layerCount)
      const right = location.x + width
      const bottom = location.y + height
      if (right > this.shadowAtlas.width) this.shadowAtlas.width = right
      if (bottom > this.shadowAtlas.height) this.shadowAtlas.height = bottom

      for (let layer = baseLayer; layer < baseLayer + layerCount; layer++) {
        const page = this.pages[layer]

        if (!page) {
          continue
        }

        page.allocations.push(allocation)
      }

      // Callers may edit the result; keep the packed region stable for subsequent allocations.
      return allocation.clone()
    }

    console.error("Shadow atlas is full, some shadows will be ignored")
    return undefined
  }

  /**
   * @param {Object3D} object
   */
  getOrSet(object) {
    const item = this.inner.get(object);

    if (item) {
      return item;
    }

    const newItem = new ShadowIndex();

    this.inner.set(object, newItem);
    return newItem;
  }
}

export class ShadowIndex {
  enabled = false;
  spaceIndex = -1;
  spaceCount = 0;
}

class ShadowAtlasPage {
  /**
   * @type {ShadowAllocation[]}
   */
  allocations = []
}

export class ShadowAllocation {
  layer = 0
  offset = new Vector2()
  size = new Vector2()

  clone() {
    const allocation = new ShadowAllocation()
    allocation.layer = this.layer
    allocation.offset.copy(this.offset)
    allocation.size.copy(this.size)
    return allocation
  }
}

/**
 * @param {ShadowAtlasPage[]} pages
 * @param {number} baseLayer
 * @param {number} layerCount
 * @param {number} width
 * @param {number} height
 * @param {number} atlasWidth
 * @param {number} atlasHeight
 * @returns {{ x: number, y: number } | undefined}
 */
function findAllocationLocation(pages, baseLayer, layerCount, width, height, atlasWidth, atlasHeight) {
  const xCandidates = new Set([0, atlasWidth - width])
  const yCandidates = new Set([0, atlasHeight - height])

  for (let layer = baseLayer; layer < baseLayer + layerCount; layer++) {
    const page = pages[layer]

    if (!page) {
      continue
    }

    for (const { offset, size } of page.allocations) {
      xCandidates.add(offset.x)
      xCandidates.add(offset.x + size.x)
      yCandidates.add(offset.y)
      yCandidates.add(offset.y + size.y)
    }
  }

  const xs = Array.from(xCandidates)
    .filter((value) => value >= 0 && value + width <= atlasWidth)
    .sort((a, b) => a - b)
  const ys = Array.from(yCandidates)
    .filter((value) => value >= 0 && value + height <= atlasHeight)
    .sort((a, b) => a - b)

  for (let yi = 0; yi < ys.length; yi++) {
    const y = ys[yi]

    if (y === undefined) {
      continue
    }

    for (let xi = 0; xi < xs.length; xi++) {
      const x = xs[xi]

      if (x === undefined) {
        continue
      }

      if (fitsInLayers(pages, baseLayer, layerCount, x, y, width, height)) {
        return { x, y }
      }
    }
  }

  return undefined
}

/**
 * @param {ShadowAtlasPage[]} pages
 * @param {number} baseLayer
 * @param {number} layerCount
 * @param {number} x
 * @param {number} y
 * @param {number} width
 * @param {number} height
 * @returns {boolean}
 */
function fitsInLayers(pages, baseLayer, layerCount, x, y, width, height) {
  const right = x + width
  const bottom = y + height

  for (let layer = baseLayer; layer < baseLayer + layerCount; layer++) {
    const page = pages[layer]

    if (!page) {
      continue
    }

    for (const { offset, size } of page.allocations) {
      if (offset.x < right && x < offset.x + size.x && offset.y < bottom && y < offset.y + size.y) {
        return false
      }
    }
  }

  return true
}

/**
 * Ensures the atlas has at least the requested number of active layers.
 *
 * @param {ShadowAtlasPage[]} pages
 * @param {Texture} shadowAtlas
 * @param {number} layerCount
 */
function ensurePageCount(pages, shadowAtlas, layerCount) {
  const targetCount = Math.max(1, Math.ceil(layerCount))

  while (pages.length < targetCount) {
    pages.push(new ShadowAtlasPage())
  }

  if (shadowAtlas.depth !== pages.length) {
    shadowAtlas.depth = pages.length
  }
}
