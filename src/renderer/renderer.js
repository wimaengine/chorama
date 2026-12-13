import { WebGLRenderDevice } from "../core/index.js"
import { Object2D, Object3D, ObjectBase } from "../objects/index.js"
import { cameraShaderLib, colorShaderLib, lightBindingsShaderLib, lightShaderLib, materialBindingsShaderLib, pbrBindingsShaderLib, mathShaderLib, meshBindingsShaderLib, meshShaderLib, shadowBindingsShaderLib, shadowShaderLib, textureShaderLib, tonemapShaderLib, viewBindingsShaderLib } from "../shader/index.js"
import { Sampler, Texture } from "../texture/index.js"
import { TextureFilter, TextureType } from "../constants/index.js"
import { assert } from '../utils/index.js'
import { Caches } from "../caches/index.js"
import { Attribute } from "../mesh/index.js"
import { Plugin } from "./plugin.js"
import { RenderGraph, SortViewsNode, PrepareMeshInstanceBindGroupsNode } from "./graph/index.js"
import { Views } from "./views.js"
import { MeshInstanceBindGroups, ViewBindGroups, ViewUniformBuffer } from "./resources/index.js"

export class WebGLRenderer {

  /**
   * @type {Map<string, unknown>}
   */
  resources = new Map()

  /**
   * @readonly
   * @type {Caches}
   */
  caches

  /**
   * @readonly
   */
  defaults = new Defaults()

  /**
   * @readonly
   * @type {ReadonlyMap<string,Attribute>}
   */
  attributes

  /**
   * @readonly
   * @type {Map<string, boolean | number>}
   */
  defines = new Map()

  /**
   * @readonly
   * @type {Map<string, string>}
   */
  includes = new Map()

  /**
   * @readonly
   * @type {readonly Plugin[]} 
   */
  plugins

  /**
   * @readonly
   * @type {RenderGraph}
   */
  renderGraph

  /**
   * @param {WebGLRendererOptions} options 
   */
  constructor({ plugins = [], renderDevice }) {
    this.plugins = plugins
    this.caches = new Caches()
    this.attributes = new Map()
      .set(Attribute.Position3D.name, Attribute.Position3D)
      .set(Attribute.Position2D.name, Attribute.Position2D)
      .set(Attribute.UV.name, Attribute.UV)
      .set(Attribute.UVB.name, Attribute.UVB)
      .set(Attribute.Normal.name, Attribute.Normal)
      .set(Attribute.Tangent.name, Attribute.Tangent)
      .set(Attribute.Color.name, Attribute.Color)
      .set(Attribute.JointIndex.name, Attribute.JointIndex)
      .set(Attribute.JointWeight.name, Attribute.JointWeight)
    this.setResource(new Views())
    this.setResource(new ViewBindGroups())
    this.setResource(new ViewUniformBuffer())
    this.setResource(new MeshInstanceBindGroups(renderDevice))

    this.renderGraph = new RenderGraph()
    this.renderGraph
      .addNode(SortViewsNode.name, new SortViewsNode())
      .addNode(PrepareMeshInstanceBindGroupsNode.name, new PrepareMeshInstanceBindGroupsNode())
      .addDependency(SortViewsNode.name, PrepareMeshInstanceBindGroupsNode.name)

    this.includes
      .set("chorama::core::camera", cameraShaderLib)
      .set("chorama::core::color", colorShaderLib)
      .set("chorama::core::math", mathShaderLib)
      .set("chorama::core::mesh", meshShaderLib)
      .set("chorama::core::texture", textureShaderLib)
      .set("chorama::core::light", lightShaderLib)
      .set("chorama::bindings::light", lightBindingsShaderLib)
      .set("chorama::bindings::material", materialBindingsShaderLib)
      .set("chorama::bindings::pbr", pbrBindingsShaderLib)
      .set("chorama::bindings::mesh", meshBindingsShaderLib)
      .set("chorama::bindings::shadow", shadowBindingsShaderLib)
      .set("chorama::bindings::view", viewBindingsShaderLib)
      .set("chorama::core::shadow", shadowShaderLib)
      .set("chorama::core::tonemap", tonemapShaderLib)

    for (let i = 0; i < plugins.length; i++) {
      const plugin = /**@type {Plugin} */ (plugins[i]);

      plugin.init(this, renderDevice)
    }
  }

  /**
   * @template {object} T
   * @param {T} item
   */
  setResource(item) {
    this.resources.set(item.constructor.name, item)
  }

  /**
   * @template T
   * @param {import("../loader/loader.js").Constructor<T>} item
   * @returns {T | undefined}
   */
  getResource(item) {
    return /**@type {T} */ (this.resources.get(item.name))
  }

  /**
   * @param {ObjectBase[]} objects
   * @param {WebGLRenderDevice} renderDevice
   */
  render(objects, renderDevice) {
    const views = this.getResource(Views)

    assert(views, "Views resource missing")
    views.clear()

    for (let i = 0; i < objects.length; i++) {
      const object = /**@type {Object3D} */ (objects[i])

      object.traverseDFS((object) => {
        if (object instanceof Object2D || object instanceof Object3D) {
          object.update()
        }
        return true
      })
    }

    this.renderGraph.execute({
      renderer: this,
      objects,
      renderDevice
    })
  }
}

/**
 * @typedef WebGLRendererOptions
 * @property {Plugin[]} [plugins]
 * @property {WebGLRenderDevice} renderDevice
 */

export class Defaults {
  texture2D = Texture.default()
  textureCube = createDefaultCubeTexture()
  textureSampler = Sampler.default()
  textureNearestSampler = new Sampler({
    minificationFilter: TextureFilter.Nearest,
    magnificationFilter: TextureFilter.Nearest
  })
}

function createDefaultCubeTexture() {
  const width = 1
  const height = 1
  const depth = 6
  const pixel = new Uint8Array([0, 0, 0, 255])
  const data = new Uint8Array(width * height * depth * pixel.length)

  for (let face = 0; face < depth; face++) {
    data.set(pixel, face * pixel.length)
  }

  return new Texture({
    width,
    height,
    depth,
    data: [data.buffer],
    type: TextureType.TextureCubeMap,
  })
}
