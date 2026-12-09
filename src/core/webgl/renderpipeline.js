/**@import { RenderTargetDescriptor } from './descriptors.js' */
import { CullFace, FrontFaceDirection, PrimitiveTopology } from "../../constants/index.js";
import { CompareFunction } from "../constants.js";
import { MeshVertexLayout, WebGLPipelineLayout } from "../layouts/index.js";

export class WebGLRenderPipeline {
  /**
   * Naga GLSL reflection for shader resources, retained for pipeline binding setup.
   * @readonly
   * @type {import("naga-wasm").GlslReflection}
   */
  glslReflection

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
    glslReflection,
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
    this.glslReflection = glslReflection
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

/**
 * @typedef WebGLRenderPipelineOptions
 * @property {WebGLProgram} program
 * @property {import("naga-wasm").GlslReflection} glslReflection
 * @property {WebGLPipelineLayout} layout
 * @property {RenderTargetDescriptor[]} targets
 * @property {MeshVertexLayout} vertexLayout
 * @property {PrimitiveTopology} topology
 * @property {CullFace} cullFace
 * @property {boolean} depthWrite
 * @property {CompareFunction} depthCompare
 * @property {FrontFaceDirection} frontFace
 */

/**
 * Merge shader reflection and fill resource entries for raw GLSL modules from
 * the pipeline layout.
 * @param {import("naga-wasm").GlslReflection | undefined} vertex
 * @param {import("naga-wasm").GlslReflection | undefined} fragment
 * @param {WebGLPipelineLayout} layout
 * @returns {import("naga-wasm").GlslReflection}
 */
export function createGlslReflection(vertex, fragment, layout) {
  const reflection = {
    textures: { ...vertex?.textures, ...fragment?.textures },
    uniforms: { ...vertex?.uniforms, ...fragment?.uniforms },
    varyings: { ...vertex?.varyings, ...fragment?.varyings },
    clipDistanceCount: Math.max(vertex?.clipDistanceCount ?? 0, fragment?.clipDistanceCount ?? 0)
  }

  for (let group = 0; group < layout.bindGroupLayouts.length; group++) {
    const bindGroupLayout = layout.getBindGroupLayout(group)
    if (!bindGroupLayout) continue

    for (const entry of bindGroupLayout.entries) {
      if (!entry.name) continue
      const binding = { group, binding: entry.binding }

      if (entry.buffer) {
        reflection.uniforms[entry.name] = binding
        continue
      }

      if (entry.texture || entry.sampler) {
        const resources = reflection.textures[entry.name] ?? {}
        reflection.textures[entry.name] = {
          ...resources,
          ...(entry.texture ? { texture: binding } : {}),
          ...(entry.sampler ? { sampler: binding } : {})
        }
      }
    }
  }

  return reflection
}
