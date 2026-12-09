import { Material } from "./material.js"
import { OpaqueMode } from "./alphablend.js"
import { basicVertex, normalFragment, normalPrepassFragment} from "../shader/index.js"
import { ShaderSourceType } from "../core/shader.js"

export class NormalMaterial extends Material {

  /**
   * @type {import("./alphablend.js").AlphaBlend}
   */
  alphaBlend = new OpaqueMode()

  constructor() {
    super()
  }

  /**
   * @override
   * @returns {[string, ShaderSourceType]}
   */
  vertex() {
    return [basicVertex, ShaderSourceType.GLSL]
  }

  /**
   * @override
   * @returns {[string, ShaderSourceType]}
   */
  fragment() {
    return [normalFragment, ShaderSourceType.GLSL]
  }

  /**
   * @override
   * @returns {[string, ShaderSourceType]}
   */
  prepassFragment() {
    return [normalPrepassFragment, ShaderSourceType.GLSL]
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
   * @param {DataView} _data
   */
  getData(_data) {
  }
}
