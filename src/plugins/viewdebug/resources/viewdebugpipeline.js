/** @import { WebGLRenderDevice } from "../../../core/index.js" */
import { CompareFunction, MeshVertexLayout, Shader, ShaderSourceType } from "../../../core/index.js"
import { CullFace, PrimitiveTopology, TextureFormat } from "../../../constants/index.js"
import { View } from "../../../renderer/index.js"
import { blitFragment, viewDebugDepthFragment, fullscreenVertex } from "../../../shader/index.js"

export class ViewDebugPipeline {
  /** @type {number} */
  colorPipelineId

  /** @type {number} */
  depthPipelineId

  /** @readonly @type {import("../../../core/layouts/bindgroup.js").WebGLBindGroupLayout} */
  colorBindGroupLayout

  /** @readonly @type {import("../../../core/layouts/bindgroup.js").WebGLBindGroupLayout} */
  depthBindGroupLayout

  /**
   * @param {import("../../../renderer/renderer.js").WebGLRenderer} renderer
   * @param {WebGLRenderDevice} renderDevice
   */
  constructor(renderer, renderDevice) {
    this.colorBindGroupLayout = renderDevice.createBindGroupLayout({
      label: "ViewDebugColorBindGroupLayout",
      entries: [
        {
          binding: 1,
          name: "mainTexture",
          visibility: 0,
          texture: { viewDimension: "2d", sampleType: "float" }
        },
        {
          binding: 2,
          name: "mainTexture",
          visibility: 0,
          sampler: { type: "filtering" }
        }
      ]
    })
    this.depthBindGroupLayout = renderDevice.createBindGroupLayout({
      label: "ViewDebugDepthBindGroupLayout",
      entries: [
        {
          binding: 0,
          name: "depthTexture",
          visibility: 0,
          texture: { viewDimension: "2d", sampleType: "depth" }
        },
        {
          binding: 1,
          name: "depthTexture",
          visibility: 0,
          sampler: { type: "filtering" }
        },
        {
          binding: 2,
          name: "CameraBlock",
          visibility: 0,
          buffer: {
            type: "uniform",
            hasDynamicOffset: true,
            minBindingSize: View.BlockSize
          }
        }
      ]
    })

    this.colorPipelineId = createViewDebugPipeline(
      renderer,
      renderDevice,
      this.colorBindGroupLayout,
      blitFragment,
      TextureFormat.RGBA16Float,
      "NORMALS_OUTPUT"
    )
    this.depthPipelineId = createViewDebugPipeline(
      renderer,
      renderDevice,
      this.depthBindGroupLayout,
      viewDebugDepthFragment,
      TextureFormat.RGBA16Float
    )
  }
}

/**
 * @param {import("../../../renderer/renderer.js").WebGLRenderer} renderer
 * @param {WebGLRenderDevice} device
 * @param {import("../../../core/layouts/bindgroup.js").WebGLBindGroupLayout} bindGroupLayout
 * @param {string} fragmentSource
 * @param {TextureFormat} format
 * @param {string} [define]
 */
function createViewDebugPipeline(renderer, device, bindGroupLayout, fragmentSource, format, define) {
  const vertexShader = new Shader({
    source: fullscreenVertex,
    sourceType: ShaderSourceType.WESL,
    defines: new Map(renderer.defines),
    includes: new Map(renderer.includes)
  })
  const fragmentShader = new Shader({
    source: fragmentSource,
    sourceType: ShaderSourceType.WESL,
    defines: new Map(renderer.defines),
    includes: new Map(renderer.includes)
  })

  if (define) {
    fragmentShader.defines.set(define, true)
  }

  return renderer.caches.createRenderPipelineTask(device, {
    layout: device.createPipelineLayout({ bindGroupLayouts: [bindGroupLayout] }),
    depthWrite: false,
    depthCompare: CompareFunction.Always,
    cullFace: CullFace.None,
    topology: PrimitiveTopology.Triangles,
    vertexLayout: new MeshVertexLayout([]),
    vertex: vertexShader,
    fragment: {
      source: fragmentShader,
      targets: [{ format }]
    }
  })
}
