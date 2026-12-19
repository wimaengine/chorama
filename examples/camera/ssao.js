import { GUI } from "dat.gui"
import {
  AmbientLight,
  Camera,
  CameraPlugin,
  CanvasTarget,
  Color,
  CuboidMeshBuilder,
  DirectionalLight,
  GLTFLoader,
  HBAO,
  LightPlugin,
  MeshMaterial3D,
  MeshMaterialPlugin,
  OrbitCameraControls,
  PerspectiveProjection,
  PlaneMeshBuilder,
  SSAO,
  StandardMaterial,
  UVSphereMeshBuilder,
  ViewDebugOutput,
  ViewDebugOutputType,
  ViewDebugPlugin,
  WebGLRenderDevice,
  WebGLRenderer,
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
    new MeshMaterialPlugin(),
  ],
})

const camera = new Camera(renderTarget)
const cameraControls = new OrbitCameraControls(camera, canvas)
/** @type {SSAO | HBAO | undefined} */
let ao = new SSAO({ intensity: 1.5, radius: 0.7, resolutionScale: 1 })
camera.ambientOcclusion = ao
camera.near = 0.1
camera.far = 100
cameraControls.distance = 8
cameraControls.offset.y = 1.2
cameraControls.azimuth = -Math.PI / 4

const floorBuilder = new PlaneMeshBuilder()
floorBuilder.width = 12
floorBuilder.height = 12
const floor = new MeshMaterial3D(
  floorBuilder.build3d(),
  new StandardMaterial({ color: new Color(0.48, 0.52, 0.58, 1), roughness: 0.9 }),
)
floor.transform.orientation.copy(floor.transform.orientation.rotateX(-Math.PI / 2))

const wallBuilder = new CuboidMeshBuilder()
wallBuilder.width = 12
wallBuilder.height = 4
wallBuilder.depth = 0.25
const wallMesh = wallBuilder.build3d()
const wallMaterial = new StandardMaterial({ color: new Color(0.72, 0.76, 0.8, 1), roughness: 0.95 })
const backWall = new MeshMaterial3D(wallMesh, wallMaterial)
backWall.transform.position.set(0, 2, -5.7)
const sideWall = new MeshMaterial3D(wallMesh, wallMaterial)
sideWall.transform.position.set(5.7, 2, 0)
sideWall.transform.orientation.copy(sideWall.transform.orientation.rotateY(Math.PI / 2))
const walls = [backWall, sideWall]

const cubeBuilder = new CuboidMeshBuilder()
cubeBuilder.width = 1
cubeBuilder.height = 1
cubeBuilder.depth = 1
const cubeMesh = cubeBuilder.build3d()
const cubeMaterial = new StandardMaterial({ color: new Color(0.82, 0.34, 0.16, 1), roughness: 0.65 })
/** @type {MeshMaterial3D[]} */
const cubes = []
/** @type {{ object: MeshMaterial3D, baseHeight: number, phase: number, amplitude: number, speed: number }[]} */
const bobbingObjects = []
let bobIndex = 0
for (let x = -2; x <= 2; x += 2) {
  const cube = new MeshMaterial3D(cubeMesh, cubeMaterial)
  cube.transform.position.set(x, 0.72, 0)
  cubes.push(cube)
  bobbingObjects.push({ object: cube, baseHeight: 0.72, phase: bobIndex * 1.4, amplitude: 0.22, speed: 1.2 })
  bobIndex++
}
const tallCube = new MeshMaterial3D(
  cubeMesh,
  new StandardMaterial({ color: new Color(0.18, 0.46, 0.75, 1), roughness: 0.55 }),
)
tallCube.transform.position.set(0, 1.66, -1.5)
tallCube.transform.scale.set(1, 3, 1)
bobbingObjects.push({ object: tallCube, baseHeight: 1.66, phase: 0.8, amplitude: 0.16, speed: 0.8 })
const helmet = new GLTFLoader().load({
  paths: ["/models/gltf/flight_helmet/index.gltf"],
  postprocessor: (model) => model.transform.scale.set(2.5, 2.5, 2.5),
})

const sphereBuilder = new UVSphereMeshBuilder()
sphereBuilder.radius = 0.55
const sphereMesh = sphereBuilder.build3d()
const sphere = new MeshMaterial3D(
  sphereMesh,
  new StandardMaterial({ color: new Color(0.88, 0.72, 0.22, 1), roughness: 0.4 }),
)
sphere.transform.position.set(0, 0.93, 1.7)
bobbingObjects.push({ object: sphere, baseHeight: 0.93, phase: 2.1, amplitude: 0.38, speed: 1.5 })

const ambientLight = new AmbientLight()
ambientLight.intensity = 0.9
const directionalLight = new DirectionalLight()
directionalLight.illuminance = 3
directionalLight.transform.orientation.copy(
  directionalLight.transform.orientation.rotateX(-Math.PI / 3).rotateZ(-Math.PI / 4),
)

document.body.append(canvas)
addEventListener("resize", updateView)
updateView()
requestAnimationFrame(update)

/** @param {number} time */
function update(time) {
  const seconds = time * 0.001
  cameraControls.update()
  for (const item of bobbingObjects) {
    item.object.transform.position.y = item.baseHeight + Math.sin(seconds * item.speed + item.phase) * item.amplitude
  }
  helmet.transform.position.set(
    tallCube.transform.position.x,
    tallCube.transform.position.y + tallCube.transform.scale.y * 0.5,
    tallCube.transform.position.z,
  )
  renderer.render(
    [floor, ...walls, ...cubes, tallCube, helmet, sphere, ambientLight, directionalLight, camera],
    renderDevice,
  )
  requestAnimationFrame(update)
}

function updateView() {
  if (camera.projection instanceof PerspectiveProjection) {
    camera.projection.aspect = innerWidth / innerHeight
  }
}

// gui controls
const settings = {
  aoMethod: "ssao",
  intensity: ao.intensity,
  radius: ao.radius,
  resolutionScale: ao.resolutionScale,
  showSSAODebug: false,
  ambientLight: ambientLight.intensity,
  directionalLight: directionalLight.illuminance,
}
const gui = new GUI()
const aoFolder = gui.addFolder("Ambient Occlusion")
aoFolder
  .add(settings, "aoMethod", { None: "none", SSAO: "ssao", HBAO: "hbao" })
  .name("Method")
  .onChange(() => {
    ao = createAO()
    camera.ambientOcclusion = ao
  })
aoFolder
  .add(settings, "showSSAODebug")
  .name("Show AO Texture")
  .onChange(setDebugOutput)
aoFolder.add(settings, "intensity", 0, 4, 0.05).name("Intensity").onChange(updateAOSettings)
aoFolder.add(settings, "radius", 0.05, 3, 0.05).name("Radius").onChange(updateAOSettings)
aoFolder.add(settings, "resolutionScale", 0.25, 2, 0.05).name("Resolution Scale").onChange(updateAOSettings)
aoFolder.open()

const lightingFolder = gui.addFolder("Lighting")
lightingFolder
  .add(settings, "ambientLight", 0, 2, 0.01)
  .name("Ambient")
  .onChange((value) => {
    ambientLight.intensity = value
  })
lightingFolder
  .add(settings, "directionalLight", 0, 10, 0.1)
  .name("Directional")
  .onChange((value) => {
    directionalLight.illuminance = value
  })
lightingFolder.open()

function createAO() {
  const options = {
    intensity: settings.intensity,
    radius: settings.radius,
    resolutionScale: settings.resolutionScale,
  }
  if (settings.aoMethod === "ssao") return new SSAO(options)
  if (settings.aoMethod === "hbao") return new HBAO(options)
  return undefined
}

function updateAOSettings() {
  if (!camera.ambientOcclusion) return
  camera.ambientOcclusion.intensity = settings.intensity
  camera.ambientOcclusion.radius = settings.radius
  camera.ambientOcclusion.resolutionScale = settings.resolutionScale
}

/** @param {boolean} show */
function setDebugOutput(show) {
  const viewDebugOutput = renderer.getResource(ViewDebugOutput)
  if (!viewDebugOutput) {
    throw new Error("ViewDebugOutput resource missing. Make sure ViewDebugPlugin is enabled.")
  }
  viewDebugOutput.type = show
    ? ViewDebugOutputType.AmbientOcclusion
    : ViewDebugOutputType.None
}
