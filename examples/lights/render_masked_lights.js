import { GUI } from "dat.gui"
import Stats from "stats.js"
import {
  Affine3,
  AmbientLight,
  BasicMaterial,
  Camera,
  CameraPlugin,
  CanvasTarget,
  Color,
  DirectionalLight,
  LightPlugin,
  MeshMaterial3D,
  MeshMaterialPlugin,
  PerspectiveProjection,
  PlaneMeshBuilder,
  PointLight,
  StandardMaterial,
  TextureLoader,
  UVSphereMeshBuilder,
  Vector3,
  WebGLRenderDevice,
  WebGLRenderer,
  addRenderGraphGuiAddon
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

const LEFT_VIEW = 0
const RIGHT_VIEW = 1
const camera1 = new Camera(renderTarget)
const camera2 = new Camera(renderTarget)
camera1.renderMask.clear().on(LEFT_VIEW)
camera2.renderMask.clear().on(RIGHT_VIEW)
camera1.viewport.offset.set(0, 0)
camera1.viewport.size.set(0.5, 1)
camera2.viewport.offset.set(0.5, 0)
camera2.viewport.size.set(0.5, 1)

const textureLoader = new TextureLoader()
const texture = textureLoader.load({ paths: ["/images/uv.jpg"] })

const material = new StandardMaterial({
  mainTexture: texture,
  roughness: 0.4,
  metallic: 0
})
const groundBuilder = new PlaneMeshBuilder()
groundBuilder.width = 10
groundBuilder.height = 10
const ground = new MeshMaterial3D(groundBuilder.build3d(), material)
ground.transform.orientation.copy(ground.transform.orientation.rotateX(-Math.PI / 2))
ground.renderMask.clear().on(LEFT_VIEW).on(RIGHT_VIEW)

const sphereBuilder = new UVSphereMeshBuilder()
sphereBuilder.radius = 0.25
const sphereMesh = sphereBuilder.build3d()
/**
 * @type {MeshMaterial3D<StandardMaterial>[]}
 */
const objects = []

for (let x = -5; x < 5; x++) {
  for (let z = -5; z < 5; z++) {
    const sphere = new MeshMaterial3D(sphereMesh, material)
    sphere.transform.position.set(x, 0.5, z)
    sphere.renderMask.clear().on(LEFT_VIEW).on(RIGHT_VIEW)
    objects.push(sphere)
  }
}

const ambientLight = new AmbientLight()
ambientLight.intensity = 0.15
ambientLight.renderMask.clear().on(LEFT_VIEW).on(RIGHT_VIEW)

// The two masks alternate across this 3-by-3 grid.
/**
 * @type {PointLight[]}
 */
const pointLights = []
const lightMarkerBuilder = new UVSphereMeshBuilder()
lightMarkerBuilder.radius = 0.12
const lightMarkerMesh = lightMarkerBuilder.build3d()

for (let row = 0; row < 3; row++) {
  for (let column = 0; column < 3; column++) {
    const color = new Color(Math.random(), Math.random(), Math.random())
    const viewMask = (row + column) % 2 === 0 ? LEFT_VIEW : RIGHT_VIEW
    const light = new PointLight()
    light.color.copy(color)
    light.intensity = 10
    light.range = 3
    light.transform.position.set(column * 4 - 4, 1.5, row * 4 - 4)
    light.renderMask.clear().on(viewMask)

    const marker = new MeshMaterial3D(lightMarkerMesh, new BasicMaterial({ color }))
    marker.renderMask.clear().on(viewMask)
    light.add(marker)
    pointLights.push(light)
  }
}

const settings = {
  cameraRotationSpeed: Math.PI / 1000,
  pointLightIntensity: 10,
  pointLightRange: 3
}
const controls = new GUI()
const cameraFolder = controls.addFolder("Cameras")
cameraFolder
  .add(settings, "cameraRotationSpeed", 0, 0.01)
  .name("Rotation speed")
const lightFolder = controls.addFolder("Lights")
lightFolder
  .add(ambientLight, "intensity", 0, 1)
  .name("Ambient intensity")
lightFolder
  .add(settings, "pointLightIntensity", 0, 10)
  .name("Point intensity")
  .onChange((value) => pointLights.forEach((light) => light.intensity = value))
lightFolder
  .add(settings, "pointLightRange", 0, 3)
  .name("Point range")
  .onChange((value) => pointLights.forEach((light) => light.range = value))
cameraFolder.open()
lightFolder.open()
addRenderGraphGuiAddon({ gui: controls, renderer })

const stats = new Stats()
stats.showPanel(1)
document.body.append(stats.dom)
stats.dom.style.position = "fixed"
stats.dom.style.top = "0"
stats.dom.style.left = "0"

// Each view gets two directional lights with different directions.
const leftDirectionalLight1 = new DirectionalLight()
leftDirectionalLight1.illuminance = 0.5
leftDirectionalLight1.transform.orientation.copy(
  leftDirectionalLight1.transform.orientation
    .rotateX(-Math.PI / 3)
    .rotateY(-Math.PI / 4)
)
leftDirectionalLight1.renderMask.clear().on(LEFT_VIEW)

const leftDirectionalLight2 = new DirectionalLight()
leftDirectionalLight2.illuminance = 0.35
leftDirectionalLight2.transform.orientation.copy(
  leftDirectionalLight2.transform.orientation
    .rotateX(-Math.PI / 5)
    .rotateY(Math.PI / 3)
)
leftDirectionalLight2.renderMask.clear().on(LEFT_VIEW)

const rightDirectionalLight1 = new DirectionalLight()
rightDirectionalLight1.illuminance = 0.5
rightDirectionalLight1.transform.orientation.copy(
  rightDirectionalLight1.transform.orientation
    .rotateX(-Math.PI / 3)
    .rotateY(Math.PI / 2)
)
rightDirectionalLight1.renderMask.clear().on(RIGHT_VIEW)

const rightDirectionalLight2 = new DirectionalLight()
rightDirectionalLight2.illuminance = 0.35
rightDirectionalLight2.transform.orientation.copy(
  rightDirectionalLight2.transform.orientation
    .rotateX(-Math.PI / 5)
    .rotateY(-Math.PI / 2)
)
rightDirectionalLight2.renderMask.clear().on(RIGHT_VIEW)

document.body.append(canvas)
addEventListener("resize", updateView)
updateView()

let cameraAngle = 0
let lightMotion = 0
const cameraRadius = 8
const cameraHeight = cameraRadius * Math.sin(Math.atan(1 / Math.sqrt(2)))
requestAnimationFrame(update)

function update() {
  stats.begin()
  cameraAngle += settings.cameraRotationSpeed
  lightMotion += 0.04

  for (let i = 0; i < pointLights.length; i++) {
    // @ts-ignore
    pointLights[i].transform.position.y = 1.5 + Math.sin(lightMotion + i * 0.8) * 0.75
  }

  const eye = new Vector3(
    cameraRadius * Math.sin(cameraAngle),
    cameraHeight,
    cameraRadius * Math.cos(cameraAngle)
  )
  const [, orientation] = Affine3.lookAt(eye, Vector3.Zero, Vector3.Y).decompose()
  camera1.transform.position.copy(eye)
  camera1.transform.orientation.copy(orientation)
  camera2.transform.position.copy(eye)
  camera2.transform.orientation.copy(orientation)

  renderer.render([
    ground,
    ...objects,
    ambientLight,
    ...pointLights,
    leftDirectionalLight1,
    leftDirectionalLight2,
    rightDirectionalLight1,
    rightDirectionalLight2,
    camera1,
    camera2
  ], renderDevice)
  stats.end()
  requestAnimationFrame(update)
}

function updateView() {
  if (camera1.projection instanceof PerspectiveProjection) {
    camera1.projection.aspect = innerWidth / (2 * innerHeight)
  }
  if (camera2.projection instanceof PerspectiveProjection) {
    camera2.projection.aspect = innerWidth / (2 * innerHeight)
  }
}
