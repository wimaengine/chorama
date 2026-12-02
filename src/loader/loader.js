/**
 * @enum {number}
 */
export const OnAssetLoadedStrategy = /**@type {const}*/({
  Original: 0,
  Clone: 1
})

/**
 * @template {Clonable<Asset> & Copyable<Asset>} Asset
 * @template {LoadSettings} [Settings = LoadSettings]
 */
export class Loader {
  /**
   * @readonly
   * @type {Constructor<Asset>}
   */
  asset

  /**
   * @protected
   * @type {OnAssetLoadedStrategy}
   */
  strategy = OnAssetLoadedStrategy.Clone

  /**
   * @private
   * @readonly
   * @type {Map<string,Asset>}
   */
  assets = new Map()

  /**
   * @private
   * @readonly
   * @type {Map<string,[Asset,((asset:Asset)=>void) | undefined][]>}
   */
  toLoad = new Map()

  /**
   * Copies the parsed asset into a waiting clone.
   *
   * Subclasses can override this to keep wrapper state and only inject a
   * subset of the parsed data.
   *
   * @protected
   * @type {(destination: Asset, source: Asset) => void}
   */
  copyFn = (destination, source) => {
    destination.copy(source)
  }

  /**
   * @param {Constructor<Asset>} asset
   */
  constructor(asset) {
    this.asset = asset
  }

  /**
   * @param {Settings & {postprocessor?:(asset:Asset)=>void}} settings
   */
  load(settings) {
    const root = this.default(settings)

    if (this.strategy === OnAssetLoadedStrategy.Clone) {
      const clone = root.clone()
      this.addToLoad(settings.paths.join('/'), clone, settings.postprocessor)
      this.asyncLoad(settings, root)
      return clone
    }

    this.asyncLoad(settings, root)
    return root
  }


  /**
   * @param {Settings} settings
   * @param {Asset} [original]
   */
  async asyncLoad(settings, original) {
    const cachedAsset = original || this.default(settings)
    const { buffers, mimeTypes } = await this.fetch(settings.paths)

    await this.parse(buffers, cachedAsset, settings, mimeTypes)
    this.assets.set(settings.paths.join("/"), cachedAsset)

    const loads = this.toLoad.get(settings.paths.join('/'))

    if (loads) {
      for (let i = 0; i < loads.length; i++) {
        const [clone, postprocessor] = /**@type {[Asset, ((asset: Asset) => void) | undefined]} */ (loads[i]);

        this.copyFn(clone, cachedAsset)

        if (postprocessor) {
          postprocessor(clone)
        }
      }

      loads.length = 0
    }
    return cachedAsset
  }

  /**
   * @private
   * @param {string} url
   * @param {Asset} asset
   * @param {((asset: Asset)=> void) | undefined} postprocessor
   */
  addToLoad(url, asset, postprocessor) {
    const assets = this.toLoad.get(url)

    if (assets) {
      assets.push([asset, postprocessor])
    } else {
      this.toLoad.set(url, [[asset, postprocessor]])
    }
  }
  /**
   * @private
   * @param {string[]} paths
   * @returns {Promise<{ buffers: ArrayBuffer[], mimeTypes: (string | undefined)[] }>}
   */
  async fetch(paths) {
    const responses = await Promise.all(paths.map(async (path) => {
      const response = await fetch(path)
      return {
        buffer: await response.arrayBuffer(),
        mimeType: response.headers.get("content-type")?.split(";")[0]?.trim()
      }
    }))

    return {
      buffers: responses.map(({ buffer }) => buffer),
      mimeTypes: responses.map(({ mimeType }) => mimeType)
    }
  }

  /**
   * @protected
   * @param {ArrayBuffer[]} _buffers
   * @param {Asset} _destination
   * @param {Settings} _settings 
   * @param {(string | undefined)[]} [_mimeTypes]
   * @returns {Promise<void>}
   */
  async parse(_buffers, _destination, _settings, _mimeTypes) {
    if (this.constructor === this.constructor) {
      throw `\`${this.constructor.name}\` cannot be used directly.`
    }
    throw `Implement \`${this.constructor.name}.parse()\``
  }
  /**
   * @protected
   * @param {Settings} _settings 
   * @returns {Asset}
   */
  default(_settings) {
    if (this.constructor === this.constructor) {
      throw `\`${this.constructor.name}\` cannot be used directly.`
    }
    throw `Implement \`${this.constructor.name}.parse()\``
  }
}

/**
 * @typedef LoadSettings
 * @property {string[]} paths
 */

/**
 * @template T
 * @typedef Defaultable
 * @property {()=>T} default
 */

/**
 * @template T
 * @typedef Clonable
 * @property {()=>T} clone
 */

/**
 * @template T
 * @typedef Copyable
 * @property {(other:T)=>T} copy
 */

/**
 * @template [T = unknown]
 * @typedef {new (...args:any[])=>T} Constructor
 */
