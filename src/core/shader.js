import { link } from "wesl/core"

/** @enum {number} */
export const ShaderSourceType = /** @type {const} */ ({
  GLSL: 0,
  WGSL: 1,
  WESL: 2
})

/** @enum {number} */
export const ShaderOutputType = /** @type {const} */ ({
  GLSL: 0,
  WGSL: 1
})

export class Shader {

  /**
   * @readonly
   * @type {string}
   */
  source

  /** @readonly @type {number} */
  sourceType

  /**
   * @type {Map<string,string>}
   */
  includes

  /**
   * @type {Map<string,string>}
   */
  defines
  /**
   * @param {ShaderDescriptor} descriptor 
   */
  constructor({ source, code, sourceType = ShaderSourceType.GLSL, defines, includes } = {}) {
    this.source = source ?? code ?? ""
    this.sourceType = sourceType
    this.defines = new Map(defines ?? [])
    this.includes = new Map(includes ?? [])
  }

  /**
   * Compile this shader for the requested output language.
   *
   * GLSL source is preprocessed directly. WESL is linked to WGSL here; the
   * adapter handles WGSL-to-GLSL translation when GLSL output is requested.
   *
   * @param {ShaderCompilerAdapter} adapter
   * @param {ShaderOutputTypeValue} output
   * @param {"vertex" | "fragment"} stage
   * @returns {Promise<string>}
   */
  async compile(adapter, output, stage) {
    const { source, defines, includes } = this

    if (this.sourceType === ShaderSourceType.GLSL) {
      if (output !== ShaderOutputType.GLSL) {
        throw new Error("GLSL source can only be compiled to GLSL")
      }
      return await preprocessShader(source, includes, defines)
    }

    let wgsl = source

    if (this.sourceType === ShaderSourceType.WESL) {
      const weslSrc = Object.fromEntries(includes)
      weslSrc["main"] = source
      const conditions = Object.fromEntries(
        [...defines].map(([name, value]) => [name, value !== "false" && value !== "0"])
      )
      const linked = await link({
        rootModuleName: "main",
        weslSrc,
        conditions
      })
      wgsl = linked.dest
    } else if (this.sourceType !== ShaderSourceType.WGSL) {
      throw new Error(`Unsupported shader source type: ${this.sourceType}`)
    }

    if (output === ShaderOutputType.WGSL) {
      return wgsl
    }

    return await adapter.compile({
      source: wgsl,
      stage
    })
  }
}

/**
 * @typedef {object} ShaderCompilerAdapter
 * @property {(options: {
 *   source: string,
 *   stage: "vertex" | "fragment"
 * }) => Promise<string> | string} compile
 */

/** @typedef {0 | 1} ShaderOutputTypeValue */

const shaderPrecision = [
  "precision mediump float;",
  "precision mediump int;",
  "precision mediump sampler2D;",
  "precision mediump samplerCube;",
  "precision mediump sampler2DArray;",
  "precision mediump sampler3D;"
].join("\n")

/**
 * @typedef ShaderDescriptor
 * @property {string} [source]
 * @property {string} [code]
 * @property {number} [sourceType]
 * @property {Map<string,string>} [defines]
 * @property {Map<string,string>} [includes]
 */

// TODO: Maybe add error as a return type when something unexpected happens
// e.g when an include in the shader does not exist.
/**
 * @param {string} source
 * @param {ReadonlyMap<string,string>} includes 
 * @param {ReadonlyMap<string,string>} defines
 * @returns {Promise<string>}
 */
async function preprocessShader(source, includes, defines) {
  const version = "#version 300 es"
  const mergedDefines = [...defines.entries()]
    .map(([name, value]) => `#define ${name} ${value}`)
    .join("\n")
  const preprocessed = source.replace(/#include <(.*?)>/g, (_, name) => {
    const include = includes.get(name)
    if (!include) {
      console.error(`Could not find the include "${name}"`)
    }
    return include || ""
  })
  return [version, mergedDefines, shaderPrecision, preprocessed]
    .filter(Boolean)
    .join("\n")
}
