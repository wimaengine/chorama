/**@import { WebGLSamplerDescriptor, WebGLTextureDescriptor, WebGLWriteTextureDescriptor } from './descriptors.js'*/
/** @import { WebGLPipelineLayout } from "../layouts/pipeline.js" */
import { TextureFilter, TextureType } from "../../constants/index.js"
import { WebGLTextureFormat, convertBufferToTypedArray } from "../../function.js"
import { Vector3 } from "../../math/index.js"
import { assert } from "../../utils/index.js"
import { MeshVertexLayout } from "../layouts/meshvertex.js"

/**
 * Bind groups occupy the low 31 bits and bindings occupy the remaining bits.
 * @param {number} group
 * @param {number} binding
 */
export function bindingKey(group, binding) {
  return group + binding * 0x80000000
}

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

/**
 * @typedef {{ textureUnits: Map<number, number>, samplerBindings: ({ group: number, binding: number } | undefined)[] }} WebGLTextureUnits
 */

/**
 * Allocate texture units and record each unit's associated sampler binding.
 * @param {import("naga-wasm").GlslReflection} reflection
 * @returns {WebGLTextureUnits}
 */
export function createTextureUnits(reflection) {
  const textureUnits = new Map()
  const samplerBindings = []
  let nextUnit = 0

  for (const resources of Object.values(reflection.textures)) {
    const texture = resources.texture
    if (!texture) continue

    const textureKey = bindingKey(texture.group, texture.binding)
    let unit = textureUnits.get(textureKey)
    if (unit === undefined) {
      unit = nextUnit++
      textureUnits.set(textureKey, unit)
    }

    const sampler = resources.sampler
    if (sampler) {
      textureUnits.set(bindingKey(sampler.group, sampler.binding), unit)
      samplerBindings[unit] = sampler
    }
  }

  return { textureUnits, samplerBindings }
}

/**
 * Returns the number of mip levels for the given base texture size.
 * @param {TextureType} type
 * @param {number} width
 * @param {number} height
 * @param {number} [depth=1]
 * @returns {number}
 */
export function getMipmapCount(type, width, height, depth = 1) {
  const maxDimension = type === TextureType.Texture3D
    ? Math.max(width, height, depth)
    : Math.max(width, height)

  return Math.floor(Math.log2(Math.max(1, maxDimension))) + 1
}

/**
 * Returns the dimensions for a specific mip level.
 * @param {TextureType} type
 * @param {number} width
 * @param {number} height
 * @param {number} [depth=1]
 * @param {number} [mipmapLevel=0]
 * @returns {{ width: number, height: number, depth: number }}
 */
export function getMipLevelSize(type, width, height, depth = 1, mipmapLevel = 0) {
  const divisor = 2 ** mipmapLevel

  return {
    width: Math.max(1, Math.floor(width / divisor)),
    height: Math.max(1, Math.floor(height / divisor)),
    depth: type === TextureType.Texture3D
      ? Math.max(1, Math.floor(depth / divisor))
      : depth
  }
}

/**
 * Sets safe filtering for formats that cannot use linear filtering.
 * Integer formats are never filterable, and 32-bit float formats require the
 * optional float32 filtering support, so keep them nearest-filtered by default.
 * @param {WebGL2RenderingContext} context
 * @param {number} target
 * @param {WebGLTextureFormat} format
 */
function configureTextureFiltering(context, target, format) {
  const gl = WebGL2RenderingContext
  const isInteger = format.format === gl.RED_INTEGER ||
    format.format === gl.RG_INTEGER ||
    format.format === gl.RGBA_INTEGER
  const isUnfilterableFloat = format.internalFormat === gl.R32F ||
    format.internalFormat === gl.RG32F ||
    format.internalFormat === gl.RGBA32F

  if (isInteger || isUnfilterableFloat) {
    context.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
    context.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
  }
}

/**
 * @param {WebGL2RenderingContext} context 
 * @param {WebGLTextureDescriptor} descriptor 
 * @param {WebGLTextureFormat} format 
 */
export function allocateTexture2DArray(context, descriptor, format) {
  const mipmapCount = descriptor.mipmapCount || 1
  context.texStorage3D(
    WebGL2RenderingContext.TEXTURE_2D_ARRAY,
    mipmapCount,
    format.internalFormat,
    descriptor.width,
    descriptor.height,
    descriptor.depth || 1
  )
  context.texParameteri(
    WebGL2RenderingContext.TEXTURE_2D_ARRAY,
    WebGL2RenderingContext.TEXTURE_MAX_LEVEL,
    mipmapCount - 1
  )
  configureTextureFiltering(context, WebGL2RenderingContext.TEXTURE_2D_ARRAY, format)
}

/**
 * @param {WebGL2RenderingContext} context
 * @param {WebGLTextureDescriptor} descriptor
 * @param {WebGLTextureFormat} format
 */
export function allocateTexture3D(context, descriptor, format) {
  const mipmapCount = descriptor.mipmapCount || 1
  context.texStorage3D(
    WebGL2RenderingContext.TEXTURE_3D,
    mipmapCount,
    format.internalFormat,
    descriptor.width,
    descriptor.height,
    descriptor.depth || 1
  )
  context.texParameteri(
    WebGL2RenderingContext.TEXTURE_3D,
    WebGL2RenderingContext.TEXTURE_MAX_LEVEL,
    mipmapCount - 1
  )
  configureTextureFiltering(context, WebGL2RenderingContext.TEXTURE_3D, format)
}

/**
 * @param {WebGL2RenderingContext} context 
 * @param {WebGLTextureDescriptor} descriptor 
 * @param {WebGLTextureFormat} format 
 */
export function allocateTexture2D(context, descriptor, format) {
  const mipmapCount = descriptor.mipmapCount || 1

  for (let level = 0; level < mipmapCount; level++) {
    const { width, height } = getMipLevelSize(
      TextureType.Texture2D,
      descriptor.width,
      descriptor.height,
      1,
      level
    )

    context.texImage2D(
      WebGL2RenderingContext.TEXTURE_2D,
      level,
      format.internalFormat,
      width,
      height,
      0,
      format.format,
      format.dataType,
      null
    )
  }
  context.texParameteri(
    WebGL2RenderingContext.TEXTURE_2D,
    WebGL2RenderingContext.TEXTURE_MAX_LEVEL,
    mipmapCount - 1
  )

  configureTextureFiltering(context, WebGL2RenderingContext.TEXTURE_2D, format)
}

/**
 * Configures a WebGL sampler object from the forward-facing sampler settings.
 * @param {WebGL2RenderingContext} context
 * @param {WebGLSampler} sampler
 * @param {WebGLSamplerDescriptor} descriptor
 */
export function configureSampler(context, sampler, descriptor) {
  const lod = descriptor.lod
  const anisotropyExtension = context.getExtension("EXT_texture_filter_anisotropic")

  context.samplerParameteri(sampler, context.TEXTURE_MAG_FILTER, descriptor.magnificationFilter)
  context.samplerParameteri(sampler, context.TEXTURE_WRAP_S, descriptor.wrapS)
  context.samplerParameteri(sampler, context.TEXTURE_WRAP_T, descriptor.wrapT)
  context.samplerParameteri(sampler, context.TEXTURE_WRAP_R, descriptor.wrapR)

  if (lod) {
    context.samplerParameterf(sampler, context.TEXTURE_MIN_LOD, lod.min)
    context.samplerParameterf(sampler, context.TEXTURE_MAX_LOD, lod.max)
  }

  if (descriptor.mipmapFilter !== undefined) {
    if (descriptor.minificationFilter === TextureFilter.Linear) {
      if (descriptor.mipmapFilter === TextureFilter.Linear) {
        context.samplerParameteri(sampler, context.TEXTURE_MIN_FILTER, context.LINEAR_MIPMAP_LINEAR)
      } else if (descriptor.mipmapFilter === TextureFilter.Nearest) {
        context.samplerParameteri(sampler, context.TEXTURE_MIN_FILTER, context.LINEAR_MIPMAP_NEAREST)
      }
    } else if (descriptor.minificationFilter === TextureFilter.Nearest) {
      if (descriptor.mipmapFilter === TextureFilter.Linear) {
        context.samplerParameteri(sampler, context.TEXTURE_MIN_FILTER, context.NEAREST_MIPMAP_LINEAR)
      } else if (descriptor.mipmapFilter === TextureFilter.Nearest) {
        context.samplerParameteri(sampler, context.TEXTURE_MIN_FILTER, context.NEAREST_MIPMAP_NEAREST)
      }
    }
  } else {
    if (descriptor.minificationFilter === TextureFilter.Nearest) {
      context.samplerParameteri(sampler, context.TEXTURE_MIN_FILTER, context.NEAREST)
    } else if (descriptor.minificationFilter === TextureFilter.Linear) {
      context.samplerParameteri(sampler, context.TEXTURE_MIN_FILTER, context.LINEAR)
    }
  }

  if (anisotropyExtension) {
    context.samplerParameterf(
      sampler,
      anisotropyExtension.TEXTURE_MAX_ANISOTROPY_EXT,
      descriptor.anisotropy
    )
  }

  if (descriptor.compare !== undefined) {
    context.samplerParameteri(sampler, context.TEXTURE_COMPARE_MODE, context.COMPARE_REF_TO_TEXTURE)
    context.samplerParameteri(sampler, context.TEXTURE_COMPARE_FUNC, descriptor.compare)
  } else {
    context.samplerParameteri(sampler, context.TEXTURE_COMPARE_MODE, context.NONE)
  }
}

/**
 * @param {WebGL2RenderingContext} context 
 * @param {WebGLTextureDescriptor} descriptor 
 * @param {WebGLTextureFormat} format 
 */
export function allocateCubemap(context, descriptor, format) {
  const mipmapCount = descriptor.mipmapCount || 1

  for (let level = 0; level < mipmapCount; level++) {
    const { width, height } = getMipLevelSize(
      TextureType.TextureCubeMap,
      descriptor.width,
      descriptor.height,
      6,
      level
    )

    for (let offset = 0; offset < 6; offset++) {
      context.texImage2D(
        WebGL2RenderingContext.TEXTURE_CUBE_MAP_POSITIVE_X + offset,
        level,
        format.internalFormat,
        width,
        height,
        0,
        format.format,
        format.dataType,
        null
      )
    }
  }
  context.texParameteri(
    WebGL2RenderingContext.TEXTURE_CUBE_MAP,
    WebGL2RenderingContext.TEXTURE_MAX_LEVEL,
    mipmapCount - 1
  )
  configureTextureFiltering(context, WebGL2RenderingContext.TEXTURE_CUBE_MAP, format)
}

/**
 * @param {WebGL2RenderingContext} context
 * @param {WebGLWriteTextureDescriptor} descriptor
 */
export function updateTexture2D(context, descriptor) {
  const {
    texture,
    data: rawData,
    mipmapLevel = 0,
    offset = new Vector3(0, 0, 0),
    size = (() => {
      const levelSize = getMipLevelSize(
        texture.type,
        texture.width,
        texture.height,
        texture.depth,
        mipmapLevel
      )
      return new Vector3(levelSize.width, levelSize.height, levelSize.depth)
    })()
  } = descriptor
  const data = /** @type {ArrayBufferLike} */ (rawData)
  const { format, dataType } = texture.format

  context.texSubImage2D(
    WebGL2RenderingContext.TEXTURE_2D,
    mipmapLevel,
    offset.x,
    offset.y,
    size.x,
    size.y,
    format,
    dataType,
    convertBufferToTypedArray(data, dataType)
  )
}

/**
 * @param {WebGL2RenderingContext} context
 * @param {WebGLWriteTextureDescriptor} descriptor
 */
export function updateTexture2DArray(context, descriptor) {
  const {
    texture,
    data: rawData,
    mipmapLevel = 0,
    offset = new Vector3(0, 0, 0),
    size = (() => {
      const levelSize = getMipLevelSize(
        texture.type,
        texture.width,
        texture.height,
        texture.depth,
        mipmapLevel
      )
      return new Vector3(levelSize.width, levelSize.height, levelSize.depth)
    })()
  } = descriptor
  const data = /** @type {ArrayBufferLike} */ (rawData)
  const { format, dataType } = texture.format

  context.texSubImage3D(
    WebGL2RenderingContext.TEXTURE_2D_ARRAY,
    mipmapLevel,
    offset.x,
    offset.y,
    offset.z,
    size.x,
    size.y,
    size.z,
    format,
    dataType,
    convertBufferToTypedArray(data, dataType)
  )
}

/**
 * @param {WebGL2RenderingContext} context
 * @param {WebGLWriteTextureDescriptor} descriptor
 */
export function updateTexture3D(context, descriptor) {
  const {
    texture,
    data: rawData,
    mipmapLevel = 0,
    offset = new Vector3(0, 0, 0),
    size = (() => {
      const levelSize = getMipLevelSize(
        texture.type,
        texture.width,
        texture.height,
        texture.depth,
        mipmapLevel
      )
      return new Vector3(levelSize.width, levelSize.height, levelSize.depth)
    })()
  } = descriptor
  const data = /** @type {ArrayBufferLike} */ (rawData)
  const { format, dataType } = texture.format

  context.texSubImage3D(
    WebGL2RenderingContext.TEXTURE_3D,
    mipmapLevel,
    offset.x,
    offset.y,
    offset.z,
    size.x,
    size.y,
    size.z,
    format,
    dataType,
    convertBufferToTypedArray(data, dataType)
  )
}

/**
 * @param {WebGL2RenderingContext} gl
 * @param {WebGLWriteTextureDescriptor} descriptor
 */
export function updateCubeMap(gl, descriptor) {
  const {
    texture,
    data: rawData,
    mipmapLevel = 0,
    offset = new Vector3(0, 0, 0),
    size = (() => {
      const levelSize = getMipLevelSize(
        texture.type,
        texture.width,
        texture.height,
        texture.depth,
        mipmapLevel
      )
      return new Vector3(levelSize.width, levelSize.height, levelSize.depth)
    })()
  } = descriptor
  const data = /** @type {ArrayBufferLike} */ (rawData)
  const { format, dataType } = texture.format
  const { pixelSize } = texture
  const sliceSize = pixelSize * size.x * size.y
  const src = convertBufferToTypedArray(data, dataType)
  const sliceElementCount = sliceSize / src.BYTES_PER_ELEMENT

  for (let i = 0; i < 6; i++) {
    gl.texSubImage2D(
      WebGLRenderingContext.TEXTURE_CUBE_MAP_POSITIVE_X + i,
      mipmapLevel,
      offset.x,
      offset.y,
      size.x,
      size.y,
      format,
      dataType,
      src,
      sliceElementCount * i
    )
  }
}

/**
 * @param {WebGL2RenderingContext} gl
 * @param {WebGLShader} vshader
 * @param {WebGLShader} fshader
 * @param {MeshVertexLayout} vertexLayout
 * @param {import("naga-wasm").GlslReflection} reflection
 * @param {WebGLPipelineLayout} layout
 * @param {Map<number, number>} textureUnits
 */
export function createProgramFromShaders(gl, vshader, fshader, vertexLayout, reflection, layout, textureUnits) {
  return createProgram(gl, vshader, fshader, vertexLayout, reflection, layout, textureUnits, false)
}

/**
 * @param {WebGL2RenderingContext} gl
 * @param {WebGLShader} vshader
 * @param {WebGLShader} fshader
 * @param {MeshVertexLayout} vertexLayout
 * @param {import("naga-wasm").GlslReflection} reflection
 * @param {WebGLPipelineLayout} layout
 * @param {Map<number, number>} textureUnits
 * @param {boolean} deleteShaders
 */
function createProgram(gl, vshader, fshader, vertexLayout, reflection, layout, textureUnits, deleteShaders) {
  let program = gl.createProgram()
  gl.attachShader(program, vshader)
  gl.attachShader(program, fshader)

  for (const layout of vertexLayout.layouts) {
    for (const attribute of layout.attributes) {
      gl.bindAttribLocation(program, attribute.id, attribute.name)
    }
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.log(`Program could not be linked: 
    ========================================
    ${gl.getProgramInfoLog(program)}
    `);
    gl.deleteProgram(program)
    return null
  }
  gl.useProgram(program)
  for (const [name, resources] of Object.entries(reflection.textures)) {
    const binding = resources.texture ?? resources.sampler
    if (!binding) continue
    const textureUnit = textureUnits.get(bindingKey(binding.group, binding.binding))
    if (textureUnit === undefined) continue
    const location = gl.getUniformLocation(program, name)
    if (location !== null) {
      gl.uniform1i(location, textureUnit)
    }
  }

  const invalidIndex = gl.INVALID_INDEX ?? 0xFFFFFFFF
  for (const [name, binding] of Object.entries(reflection.uniforms)) {
    if (!binding) continue
    const bindingPoint = layout.getBindGroupBufferPoint(binding.group, binding.binding)
    if (bindingPoint === undefined) continue
    const blockIndex = gl.getUniformBlockIndex(program, name)
    if (blockIndex !== invalidIndex) {
      gl.uniformBlockBinding(program, blockIndex, bindingPoint)
    }
  }

  gl.validateProgram(program)
  const info = gl.getProgramInfoLog(program)?.trim()
  if (info) {
    console.log(`Program could not be validated: 
    ========================================
    ${info}
    `);
  }

  gl.detachShader(program, vshader)
  gl.detachShader(program, fshader)
  if (deleteShaders) {
    gl.deleteShader(vshader)
    gl.deleteShader(fshader)
  }
  return program
}

/**
 * Compiles a shader from source.
 * @param {WebGL2RenderingContext} gl
 * @param {string} src
 * @param {number} type
 * @returns {WebGLShader | null}
 */
export function createShaderFromSrc(gl, src, type) {
  let shader = gl.createShader(type)

  assert(shader, "No shader created")

  gl.shaderSource(shader, src)
  gl.compileShader(shader)

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.log(`Shader could not compile: 
    ${formatGlsl(src)}
    ========================================
    ${gl.getShaderInfoLog(shader)}
    `);
    gl.deleteShader(shader)
    return null
  }
  return shader
}

/**
 * @param {string} code
 */
function formatGlsl(code) {
  const normalized = code.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n")

  return lines.map((ln, idx) => {
    const num = (idx + 1).toString()
    return `${num}: ${ln}`;
  })
    .join("\n");
}
