/** @import { WebGLBindGroup } from "../webgl/bindgroup.js" */
/** @import { WebGLBindGroupLayout } from "./bindgroup.js" */
import { assert } from "../../utils/index.js";

export class WebGLPipelineLayout {
  /**
   * @readonly
   * @type {string | undefined}
   */
  label

  /**
   * @package
   * @readonly
   * @type {(WebGLBindGroupLayout | undefined)[]}
   */
  bindGroupLayouts

  /**
   * @private
   * @type {number}
   */
  bindingPoint = 0

  /**
   * @private
   * @type {number}
   */
  textureUnit = 0

  /**
   * @private
   * @type {Map<number, number>}
   */
  bindGroupBufferPoints = new Map()

  /**
   * @private
   * @type {Map<number, number>}
   */
  bindGroupTextureUnits = new Map()

  /**
   * @private
   * @type {Map<string, number>}
   */
  bindingPointsByName = new Map()

  /**
   * @private
   * @type {Map<string, number>}
   */
  textureUnitsByName = new Map()

  /**
   * @param {WebGLPipelineLayoutDescriptor} descriptor
   */
  constructor({ label, bindGroupLayouts }) {
    this.label = label
    this.bindGroupLayouts = [...bindGroupLayouts]

    for (let bindGroupIndex = 0; bindGroupIndex < this.bindGroupLayouts.length; bindGroupIndex++) {
      const layout = this.bindGroupLayouts[bindGroupIndex]
      assert(layout, `Pipeline layout is missing bind group layout ${bindGroupIndex}`)
      this.allocateBindGroupBufferPoints(bindGroupIndex, layout)
    }
  }

  /**
   * @param {number} index
   */
  getBindGroupLayout(index) {
    return this.bindGroupLayouts[index]
  }

  /**
   * @package
   * @param {number} bindGroupIndex
   * @param {number} binding
   * @returns {number | undefined}
   */
  getBindGroupBufferPoint(bindGroupIndex, binding) {
    return this.bindGroupBufferPoints.get(bindingKey(bindGroupIndex, binding))
  }

  /**
   * @package
   * @param {number} bindGroupIndex
   * @param {number} binding
   * @returns {number | undefined}
   */
  getBindGroupTextureUnit(bindGroupIndex, binding) {
    return this.bindGroupTextureUnits.get(bindingKey(bindGroupIndex, binding))
  }

  /**
   * @private
   * @param {number} bindGroupIndex
   * @param {WebGLBindGroupLayout} layout
   */
  allocateBindGroupBufferPoints(bindGroupIndex, layout) {
    assert(layout, `Pipeline layout is missing bind group layout ${bindGroupIndex}`)

    for (const entry of layout.entries) {
      const key = bindingKey(bindGroupIndex, entry.binding)

      if (entry.buffer !== undefined && !this.bindGroupBufferPoints.has(key)) {
        this.bindGroupBufferPoints.set(key, this.reserveBindingPoint(entry.name))
      }

      if (
        (entry.texture !== undefined || entry.sampler !== undefined) &&
        !this.bindGroupTextureUnits.has(key)
      ) {
        this.bindGroupTextureUnits.set(key, this.reserveTextureUnit(entry.name))
      }
    }
  }

  /**
   * @param {string | undefined} [name]
   * @returns {number}
   */
  reserveBindingPoint(name) {
    if (name !== undefined) {
      const existing = this.bindingPointsByName.get(name)

      if (existing !== undefined) {
        return existing
      }
    }

    const point = this.bindingPoint
    this.bindingPoint += 1

    if (name !== undefined) {
      this.bindingPointsByName.set(name, point)
    }

    return point
  }

  /**
   * @param {string | undefined} [name]
   * @returns {number}
   */
  reserveTextureUnit(name) {
    if (name !== undefined) {
      const existing = this.textureUnitsByName.get(name)
      if (existing !== undefined) return existing
    }

    const unit = this.textureUnit++
    if (name !== undefined) this.textureUnitsByName.set(name, unit)
    return unit
  }

  /**
   * @param {number} index
   * @param {WebGLBindGroup} bindGroup
   */
  isBindGroupCompatible(index, bindGroup) {
    const layout = this.getBindGroupLayout(index)

    return layout ? layout.compatibleWith(bindGroup.layout) : false
  }
}

/**
 * Bind groups occupy the low 31 bits and bindings occupy the remaining bits.
 * @param {number} group
 * @param {number} binding
 */
function bindingKey(group, binding) {
  return group + binding * 0x80000000
}

/**
 * @typedef WebGLPipelineLayoutDescriptor
 * @property {string} [label]
 * @property {WebGLBindGroupLayout[]} bindGroupLayouts
 */
