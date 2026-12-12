/**
 */

import { GUI } from 'dat.gui';
import { addRenderGraphGuiAddon, OpaqueMode } from "chorama"
import Stats from "stats.js";
import {
  MeshMaterial3D,
  WebGLRenderer,
  TextureLoader,
  PerspectiveProjection,
  Camera,
  WebGLRenderDevice,
  PlaneMeshBuilder,
  MeshMaterialPlugin,
  Material,
  CullFace,
  FrontFaceDirection,
  basicPrepassFragment,
  TextureType,
  ShaderSourceType,
  Texture,
  Sampler,
  CanvasTarget,
  CameraPlugin
} from 'chorama';

// Material to view the texture array
class TextureArrayMaterial extends Material {
  /** @type {FrontFaceDirection} */
  frontFace = FrontFaceDirection.CCW
  /** @type {CullFace} */
  cullFace = CullFace.Back
  depthWrite = true

  /**
   * @param {Texture} image
   */
  constructor(image){
    super()
    this.image = image
    this.layer  = 0
  }

  /**
   * @override
   * @returns {[string, ShaderSourceType]}
   */
  static vertex(){
    return [`
    struct Camera {
      view: mat4x4<f32>,
      projection: mat4x4<f32>,
      cam_position: vec3<f32>,
      near: f32,
      far: f32,
    }

    struct MeshInstance {
      transform: mat4x4<f32>,
      skin_index: u32,
      bone_count: u32,
      morph_target_count: u32,
      morph_weights: array<vec4<f32>, 4>,
    }

    struct VertexOutput {
      @builtin(position) position: vec4<f32>,
      @location(0) uv: vec2<f32>,
    }

    @group(0) @binding(0) var<uniform> camera: Camera;
    @group(2) @binding(0) var<uniform> mesh_instance: MeshInstance;

    @vertex
    fn main(
      @location(0) position3d: vec3<f32>,
      @location(1) uv: vec2<f32>
    ) -> VertexOutput {
      var output: VertexOutput;
      let world_position = mesh_instance.transform * vec4<f32>(position3d, 1.0);
      output.position = camera.projection * camera.view * world_position;
      output.uv = uv;
      return output;
    }
    `, ShaderSourceType.WESL]
  }

  /**
   * @override
   * @returns {[string, ShaderSourceType]}
   */
  static prepassFragment() {
    return [basicPrepassFragment, ShaderSourceType.WESL]
  }

  /**
   * @override
   * @returns {[string, ShaderSourceType]}
   */
  static fragment(){
    return [`
    struct MaterialBlock {
      layer: u32,
    }

    @group(1) @binding(0) var<uniform> material: MaterialBlock;
    @group(1) @binding(1) var color_image: texture_2d_array<f32>;
    @group(1) @binding(2) var color_image_sampler: sampler;

    @fragment
    fn main(@location(0) v_uv: vec2<f32>) -> @location(0) vec4<f32> {
      let sample_color = textureSample(
        color_image,
        color_image_sampler,
        v_uv,
        i32(material.layer)
      );
      return vec4<f32>(sample_color.rgb, 1.0);
    }
    `, ShaderSourceType.WESL]
  }

  /**
   * @override
   */
  getData(){
    return new Uint32Array([this.layer]).buffer
  }

  /**
   * @override
   * @returns {[string, number, Texture | undefined, Sampler | undefined][]}
   */
  getTextures(){
    return [
      ['color_image',0,this.image, undefined]
    ]
  }

  /**
   * @override
   */
  alphaBlendMode(){
    return new OpaqueMode()
  }
}

const canvas = document.createElement('canvas')
const renderTarget = new CanvasTarget(canvas)
const renderDevice = new WebGLRenderDevice(canvas)
await renderDevice.init()
const renderer = new WebGLRenderer({
  renderDevice,
  plugins:[
    new CameraPlugin(),
    new MeshMaterialPlugin(),
  ]
})
const camera = new Camera(renderTarget)
const textureLoader = new TextureLoader()
const texture = textureLoader.load({
  paths: [
    "/images/skybox/miramar/right.png",
    "/images/skybox/miramar/left.png",
    "/images/skybox/miramar/top.png",
    "/images/skybox/miramar/bottom.png",
    "/images/skybox/miramar/back.png",
    "/images/skybox/miramar/front.png",
  ],
  type:TextureType.Texture2DArray
})

const mesh = new PlaneMeshBuilder().build3d()
const material = new TextureArrayMaterial(texture)

const object1 = new MeshMaterial3D(mesh, material)

camera.transform.position.z = 2
if (camera.projection instanceof PerspectiveProjection) {
  camera.projection.fov = Math.PI / 180 * 120
}

document.body.append(canvas)
updateView()
addEventListener("resize", updateView)
requestAnimationFrame(update)

function update() {
  stats.begin()
  renderer.render([object1, camera], renderDevice)
  stats.end()

  requestAnimationFrame(update)
}

function updateView() {
  if (camera.projection instanceof PerspectiveProjection) {
    camera.projection.aspect = innerWidth / innerHeight
  }
}
// demo-only GUI controls
const controls = new GUI()
const optFolder = controls.addFolder('Settings')

optFolder.add(material,'layer',0, 5, 1).name('Layer')
optFolder.open()
addRenderGraphGuiAddon({
  gui: controls,
  renderer
})

// demo-only performance monitor
const stats = new Stats()
stats.showPanel(1)
document.body.append(stats.dom)
stats.dom.removeAttribute('style')
stats.dom.classList.add('performance-monitor')
