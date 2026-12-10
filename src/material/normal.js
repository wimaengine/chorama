import { Material } from "./material.js"
import { OpaqueMode } from "./alphablend.js"
import { basicVertexWesl, normalFragmentWesl, normalPrepassWesl} from "../shader/index.js"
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
    return [basicVertexWesl, ShaderSourceType.WESL]
  }

  /**
   * @override
   * @returns {[string, ShaderSourceType]}
   */
  fragment() {
    return [normalFragmentWesl, ShaderSourceType.WESL]
  }

  /**
   * @override
   * @returns {[string, ShaderSourceType]}
   */
  prepassFragment() {
    return [normalPrepassWesl, ShaderSourceType.WESL]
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
