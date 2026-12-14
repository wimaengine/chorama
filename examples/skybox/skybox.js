import Stats from "stats.js";
import {
  PerspectiveProjection,
  Quaternion,
  WebGLRenderer,
  SkyBox,
  TextureLoader,
  TextureType,
  Camera,
  WebGLRenderDevice,
  MeshMaterialPlugin,
  CanvasTarget,
  SkyboxPlugin,
  CameraPlugin
} from 'chorama';

const canvas = document.createElement('canvas')
const renderTarget = new CanvasTarget(canvas)
const renderDevice = new WebGLRenderDevice(canvas)
await renderDevice.init()
const renderer = new WebGLRenderer({
  renderDevice,
  plugins:[
    new CameraPlugin(),
    new MeshMaterialPlugin(),
    new SkyboxPlugin()
  ]
})
const camera = new Camera(renderTarget)
const textureLoader = new TextureLoader()
const day = textureLoader.load({
  paths: [
    "/images/skybox/miramar/right.png",
    "/images/skybox/miramar/left.png",
    "/images/skybox/miramar/top.png",
    "/images/skybox/miramar/bottom.png",
    "/images/skybox/miramar/back.png",
    "/images/skybox/miramar/front.png",
  ],
  type: TextureType.TextureCubeMap,
})
const night = textureLoader.load({
  paths: [
    "/images/skybox/grimdark/right.png",
    "/images/skybox/grimdark/left.png",
    "/images/skybox/grimdark/top.png",
    "/images/skybox/grimdark/bottom.png",
    "/images/skybox/grimdark/back.png",
    "/images/skybox/grimdark/front.png",
  ],
  type: TextureType.TextureCubeMap
})
const skyBox = new SkyBox({
  day,
  night,
})
camera.transform.position.z = 2
if (camera.projection instanceof PerspectiveProjection) {
  camera.projection.fov = Math.PI / 2
  camera.projection.aspect = innerWidth / innerHeight
}

let number = 0, direction = 1
const interval = 0.001
const rotation = Quaternion.fromEuler(0, Math.PI / 1000, 0)

document.body.append(canvas)
updateView()
addEventListener("resize", updateView)
requestAnimationFrame(update)

function update() {
  stats.begin()
  skyBox.lerp = number

  const next = number + interval * direction
  if (number > 1 || number < 0) {
    direction *= -1
    if (direction === -1) {
      number = 1
    } else {
      number = 0
    }
  } else {
    number = next
  }

  camera.transform.orientation.copy(camera.transform.orientation.multiply(rotation))
  renderer.render([skyBox, camera],renderDevice)
  stats.end()
  
  requestAnimationFrame(update)
}

function updateView() {
  if (camera.projection instanceof PerspectiveProjection) {
    camera.projection.aspect = innerWidth / innerHeight
  }
}

// demo-only performance monitor
const stats = new Stats()
stats.showPanel(1)
document.body.append(stats.dom)
stats.dom.removeAttribute('style')
stats.dom.classList.add('performance-monitor')
