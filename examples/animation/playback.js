import { GUI } from "dat.gui"
import {
  AmbientLight,
  AnimationClip,
  AnimationMode,
  AnimationPlayer,
  AnimationPlugin,
  Camera,
  CameraPlugin,
  CanvasTarget,
  Color,
  DirectionalLight,
  LambertMaterial,
  LightPlugin,
  MeshMaterial3D,
  MeshMaterialPlugin,
  Object3D,
  PlaybackRepeat,
  PositionAnimationTrack,
  PerspectiveProjection,
  WebGLRenderDevice,
  WebGLRenderer,
  UVSphereMeshBuilder
} from "chorama"

const canvas = document.createElement("canvas")
const renderTarget = new CanvasTarget(canvas)
const renderDevice = new WebGLRenderDevice(canvas)
await renderDevice.init()
const renderer = new WebGLRenderer({
  renderDevice,
  plugins: [
    new CameraPlugin(),
    new AnimationPlugin(),
    new LightPlugin(),
    new MeshMaterialPlugin()
  ]
})

const camera = new Camera(renderTarget)
camera.transform.position.set(0, 0.4, 6)

const ambientLight = new AmbientLight()
ambientLight.intensity = 0.7

const directionalLight = new DirectionalLight()
directionalLight.illuminance = 2
directionalLight.transform.orientation.copy(
  directionalLight.transform.orientation
    .rotateX(-Math.PI / 4)
    .rotateY(Math.PI / 6)
)

const sphereMesh = new UVSphereMeshBuilder().build3d()
const ball = new MeshMaterial3D(sphereMesh, new LambertMaterial({
  color: new Color(0.1, 0.55, 1)
}))
ball.name = "AnimatedBall"
ball.transform.scale.set(0.35, 0.35, 0.35)

const keyframeMaterial = new LambertMaterial({
  color: new Color(0.75, 0.78, 0.82)
})
/** @type {[number, number, number][]} */
const keyframes = [
  [-2, 0, 0],
  [-1, 1.1, 0],
  [0, -0.2, 0],
  [1, 1.1, 0],
  [2, 0, 0]
]
const keyframeMarkers = keyframes.map(([x, y, z]) => {
  const marker = new MeshMaterial3D(sphereMesh, keyframeMaterial)
  marker.transform.position.set(x, y, z)
  marker.transform.scale.set(0.13, 0.13, 0.13)
  return marker
})

const linearKeyframes = keyframes.flat()
const cubicKeyframes = [
  // Frame 0: in tangent, value, out tangent
  0, 0, 0, -2, 0, 0, 2, 2.2, 0,
  // Frame 1
  2, 0, 0, -1, 1.1, 0, 2, 0, 0,
  // Frame 2
  2, -2.6, 0, 0, -0.2, 0, 2, 2.6, 0,
  // Frame 3
  2, 0, 0, 1, 1.1, 0, 2, 0, 0,
  // Frame 4
  2, -2.2, 0, 2, 0, 0, 0, 0, 0
]

const track = new PositionAnimationTrack()
track.times = [0, 0.5, 1, 1.5, 2]
track.keyframes = linearKeyframes

const clip = new AnimationClip()
  .add(ball.name, track)

const animationPlayer = new AnimationPlayer()
animationPlayer.set(clip, {
  repeatMode: PlaybackRepeat.Forever
})

const scene = new Object3D()
scene.add(ball, ...keyframeMarkers, animationPlayer)

if (camera.projection instanceof PerspectiveProjection) {
  camera.projection.fov = Math.PI / 180 * 45
  camera.projection.aspect = innerWidth / innerHeight
}

document.body.append(canvas)
updateView()
addEventListener("resize", updateView)
requestAnimationFrame(update)

function update() {
  renderer.render([scene, ambientLight, directionalLight, camera], renderDevice)
  requestAnimationFrame(update)
}

function updateView() {
  if (camera.projection instanceof PerspectiveProjection) {
    camera.projection.aspect = innerWidth / innerHeight
  }
}

const settings = {
  mode: "Linear",
  repeat: "Repeat",
  speed: 1
}

const controls = new GUI()

controls
  .add(settings, "mode", ["Linear", "Step", "Cubic"])
  .name("Interpolation mode")
  .onChange((mode) => {
    const playback = animationPlayer.get(clip)

    switch (mode) {
      case "Step":
        track.mode = AnimationMode.Step
        track.keyframes = linearKeyframes
        break
      case "Cubic":
        track.mode = AnimationMode.Cubic
        track.keyframes = cubicKeyframes
        break
      case "Linear":
      default:
        track.mode = AnimationMode.Linear
        track.keyframes = linearKeyframes
        break
    }
    playback?.start()
  })

controls
  .add(settings, "repeat", ["Repeat", "Once", "Mirror"])
  .name("Playback")
  .onChange((repeat) => {
    const playback = animationPlayer.get(clip)
    if (!playback) return
    switch (repeat) {
      case "Once":
        playback.repeatMode = PlaybackRepeat.None
        break
      case "Mirror":
        playback.repeatMode = PlaybackRepeat.Mirror
        break
      case "Repeat":
      default:
        playback.repeatMode = PlaybackRepeat.Forever
        break
    }
    playback.start()
  })

controls
  .add(settings, "speed", 0.1, 3, 0.1)
  .name("Playback speed")
  .onChange((speed) => {
    const playback = animationPlayer.get(clip)
    if (!playback) return
    playback.speed = speed
  })
