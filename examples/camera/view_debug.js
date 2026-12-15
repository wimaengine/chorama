import { GUI } from "dat.gui"
import Stats from "stats.js"
import {
  AmbientLight,
  Camera,
  CameraPlugin,
  CameraPrepasses,
  CanvasTarget,
  ViewDebugOutput,
  ViewDebugOutputType,
  DirectionalLight,
  GLTFLoader,
  LightPlugin,
  MeshMaterialPlugin,
  OrbitCameraControls,
  PerspectiveProjection,
  ViewDebugPlugin,
  WebGLRenderDevice,
  WebGLRenderer
} from "chorama"

const canvas = document.createElement("canvas")
const renderTarget = new CanvasTarget(canvas)
const renderDevice = new WebGLRenderDevice(canvas)
await renderDevice.init()

const renderer = new WebGLRenderer({
  renderDevice,
  plugins: [
    new CameraPlugin(),
    new ViewDebugPlugin(),
    new LightPlugin(),
    new MeshMaterialPlugin()
  ]
})

const camera = new Camera(renderTarget)
camera.prepasses = CameraPrepasses.Depth | CameraPrepasses.Normal
camera.near = 0.05
camera.far = 80
const cameraControls = new OrbitCameraControls(camera, canvas)
cameraControls.distance = 1
cameraControls.offset.x = -7
cameraControls.offset.y = 2
cameraControls.azimuth = -Math.PI / 2

const scene = new GLTFLoader().load({
  paths: ["/models/gltf/sponza/Sponza.gltf"]
})
const ambientLight = new AmbientLight()
ambientLight.intensity = 0.35
const directionalLight = new DirectionalLight()
directionalLight.illuminance = 8
directionalLight.transform.orientation.copy(
  directionalLight.transform.orientation
    .rotateX(-Math.PI / 3)
    .rotateY(Math.PI / 4)
)

const viewDebugOutputOptions = {
  None: ViewDebugOutputType.None,
  "View Depth": ViewDebugOutputType.ViewDepth,
  "Depth Prepass": ViewDebugOutputType.DepthPrepass,
  "Normal Prepass": ViewDebugOutputType.NormalPrepass
}
const settings = { output: ViewDebugOutputType.None }

document.body.append(canvas)
addEventListener("resize", updateView)
updateView()
requestAnimationFrame(update)

function update() {
  stats.begin()
  cameraControls.update()
  renderer.render([scene, ambientLight, directionalLight, camera], renderDevice)
  stats.end()
  requestAnimationFrame(update)
}

function updateView() {
  if (camera.projection instanceof PerspectiveProjection) {
    camera.projection.aspect = innerWidth / innerHeight
  }
}

const controls = new GUI()
controls
  .add(settings, "output", viewDebugOutputOptions)
  .name("View Debug Output")
  .onChange(applyViewDebugOutput)

/** @param {string} output */
function applyViewDebugOutput(output) {
  const viewDebugOutput = renderer.getResource(ViewDebugOutput)
  if (!viewDebugOutput) {
    throw new Error("ViewDebugOutput resource missing. Make sure ViewDebugPlugin is enabled.")
  }
  viewDebugOutput.type = Number(output)
}

const stats = new Stats()
stats.showPanel(1)
document.body.append(stats.dom)
stats.dom.removeAttribute("style")
stats.dom.classList.add("performance-monitor")
