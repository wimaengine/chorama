import Stats from "stats.js";
import { GUI } from "dat.gui";
import {
  WebGLRenderer,
  PerspectiveProjection,
  GLTFLoader,
  Camera,
  WebGLRenderDevice,
  OrbitCameraControls,
  LightPlugin,
  AmbientLight,
  MeshMaterialPlugin,
  CanvasTarget,
  CameraPlugin,
  KhronosPBRNeutralTonemapping
} from "chorama";

const canvas = document.createElement('canvas')
const renderTarget = new CanvasTarget(canvas)
const renderDevice = new WebGLRenderDevice(canvas)
await renderDevice.init()
const renderer = new WebGLRenderer({
  renderDevice,
  plugins: [
    new CameraPlugin(),
    new LightPlugin(),
    new MeshMaterialPlugin(),
  ]
})
const camera = new Camera(renderTarget)
const cameraControls = new OrbitCameraControls(camera, canvas)

// lighting
const ambientLight = new AmbientLight()

ambientLight.intensity = 0

const loader = new GLTFLoader()
const model = loader.load({
  paths: ["/models/glb/PlaysetLightTest.glb"]
})

cameraControls.distance = 2
cameraControls.offset.y = 0.8
cameraControls.azimuth = -Math.PI / 3
cameraControls.elevation = 0.25
camera.toneMapping = new KhronosPBRNeutralTonemapping({ exposure: 0.01 })

if (camera.projection instanceof PerspectiveProjection) {
  camera.projection.fov = Math.PI / 180 * 75
  camera.projection.aspect = innerWidth / innerHeight
}

document.body.append(canvas)
updateView()
addEventListener("resize", updateView)
requestAnimationFrame(update)

function update() {
  stats.begin()
  cameraControls.update()
  renderer.render([model, ambientLight, camera], renderDevice)
  stats.end()
  requestAnimationFrame(update)
}

function updateView() {
  if (camera.projection instanceof PerspectiveProjection) {
    camera.projection.aspect = innerWidth / innerHeight
  }
}

const gui = new GUI()
gui
  .add(camera.toneMapping, "exposure", 0.0001, 0.1, 0.0001)
  .name("Exposure")

// demo-only performance monitor
const stats = new Stats()
stats.showPanel(1)
document.body.append(stats.dom)
stats.dom.removeAttribute('style')
stats.dom.classList.add('performance-monitor')

console.log(model);
