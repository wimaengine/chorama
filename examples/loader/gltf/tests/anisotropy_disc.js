import Stats from "stats.js"
import {
  AmbientLight,
  Camera,
  CameraPlugin,
  CanvasTarget,
  DirectionalLight,
  EnvironmentMap,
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
  paths: ["/images/skybox/venice_sunset.hdr"],
  type: TextureType.TextureCubeMap
})
const skyBox = new SkyBox({ day: environmentTexture })
const loader = new GLTFLoader()
const model = loader.load({
  paths: ["/models/glb/test/AnisotropyDisc.glb"]
})

cameraControls.distance = 6
cameraControls.offset.x = 0.5
cameraControls.offset.y = 2
cameraControls.azimuth = -0.2
cameraControls.elevation = 0.22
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

const environmentInterval = setInterval(() => {
  if (
    environmentTexture.width <= 1 ||
    environmentTexture.height <= 1 ||
    !environmentTexture.data[0]
  ) return

  renderer.setResource(EnvironmentMap.fromTexture(environmentTexture))
  clearInterval(environmentInterval)
  requestAnimationFrame(update)
}, 100)

const stats = new Stats()
stats.showPanel(1)
document.body.append(stats.dom)
stats.dom.removeAttribute("style")
stats.dom.classList.add("performance-monitor")
