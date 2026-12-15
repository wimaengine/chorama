import Stats from "stats.js"
import { GUI } from "dat.gui"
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

/** @typedef {{ texture: import("chorama").Texture, environmentMap?: EnvironmentMap }} EnvironmentOption */
/** @type {Record<string, EnvironmentOption>} */
const environmentPaths = {
  Miramar: {
    texture: textureLoader.load({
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
  },
  Grimdark: {
    texture: textureLoader.load({
      paths: [
        "/images/skybox/grimdark/right.png",
        "/images/skybox/grimdark/left.png",
        "/images/skybox/grimdark/top.png",
        "/images/skybox/grimdark/bottom.png",
        "/images/skybox/grimdark/back.png",
        "/images/skybox/grimdark/front.png"
      ],
      type: TextureType.TextureCubeMap
    })
  },
  "Venice Sunset": {
    texture: textureLoader.load({
      paths: ["/images/skybox/venice_sunset.hdr"],
      type: TextureType.TextureCubeMap
    })
  },
  "Royal Esplanade": {
    texture: textureLoader.load({
      paths: ["/images/skybox/royal_esplanade.exr"],
      type: TextureType.TextureCubeMap
    })
  }
}

const skyBox = new SkyBox()
const model = new GLTFLoader().load({
  paths: ["/models/glb/test/MetalRoughSpheres.glb"]
})
model.transform.scale.set(100, 100, 100)

cameraControls.distance = 1.6
cameraControls.offset.y = 0.3
cameraControls.azimuth = -0.25
cameraControls.elevation = 0.15
ambientLight.intensity = 0.1
directionalLight.illuminance = 2
directionalLight.transform.orientation.copy(
  directionalLight.transform.orientation
    .rotateX(-Math.PI / 3)
    .rotateY(Math.PI / 6)
)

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

// GUI
const environmentSettings = {
  map: "Miramar"
}

new GUI()
  .add(environmentSettings, "map", Object.keys(environmentPaths))
  .name("Environment map")
  .onChange((name) => {
    const environment = environmentPaths[name]
    if (!environment?.environmentMap) return

    skyBox.day = environment.texture
    renderer.setResource(environment.environmentMap)
  })


const environmentInterval = setInterval(() => {
  for (const environment of Object.values(environmentPaths)) {
    if (!environment.environmentMap && environment.texture.width > 1 && environment.texture.height > 1) {
      environment.environmentMap = EnvironmentMap.fromTexture(environment.texture)
    }
  }

  const environment = environmentPaths[environmentSettings.map]
  if (environment?.environmentMap) {
    skyBox.day = environment.texture
    if (renderer.getResource(EnvironmentMap) !== environment.environmentMap) {
      renderer.setResource(environment.environmentMap)
    }
  }

  if (Object.values(environmentPaths).every((environment) => environment.environmentMap)) {
    clearInterval(environmentInterval)
  }
}, 100)

const stats = new Stats()
stats.showPanel(1)
document.body.append(stats.dom)
stats.dom.removeAttribute("style")
stats.dom.classList.add("performance-monitor")
