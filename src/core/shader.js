import { link } from "wesl/core"

/** @enum {number} */
export const ShaderSourceType = /** @type {const} */ ({
  GLSL: 0,
  WGSL: 1,
  WESL: 2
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
   * @type {Map<string, boolean | number>}
   */
  defines

  /**
   * @type {Map<string, string>}
   */
  includes
  /**
   * @param {ShaderDescriptor} descriptor 
   */
  constructor({ source, code, sourceType = ShaderSourceType.GLSL, defines, includes } = {}) {
    this.source = source ?? code ?? ""
    this.sourceType = sourceType
    this.defines = new Map()
    for (const [name, value] of defines ?? []) {
      if (value !== undefined) this.defines.set(name, value)
    }
    this.includes = new Map(includes ?? [])
  }

  /**
   * Compile this shader for the requested output language.
   *
   * GLSL source is preprocessed directly. WESL is linked to WGSL here; the
   * render device translates WGSL to GLSL when it creates a shader module.
   *
   * @returns {Promise<string>}
   */
  async compile() {
    const { source, defines, includes } = this

    if (this.sourceType === ShaderSourceType.GLSL) {
      return await preprocessShader(source, includes, defines)
    }

    let wgsl = source

    if (this.sourceType === ShaderSourceType.WESL) {
      const weslSrc = Object.fromEntries(includes)
      weslSrc["main"] = source
      const linked = await link({
        rootModuleName: "chorama::main",
        packageName: "chorama",
        weslSrc,
        conditions: /** @type {Record<string, boolean>} */ (Object.fromEntries(
          [...defines].filter(([, value]) => typeof value === "boolean")
        )),
        constants: /** @type {Record<string, number>} */ (Object.fromEntries(
          [...defines].filter(([, value]) => typeof value === "number")
        ))
      })
      wgsl = linked.dest
    } else if (this.sourceType !== ShaderSourceType.WGSL) {
      throw new Error(`Unsupported shader source type: ${this.sourceType}`)
    }

    return wgsl
  }
}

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
 * @property {Map<string, boolean | number>} [defines]
 * @property {Map<string,string>} [includes]
 */

// TODO: Maybe add error as a return type when something unexpected happens
// e.g when an include in the shader does not exist.
/**
 * @param {string} source
 * @param {ReadonlyMap<string,string>} includes 
 * @param {ReadonlyMap<string, boolean | number>} defines
 * @returns {Promise<string>}
 */
async function preprocessShader(source, includes, defines) {
  const version = "#version 300 es"
  const mergedDefines = [...defines.entries()]
    .filter(([, value]) => value !== false)
    .map(([name, value]) => `#define ${name} ${value === true ? 1 : value}`)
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
