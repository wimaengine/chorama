/** @import { WebGLRenderDevice } from "../../../core/index.js" */
import { CompareFunction, MeshVertexLayout, Shader, ShaderSourceType } from "../../../core/index.js"
import { CullFace, PrimitiveTopology, TextureFormat } from "../../../constants/index.js"
import { bloomFragmentWesl, fullscreenVertexWesl } from "../../../shader/index.js"
import { BloomUniform } from "./bloomuniform.js"

export class BloomPipeline {
  /**
   * @type {number}
   */
  extractPipelineId

  /**
   * @type {number}
   */
  accumulatePipelineId

  /**
   * @type {number}
   */
  compositePipelineId

  /**
   * @readonly
   * @type {import("../../../core/layouts/bindgroup.js").WebGLBindGroupLayout}
   */
  extractBindGroupLayout

  /**
   * @readonly
   * @type {import("../../../core/layouts/bindgroup.js").WebGLBindGroupLayout}
   */
  accumulateBindGroupLayout

  /**
   * @readonly
   * @type {import("../../../core/layouts/bindgroup.js").WebGLBindGroupLayout}
   */
  compositeBindGroupLayout

  /**
   * @param {import("../../../renderer/renderer.js").WebGLRenderer} renderer
   * @param {WebGLRenderDevice} renderDevice
   */
  constructor(renderer, renderDevice) {
    this.extractBindGroupLayout = renderDevice.createBindGroupLayout({
      label: "BloomExtractBindGroupLayout",
      entries: [
        {
          binding: 0,
          name: "BloomBlock",
          visibility: 0,
          buffer: {
            type: "uniform",
            hasDynamicOffset: true,
            minBindingSize: BloomUniform.getBindingSize(renderDevice)
          }
        },
        {
          binding: 1,
          name: "mainTexture",
          visibility: 0,
          texture: {
            viewDimension: "2d",
            sampleType: "float"
          }
        },
        {
          binding: 2,
          name: "mainTexture",
          visibility: 0,
          sampler: {
            type: "filtering"
          }
        }
      ]
    })

    this.accumulateBindGroupLayout = renderDevice.createBindGroupLayout({
      label: "BloomAccumulateBindGroupLayout",
      entries: [
        {
          binding: 0,
          name: "accumTexture",
          visibility: 0,
          texture: {
            viewDimension: "2d",
            sampleType: "float"
          }
        },
        {
          binding: 1,
          name: "accumTexture",
          visibility: 0,
          sampler: {
            type: "filtering"
          }
        },
        {
          binding: 2,
          name: "bloomTexture",
          visibility: 0,
          texture: {
            viewDimension: "2d",
            sampleType: "float"
          }
        },
        {
          binding: 3,
          name: "bloomTexture",
          visibility: 0,
          sampler: {
            type: "filtering"
          }
        }
      ]
    })

    this.compositeBindGroupLayout = renderDevice.createBindGroupLayout({
      label: "BloomCompositeBindGroupLayout",
      entries: [
        {
          binding: 0,
          name: "BloomBlock",
          visibility: 0,
          buffer: {
            type: "uniform",
            hasDynamicOffset: true,
            minBindingSize: BloomUniform.getBindingSize(renderDevice)
          }
        },
        {
          binding: 1,
          name: "sceneTexture",
          visibility: 0,
          texture: {
            viewDimension: "2d",
            sampleType: "float"
          }
        },
        {
          binding: 2,
          name: "sceneTexture",
          visibility: 0,
          sampler: {
            type: "filtering"
          }
        },
        {
          binding: 3,
          name: "bloomTexture",
          visibility: 0,
          texture: {
            viewDimension: "2d",
            sampleType: "float"
          }
        },
        {
          binding: 4,
          name: "bloomTexture",
          visibility: 0,
          sampler: {
            type: "filtering"
          }
        }
      ]
    })

    this.extractPipelineId = createBloomPipeline(
      renderDevice,
      renderer,
      this.extractBindGroupLayout,
      "EXTRACT_BRIGHT"
    )
    this.accumulatePipelineId = createBloomPipeline(
      renderDevice,
      renderer,
      this.accumulateBindGroupLayout,
      "ACCUMULATE_BLOOM"
    )
    this.compositePipelineId = createBloomPipeline(
      renderDevice,
      renderer,
      this.compositeBindGroupLayout,
      "COMPOSITE_BLOOM"
    )
  }
}

/**
 * @param {WebGLRenderDevice} device
 * @param {import("../../../renderer/renderer.js").WebGLRenderer} renderer
 * @param {import("../../../core/layouts/bindgroup.js").WebGLBindGroupLayout} bindGroupLayout
 * @param {string} define
 * @returns {number}
 */
function createBloomPipeline(device, renderer, bindGroupLayout, define) {
  const vertexShader = new Shader({
    source: fullscreenVertexWesl,
    sourceType: ShaderSourceType.WESL,
    defines: new Map(renderer.defines),
    includes: new Map(renderer.includes)
  })
  const fragmentShader = new Shader({
    source: bloomFragmentWesl,
    sourceType: ShaderSourceType.WESL,
    defines: new Map(renderer.defines),
    includes: new Map(renderer.includes)
  })

  fragmentShader.defines.set(define, true)

  /**
   * @type {import("../../../caches/cache.js").ShaderRenderPipelineDescriptor}
   */
  const descriptor = {
    layout: device.createPipelineLayout({
      bindGroupLayouts: [bindGroupLayout]
    }),
    depthWrite: false,
    depthCompare: CompareFunction.Always,
    cullFace: CullFace.None,
    topology: PrimitiveTopology.Triangles,
    vertexLayout: new MeshVertexLayout([]),
    vertex: vertexShader,
    fragment: {
      source: fragmentShader,
      targets: [{
        format: TextureFormat.RGBA16Float
      }]
    }
  }

  const newId = renderer.caches.createRenderPipelineTask(device, descriptor)
  return newId
}
