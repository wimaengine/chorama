/** @import { WebGLRenderDevice } from "../../../core/index.js" */
import { CompareFunction, MeshVertexLayout, Shader, ShaderSourceType } from "../../../core/index.js"
import { CullFace, PrimitiveTopology, TextureFormat } from "../../../constants/index.js"
import { snapUp } from "../../../math/index.js"
import { View } from "../../../renderer/index.js"
import { fullscreenVertex, ssaoBlurFragment, ssaoFragment } from "../../../shader/index.js"

/** @enum {number} */
const AoPipelineType = /** @type {const} */ ({
  SSAO: 0,
  HBAO: 1
})

export class SSAOPipeline {
  /** @type {number} */ ssaoPipelineId
  /** @type {number} */ hbaoPipelineId
  /** @type {number} */ blurPipelineId
  /** @type {number} */ cameraBindingSize
  /** @type {import("../../../core/layouts/bindgroup.js").WebGLBindGroupLayout} */ bindGroupLayout
  /** @type {import("../../../core/layouts/bindgroup.js").WebGLBindGroupLayout} */ blurBindGroupLayout

  /** @param {import("../../../renderer/renderer.js").WebGLRenderer} renderer @param {WebGLRenderDevice} device */
  constructor(renderer, device) {
    this.cameraBindingSize = snapUp(View.BlockSize, device.limits.minUniformBufferOffsetAlignment)
    this.bindGroupLayout = device.createBindGroupLayout({
      label: "SSAOBindGroupLayout",
      entries: [
        { binding: 0, name: "CameraBlock", visibility: 0, buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: this.cameraBindingSize } },
        { binding: 1, name: "depthTexture", visibility: 0, texture: { viewDimension: "2d", sampleType: "depth" } },
        { binding: 2, name: "depthTexture", visibility: 0, sampler: { type: "filtering" } },
        { binding: 3, name: "normalTexture", visibility: 0, texture: { viewDimension: "2d", sampleType: "float" } },
        { binding: 4, name: "normalTexture", visibility: 0, sampler: { type: "filtering" } },
        { binding: 5, name: "SSAOSettings", visibility: 0, buffer: { type: "uniform", minBindingSize: 16 } }
      ]
    })
    this.blurBindGroupLayout = device.createBindGroupLayout({
      label: "SSAOBlurBindGroupLayout",
      entries: [
        { binding: 0, name: "CameraBlock", visibility: 0, buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: this.cameraBindingSize } },
        { binding: 1, name: "aoTexture", visibility: 0, texture: { viewDimension: "2d", sampleType: "float" } },
        { binding: 2, name: "aoTexture", visibility: 0, sampler: { type: "filtering" } },
        { binding: 3, name: "depthTexture", visibility: 0, texture: { viewDimension: "2d", sampleType: "depth" } },
        { binding: 4, name: "depthTexture", visibility: 0, sampler: { type: "filtering" } }
      ]
    })
    const vertex = new Shader({ source: fullscreenVertex, sourceType: ShaderSourceType.WESL, defines: new Map(renderer.defines), includes: new Map(renderer.includes) })
    const blurFragment = new Shader({ source: ssaoBlurFragment, sourceType: ShaderSourceType.WESL, defines: new Map(renderer.defines), includes: new Map(renderer.includes) })
    this.ssaoPipelineId = createAoPipeline(renderer, device, this.bindGroupLayout, vertex, AoPipelineType.SSAO)
    this.hbaoPipelineId = createAoPipeline(renderer, device, this.bindGroupLayout, vertex, AoPipelineType.HBAO)
    this.blurPipelineId = renderer.caches.createRenderPipelineTask(device, {
      layout: device.createPipelineLayout({ bindGroupLayouts: [this.blurBindGroupLayout] }),
      depthWrite: false,
      depthCompare: CompareFunction.Always,
      cullFace: CullFace.None,
      topology: PrimitiveTopology.Triangles,
      vertexLayout: new MeshVertexLayout([]),
      vertex,
      fragment: { source: blurFragment, targets: [{ format: TextureFormat.R8Unorm }] }
    })
  }
}

/**
 * @param {import("../../../renderer/renderer.js").WebGLRenderer} renderer
 * @param {WebGLRenderDevice} device
 * @param {import("../../../core/layouts/bindgroup.js").WebGLBindGroupLayout} bindGroupLayout
 * @param {Shader} vertex
 * @param {number} type
 */
function createAoPipeline(renderer, device, bindGroupLayout, vertex, type) {
  let useSsao = false
  let useHbao = false
  switch (type) {
    case AoPipelineType.SSAO:
      useSsao = true
      break
    case AoPipelineType.HBAO:
      useHbao = true
      break
    default:
      throw new Error(`Unknown AO pipeline type: ${type}`)
  }

  const fragment = new Shader({ source: ssaoFragment, sourceType: ShaderSourceType.WESL, defines: new Map(renderer.defines), includes: new Map(renderer.includes) })
  fragment.defines.set("SSAO", useSsao)
  fragment.defines.set("HBAO", useHbao)
  return renderer.caches.createRenderPipelineTask(device, {
    layout: device.createPipelineLayout({ bindGroupLayouts: [bindGroupLayout] }),
    depthWrite: false,
    depthCompare: CompareFunction.Always,
    cullFace: CullFace.None,
    topology: PrimitiveTopology.Triangles,
    vertexLayout: new MeshVertexLayout([]),
    vertex,
    fragment: { source: fragment, targets: [{ format: TextureFormat.R8Unorm }] }
  })
}
