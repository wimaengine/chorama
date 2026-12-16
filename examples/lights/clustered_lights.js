import { GUI } from "dat.gui"
import Stats from "stats.js"
import {
  Affine3,
  AmbientLight,
  BasicMaterial,
  Camera,
  CameraLightingMode,
  CameraPlugin,
  CanvasTarget,
  Color,
  DirectionalLight,
  GLTFLoader,
  LightPlugin,
  MeshMaterial3D,
  MeshMaterialPlugin,
  Object3D,
  FreeCameraController,
  PerspectiveProjection,
  PointLight,
  UVSphereMeshBuilder,
  Vector3,
  ViewDebugOutput,
  ViewDebugOutputType,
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
    new LightPlugin(),
    new MeshMaterialPlugin(),
    new ViewDebugPlugin()
  ]
})

const camera = new Camera(renderTarget)
camera.lightingMode = CameraLightingMode.ForwardPlus
camera.near = 0.05
camera.far = 80
camera.transform.position.set(-8, 2, 0)
const [, initialOrientation] = Affine3.lookAt(
  camera.transform.position,
  new Vector3(-7, 2, 0),
  Vector3.Y
).decompose()
camera.transform.orientation.copy(initialOrientation)
const cameraControls = new FreeCameraController(camera, canvas)

const scene = new GLTFLoader().load({
  paths: ["/models/gltf/sponza/Sponza.gltf"]
})

const ambientLight = new AmbientLight()
ambientLight.intensity = 0.3

const sun = new DirectionalLight()
sun.illuminance = 2
sun.transform.orientation.copy(
  sun.transform.orientation
    .rotateX(-Math.PI / 3)
    .rotateY(Math.PI / 4)
)

const lightGroup = new Object3D()
const { groundFloorLights, bobbingLights, upperLevelLights } = createLights()

const settings = { lightingMode: "Forward+", showClusters: false }
const controls = new GUI()
controls
  .add(settings, "lightingMode", ["Forward", "Forward+"])
  .name("Lighting Mode")
  .onChange((mode) => {
    camera.lightingMode = mode === "Forward+"
      ? CameraLightingMode.ForwardPlus
      : CameraLightingMode.Forward
    if (camera.lightingMode === CameraLightingMode.Forward) {
      settings.showClusters = false
      clusterDebugControl.updateDisplay()
    }
    updateClusterDebug()
  })
const clusterDebugControl = controls
  .add(settings, "showClusters")
  .name("Show Cluster Debug")
  .onChange(updateClusterDebug)

document.body.append(canvas)
addEventListener("resize", updateView)
updateView()
let previousFrameTime = 0
requestAnimationFrame(update)

/**
 * Map lights into clear Sponza aisles and assign bounded animated paths.
 * Positions are in Sponza model space.
 * @returns {{ groundFloorLights: { light: PointLight, z: number, height: number, phase: number, speed: number, travel: number }[], bobbingLights: { light: PointLight, x: number, z: number, height: number, phase: number, speed: number, amplitude: number }[], upperLevelLights: { light: PointLight, z: number, height: number, phase: number, speed: number, amplitude: number, travel: number }[] }}
 */
function createLights() {
  const sphereBuilder = new UVSphereMeshBuilder()
  sphereBuilder.radius = 0.14
  const markerMesh = sphereBuilder.build3d()
  const colors = [
    new Color(1, 0.18, 0.08),
    new Color(0.1, 0.55, 1),
    new Color(0.2, 1, 0.35),
    new Color(1, 0.65, 0.08),
    new Color(0.85, 0.2, 1),
    new Color(0.05, 1, 0.85)
  ]
  const aisleX = [-8, -6, -4, -2, 0, 2, 4, 6, 8]
  const groundFloor = []
  let lightIndex = 0

  // Keep the lower-floor lights in two clear aisle rows, away from the walls
  // and column lines.
  for (const z of [-2.2, 2.2]) {
    for (const x of aisleX) {
      const index = lightIndex++
      const color = /** @type {Color} */ (colors[index % colors.length])
      const light = addPointLight(markerMesh, color, x, 1.7, z, 24, 5)
      groundFloor.push({
        light,
        z,
        height: 1.7,
        phase: index * 1.37,
        speed: 0.42 + (index % 4) * 0.035,
        travel: 7.2
      })
    }
  }

  const bobbing = []
  for (const [index, x] of [-1, 1].entries()) {
    const color = /** @type {Color} */ (colors[(lightIndex + index) % colors.length])
    const light = addPointLight(markerMesh, color, x, 2.3, 0, 32, 5)
    bobbing.push({
      light,
      x,
      z: 0,
      height: 2.3,
      phase: index * Math.PI,
      speed: 1.1,
      amplitude: 0.45
    })
  }

  const upperLevel = []
  const galleryPhases = [0, Math.PI / 2, Math.PI, Math.PI * 1.5]
  for (const z of [-3.4, 3.4]) {
    for (const [index, phase] of galleryPhases.entries()) {
      const color = /** @type {Color} */ (colors[(lightIndex + index) % colors.length])
      const light = addPointLight(markerMesh, color, 0, 4.6, z, 28, 5)
      upperLevel.push({
        light,
        z,
        height: 4.6,
        phase: phase + (z < 0 ? 0 : Math.PI),
        speed: 0.32,
        amplitude: 0.18,
        travel: 7
      })
    }
  }

  return { groundFloorLights: groundFloor, bobbingLights: bobbing, upperLevelLights: upperLevel }
}

/**
 * @param {import("chorama").Mesh} markerMesh
 * @param {Color} color
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @param {number} intensity
 * @param {number} range
 * @returns {PointLight}
 */
function addPointLight(markerMesh, color, x, y, z, intensity, range) {
  const light = new PointLight()
  light.color.copy(color)
  light.intensity = intensity
  light.range = range
  light.transform.position.set(x, y, z)
  addMarker(light, markerMesh, color)
  lightGroup.add(light)
  return light
}

/**
 * @param {PointLight} light
 * @param {import("chorama").Mesh} markerMesh
 * @param {Color} color
 */
function addMarker(light, markerMesh, color) {
  light.add(new MeshMaterial3D(markerMesh, new BasicMaterial({ color: color.clone() })))
}

/** @param {number} time */
function update(time) {
  stats.begin()
  const deltaTime = previousFrameTime === 0 ? 0 : Math.min((time - previousFrameTime) * 0.001, 0.1)
  previousFrameTime = time
  cameraControls.update(deltaTime)
  updateLights(time * 0.001)
  renderer.render([scene, lightGroup, ambientLight, sun, camera], renderDevice)
  stats.end()
  requestAnimationFrame(update)
}

/** @param {number} time */
function updateLights(time) {
  for (const item of groundFloorLights) {
    const angle = time * item.speed + item.phase
    const x = Math.sin(angle + Math.sin(angle * 0.5) * 0.2) * item.travel
    const y = item.height + Math.sin(angle * 1.3) * 0.38 + Math.cos(angle * 0.6) * 0.08
    const z = item.z + Math.sin(angle * 0.7 + item.phase) * 0.12
    item.light.transform.position.set(x, y, z)
  }

  for (const item of bobbingLights) {
    const angle = time * item.speed + item.phase
    const x = item.x + Math.cos(angle) * 1.4 + Math.sin(angle * 2) * 0.25
    const y = item.height + Math.sin(angle * 1.7) * item.amplitude
    const z = item.z + Math.sin(angle) * 0.7 + Math.cos(angle * 2) * 0.15
    item.light.transform.position.set(x, y, z)
  }

  for (const item of upperLevelLights) {
    const angle = time * item.speed + item.phase
    const x = Math.sin(angle) * item.travel
    const y = item.height + Math.sin(angle * 1.4 + item.phase) * item.amplitude
    const z = item.z + Math.sin(angle * 0.7 + item.phase) * 0.22
    item.light.transform.position.set(x, y, z)
  }
}

function updateView() {
  if (camera.projection instanceof PerspectiveProjection) {
    camera.projection.aspect = innerWidth / innerHeight
  }
}

function updateClusterDebug() {
  const viewDebugOutput = renderer.getResource(ViewDebugOutput)
  if (!viewDebugOutput) {
    throw new Error("ViewDebugOutput resource missing. Make sure ViewDebugPlugin is enabled.")
  }
  viewDebugOutput.type = settings.showClusters
    ? ViewDebugOutputType.Clusters
    : ViewDebugOutputType.None
}

const stats = new Stats()
stats.showPanel(1)
document.body.append(stats.dom)
stats.dom.classList.add("performance-monitor")
