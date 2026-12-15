import Stats from "stats.js"
import {
  AmbientLight,
  Camera,
  CameraPlugin,
  CanvasTarget,
  Color,
  DirectionalLight,
  GLTFLoader,
  LightPlugin,
  MeshMaterialPlugin,
  MeshMaterial3D,
  OrbitCameraControls,
  PlaneMeshBuilder,
  PerspectiveProjection,
  StandardMaterial,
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
    new LightPlugin(),
    new MeshMaterialPlugin()
  ]
})

const camera = new Camera(renderTarget)
const cameraControls = new OrbitCameraControls(camera, canvas)
const ambientLight = new AmbientLight()
const directionalLight = new DirectionalLight()
const floorBuilder = new PlaneMeshBuilder()
floorBuilder.width = 10
floorBuilder.height = 10
const floor = new MeshMaterial3D(floorBuilder.build3d(), new StandardMaterial({
  color: new Color(0.35, 0.35, 0.35),
  metallic: 1,
  roughness: 1
}))
const loader = new GLTFLoader()
const model = loader.load({
  paths: ["/models/glb/UnlitTest.glb"]
})
model.transform.position.y = 1
floor.transform.orientation.copy(floor.transform.orientation.rotateX(-Math.PI / 2))

cameraControls.distance = 5
cameraControls.offset.y = 0.2
cameraControls.azimuth = -Math.PI / 3
cameraControls.elevation = 0.2

ambientLight.intensity = 0.15
directionalLight.illuminance = 2
directionalLight.transform.orientation.copy(
  directionalLight.transform.orientation
    .rotateX(-Math.PI / 3)
    .rotateY(Math.PI / 6)
)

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
  directionalLight.transform.orientation.copy(directionalLight.transform.orientation.rotateX(0.005))
  renderer.render([floor, model, ambientLight, directionalLight, camera], renderDevice)
  stats.end()
  requestAnimationFrame(update)
}

function updateView() {
  if (camera.projection instanceof PerspectiveProjection) {
    camera.projection.aspect = innerWidth / innerHeight
  }
}

const stats = new Stats()
stats.showPanel(1)
document.body.append(stats.dom)
stats.dom.removeAttribute("style")
stats.dom.classList.add("performance-monitor")
