import { init as initNaga, translate } from "naga-wasm"

/**
 * Runtime WGSL-to-GLSL translator for WebGL pipelines.
 *
 */
export class NagaAdapter {
  /** @type {ReturnType<typeof initNaga>} */
  init

  /** @type {NagaAdapterOptions} */
  options

  /**
   * @param {NagaAdapterOptions} [options]
   */
  constructor(options = {}) {
    this.options = options
    this.init = initNaga()
  }

  /**
   * @param {{source: string, stage: "vertex" | "fragment"}} options
   * @returns {Promise<string>}
   */
  async compile({ source, stage }) {
    await this.init

    const { entryPoint, ...options } = this.options
    return translate({
      from: "wgsl",
      to: "glsl",
      source,
      options: {
        version: "300 es",
        stage,
        entryPoint: entryPoint ?? "main",
        ...options
      }
    })
  }
}

/**
 * @typedef {Omit<import("naga-wasm").GlslWriteOptions, "version" | "stage" | "entryPoint"> & {
 *   version?: import("naga-wasm").GlslWriteOptions["version"],
 *   entryPoint?: string
 * }} NagaAdapterOptions
 */
