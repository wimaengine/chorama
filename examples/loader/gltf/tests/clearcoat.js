import Stats from "stats.js"
import {
  AmbientLight,
  Camera,
  CameraPlugin,
  CanvasTarget,
  DirectionalLight,
  GLTFLoader,
  LightPlugin,
  MeshMaterialPlugin,
  OrbitCameraControls,
  PerspectiveProjection,
  SkyBox,
  SkyboxPlugin,
  TextureLoader,
  TextureType,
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
    new SkyboxPlugin(),
    new MeshMaterialPlugin()
  ]
})

const camera = new Camera(renderTarget)
const cameraControls = new OrbitCameraControls(camera, canvas)
const ambientLight = new AmbientLight()
const directionalLight = new DirectionalLight()
const textureLoader = new TextureLoader()
const environmentTexture = textureLoader.load({
  paths: [
    "/images/skybox/miramar/right.png",
    "/images/skybox/miramar/left.png",
    "/images/skybox/miramar/top.png",
    "/images/skybox/miramar/bottom.png",
    "/images/skybox/miramar/back.png",
    "/images/skybox/miramar/front.png"
  ],
  type: TextureType.TextureCubeMap
})
const skyBox = new SkyBox({ day: environmentTexture })
const loader = new GLTFLoader()
const model = loader.load({
  paths: ["/models/glb/ClearCoatTest.glb"]
})

cameraControls.distance = 18
cameraControls.azimuth = -0.15
cameraControls.elevation = 0.12
ambientLight.intensity = 0.15
directionalLight.illuminance = 3
directionalLight.transform.orientation.copy(
  directionalLight.transform.orientation
    .rotateX(-Math.PI / 3)
    .rotateY(Math.PI / 6)
)
skyBox.transform.orientation.copy(skyBox.transform.orientation.rotateY(Math.PI))

if (camera.projection instanceof PerspectiveProjection) {
  camera.projection.fov = Math.PI / 180 * 50
  camera.projection.aspect = innerWidth / innerHeight
}

document.body.append(canvas)
updateView()
addEventListener("resize", updateView)
requestAnimationFrame(update)

function update() {
  stats.begin()
  cameraControls.update()
  renderer.render([model, skyBox, ambientLight, directionalLight, camera], renderDevice)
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
