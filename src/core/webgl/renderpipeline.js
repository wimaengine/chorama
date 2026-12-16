/**@import { RenderTargetDescriptor } from './descriptors.js' */
import { CullFace, FrontFaceDirection, PrimitiveTopology } from "../../constants/index.js";
import { CompareFunction } from "../constants.js";
import { MeshVertexLayout, WebGLPipelineLayout } from "../layouts/index.js";

/**
 * @typedef WebGLRenderPipelineOptions
 * @property {WebGLProgram} program
 * @property {Map<number, number>} textureUnits
 * @property {({ group: number, binding: number } | undefined)[]} samplerBindings
 * @property {WebGLPipelineLayout} layout
 * @property {RenderTargetDescriptor[]} targets
 * @property {MeshVertexLayout} vertexLayout
 * @property {PrimitiveTopology} topology
 * @property {CullFace} cullFace
 * @property {boolean} depthWrite
 * @property {CompareFunction} depthCompare
 * @property {FrontFaceDirection} frontFace
 */

export class WebGLRenderPipeline {
  /**
   * @readonly
   * @type {Map<number, number>}
   */
  textureUnits

  /**
   * @readonly
   * @type {({ group: number, binding: number } | undefined)[]}
   */
  samplerBindings

  /**
   * @readonly
   * @type {WebGLPipelineLayout}
   */
  layout

  /**
   * @param {WebGLRenderPipelineOptions} descriptor
   */
  constructor({
    program,
    textureUnits,
    samplerBindings,
    targets,
    layout,
    topology,
    vertexLayout,
    depthCompare,
    depthWrite,
    cullFace,
    frontFace
  }) {
    this.program = program
    this.textureUnits = textureUnits
    this.samplerBindings = samplerBindings
    this.vertexLayout = vertexLayout
    this.topology = topology
    this.cullMode = cullFace
    this.depthCompare = depthCompare
    this.depthWrite = depthWrite
    this.frontFace = frontFace
    this.targets = targets
    this.layout = layout
  }

  /**
   * @param {WebGL2RenderingContext} gl
   */
  dispose(gl) {
    gl.deleteProgram(this.program)
  }
}
