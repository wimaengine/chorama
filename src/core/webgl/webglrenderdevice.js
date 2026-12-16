/**@import { WebGLBindGroupDescriptor, WebGLBufferDescriptor, WebGLRenderPipelineDescriptor, WebGLSamplerDescriptor, WebGLShaderModuleDescriptor, WebGLTextureDescriptor } from './descriptors.js' */
/**@import { WebGLBindGroupLayoutDescriptor, WebGLPipelineLayoutDescriptor } from '../layouts/index.js' */
import { CullFace, FrontFaceDirection, TextureFormat, TextureType, getTextureFormatSize } from "../../constants/index.js"
import { assert, assertTrue } from "../../utils/index.js"
import { getFramebufferAttachment, getWebGLTextureFormat, mapWebGLAttachmentToBufferBit } from "../../function.js"
import { WebGLExtensions } from "../extensions.js"
import { WebGLDeviceLimits } from "../limits.js"
import { WebGLCommandEncoder } from "./commandencoder.js"
import { WebGLBindGroupLayout, WebGLPipelineLayout } from "../layouts/index.js"
import { WebGLBindGroup } from "./bindgroup.js"
import { WebGLGPUQueue } from "./gpuqueue.js"
import { WebGLRenderPipeline } from "./renderpipeline.js"
import { GPUBuffer, GPUSampler, GPUTexture, WebGLShaderModule } from "../resources/index.js"
import { allocateTexture2D, allocateCubemap, allocateTexture2DArray, allocateTexture3D, createGlslReflection, createProgramFromShaders, createShaderFromSrc, createTextureUnits, configureSampler } from "./utils.js"
import { CompareFunction } from "../constants.js"
import { init as initNaga, parseWgsl, validate, writeGlsl } from "naga-wasm"

export class WebGLRenderDevice {
  /** @type {ReturnType<typeof initNaga>} */
  nagaInit = initNaga()

  /**
   * @private
   * @type {WebGLFramebuffer}
   */
  drawBuffer
  /**
   * @private
   * @type {WebGLFramebuffer}
   */
  readBuffer
  /**
   * @readonly
   * @type {HTMLCanvasElement}
   */
  canvas

  /**
   * @readonly
   * @type {WebGLExtensions}
   */
  extensions

  /**
   * @readonly
   * @type {WebGLDeviceLimits}
   */
  limits

  /**
   * @readonly
   * @type {WebGL2RenderingContext}
   */
  context

  /**
   * @readonly
   * @type {WebGLGPUQueue}
   */
  queue

  /**
   * @private
   * @readonly
   * @type {WebGLShaderModule}
   */
  noopFragmentShaderModule

  /**
   * @param {HTMLCanvasElement} [canvas]
   */
  constructor(canvas) {
    this.canvas = canvas || document.createElement('canvas')
    const context = this.canvas.getContext('webgl2', {
      depth: false,
      stencil: false,
      antialias: false,
      preserveDrawingBuffer: false
    })

    assert(context, "Webgl context creation failed")

    this.drawBuffer = context.createFramebuffer()
    this.readBuffer = context.createFramebuffer()
    this.context = context
    this.limits = new WebGLDeviceLimits(context)
    this.queue = new WebGLGPUQueue(this.context)
    this.extensions = new WebGLExtensions(this.context)
    this.extensions.get("OES_texture_float_linear")
    this.extensions.get("EXT_color_buffer_float")
    this.noopFragmentShaderModule = this.createShaderModuleRaw({
      code: noopFragment,
      stage: "fragment",
      label: "noopFragment"
    })
  }

  /**
   * Initialize the WebGL device's shader translation support.
   * Clients should await this before creating WGSL or WESL shader modules.
   * @returns {Promise<void>}
   */
  async init() {
    await this.nagaInit
  }

  /**
   *
   * @param {WebGLRenderPipelineDescriptor} descriptor
   */
  createRenderPipeline(descriptor) {
    const fragmentShaderModule = descriptor.fragment?.source ?? this.noopFragmentShaderModule
    const layout = descriptor.layout ?? new WebGLPipelineLayout({ bindGroupLayouts: [] })
    const reflection = createGlslReflection(
      descriptor.vertex.reflection,
      descriptor.fragment?.source.reflection,
      layout
    )
    const { textureUnits, samplerBindings } = createTextureUnits(reflection)

    const program = createProgramFromShaders(
      this.context,
      descriptor.vertex.inner,
      fragmentShaderModule.inner,
      descriptor.vertexLayout,
      reflection,
      layout,
      textureUnits
    )

    assert(program, 'Cannot create webgl render pipeline')

    return new WebGLRenderPipeline({
      program,
      textureUnits,
      samplerBindings,
      layout,
      vertexLayout: descriptor.vertexLayout,
      topology: descriptor.topology,
      targets: descriptor.fragment?.targets || [],
      frontFace: descriptor.frontFace ?? FrontFaceDirection.CCW,
      cullFace: descriptor.cullFace ?? CullFace.Back,
      depthCompare: descriptor.depthCompare ?? CompareFunction.Less,
      depthWrite: descriptor.depthWrite ?? true
    })
  }

  /**
   * Create a shader module from WGSL by translating it to GLSL.
   * @param {WebGLShaderModuleDescriptor} descriptor
   * @returns {WebGLShaderModule}
   */
  createShaderModule(descriptor) {
    const module = parseWgsl(descriptor.code)

    try {
      const info = validate(module)

      try {
        const translated = writeGlsl(module, info, {
          version: "300 es",
          stage: descriptor.stage,
          entryPoint: "main",
          flags: { adjustCoordinateSpace: false },
          reflect: true
        })

        return this.createShaderModuleRaw({
          ...descriptor,
          code: translated.code
        }, translated.reflection)
      } finally {
        info.free()
      }
    } finally {
      module.free()
    }
  }

  /**
   * Create a WebGL shader module directly from GLSL.
   * @param {WebGLShaderModuleDescriptor} descriptor
   * @param {import("naga-wasm").GlslReflection} [reflection]
   * @returns {WebGLShaderModule}
   */
  createShaderModuleRaw(descriptor, reflection) {
    const type = descriptor.stage === "fragment"
      ? WebGL2RenderingContext.FRAGMENT_SHADER
      : WebGL2RenderingContext.VERTEX_SHADER
    const inner = createShaderFromSrc(this.context, descriptor.code, type)

    assert(inner, "Cannot create webgl shader module")

    return new WebGLShaderModule(
      this.context,
      inner,
      descriptor.stage,
      reflection,
      descriptor.label
    )
  }

  /**
   * @param {WebGLBindGroupLayoutDescriptor} descriptor
   */
  createBindGroupLayout(descriptor) {
    return new WebGLBindGroupLayout(descriptor)
  }

  /**
   * @param {WebGLPipelineLayoutDescriptor} descriptor
   */
  createPipelineLayout(descriptor) {
    return new WebGLPipelineLayout(descriptor)
  }

  /**
   * @param {WebGLBindGroupDescriptor} descriptor
   */
  createBindGroup(descriptor) {
    return new WebGLBindGroup(descriptor)
  }

  /**
   * @returns {WebGLCommandEncoder}
   */
  createCommandEncoder() {
    return new WebGLCommandEncoder(this.context, this.drawBuffer, this.readBuffer, this.limits)
  }

  /**
   * @param {WebGLBufferDescriptor} descriptor
   * @returns {GPUBuffer}
   */
  createBuffer({
    size,
    usage,
    type
  }) {
    const { context } = this
    const buffer = context.createBuffer()

    context.bindBuffer(type, buffer)
    context.bufferData(type, size, usage)

    return new GPUBuffer(context, buffer, type, size)
  }

  /**
   * @param {WebGLTextureDescriptor} descriptor
   * @returns {GPUTexture}
   */
  createTexture(descriptor) {
    const { width, height, depth = 1, mipmapCount = 1, type, format } = descriptor
    const { context } = this
    const texture = context.createTexture()
    const form = getWebGLTextureFormat(format)

    assert(form, "Invalid texture format")

    context.bindTexture(type, texture)
    switch (type) {
      case TextureType.Texture2D:
        allocateTexture2D(context, descriptor, form)
        break
      case TextureType.TextureCubeMap:
        allocateCubemap(context, descriptor, form)
        break
      case TextureType.Texture2DArray:
        allocateTexture2DArray(context, descriptor, form)
        break
      case TextureType.Texture3D:
        allocateTexture3D(context, descriptor, form)
        break
      default:
        throw "The texture type is not supported."
    }
    const pixelSize = getTextureFormatSize(format)
    return new GPUTexture(context, texture, type, form, format, width, height, depth, mipmapCount, pixelSize)
  }

  /**
   * @param {WebGLSamplerDescriptor} sampler
   * @returns {GPUSampler}
   */
  createSampler(sampler) {
    const { context } = this
    const webglSampler = context.createSampler()

    assert(webglSampler, "Invalid sampler")
    configureSampler(context, webglSampler, sampler)

    return new GPUSampler(context, webglSampler, sampler.compare !== undefined ? "comparison" : "filtering")
  }

  /**
   * @param {WebGLRenderbuffer} source
   * @param {TextureFormat} sourceFormat
   * @param {GPUTexture} destination
   */
  copyRenderBufferToTexture(source, sourceFormat, destination) {
    const { context } = this

    assertTrue(destination.inner !== null, "Cannot copy into the default framebuffer texture")
    const srcAttachment = getFramebufferAttachment(sourceFormat)
    const dstAttachment = getFramebufferAttachment(destination.actualFormat)

    assertTrue(srcAttachment === dstAttachment, "Textures need to bind to same attachment to be copy to each other")

    context.bindFramebuffer(WebGL2RenderingContext.DRAW_FRAMEBUFFER, this.drawBuffer)
    context.bindFramebuffer(WebGL2RenderingContext.READ_FRAMEBUFFER, this.readBuffer)

    context.framebufferRenderbuffer(
      WebGL2RenderingContext.READ_FRAMEBUFFER,
      srcAttachment,
      WebGL2RenderingContext.RENDERBUFFER,
      source
    )
    context.framebufferTexture2D(
      WebGL2RenderingContext.DRAW_FRAMEBUFFER,
      dstAttachment,
      WebGL2RenderingContext.TEXTURE_2D,
      destination.inner,
      0
    )

    context.blitFramebuffer(
      0, 0, destination.width, destination.height,
      0, 0, destination.width, destination.height,
      mapWebGLAttachmentToBufferBit(dstAttachment),
      WebGL2RenderingContext.NEAREST
    )
  }
}

const noopFragment = `#version 300 es
precision mediump float;

void main(){ }
`
