import Stats from "stats.js";
import {
  WebGLRenderer,
  PerspectiveProjection,
  GLTFLoader,
  Camera,
  Quaternion,
  MeshMaterial3D,
  WebGLRenderDevice,
  Bone3D,
  Object3D,
  MeshMaterialPlugin,
  BasicMaterial,
  CanvasTarget,
  CameraPlugin
} from 'chorama';

/**@type {Object3D[]} */
const objects = []
const canvas = document.createElement('canvas')
const renderTarget = new CanvasTarget(canvas)
const renderDevice = new WebGLRenderDevice(canvas)
await renderDevice.init()
const renderer = new WebGLRenderer({
  renderDevice,
  plugins:[
    new CameraPlugin(),
    new MeshMaterialPlugin()
  ]
})
const camera = new Camera(renderTarget)

const loader = new GLTFLoader()
const material = new BasicMaterial()
loader.asyncLoad({
  paths: ["/models/gltf/pirate_girl/index.gltf"]
}).then((model) => {
  const entityMap = new Map()
  const clone = model.clone(entityMap)

  // NOTE: Maybe make this internal to the loader?
  clone.traverseDFS((object) => {
    if (object instanceof MeshMaterial3D) {
      object.material = material
      if(object.skin){
        object.skin.bones = object.skin.bones.map((bone) => entityMap.get(bone))
      }
    }
    return true
  })
  objects.push(clone)
})

camera.transform.position.z = 5
camera.transform.position.y = 2
if (camera.projection instanceof PerspectiveProjection) {
  camera.projection.fov = Math.PI / 180 * 120
  camera.projection.aspect = innerWidth / innerHeight
}
const rotation = Quaternion.fromEuler(0, Math.PI / 1000, 0)

document.body.append(canvas)
updateView()
addEventListener("resize", updateView)
requestAnimationFrame(update)

function update() {
  stats.begin()
  if (objects[0]) {
    objects[0].traverseDFS((mesh)=>{
      if(mesh instanceof MeshMaterial3D){
        mesh.transform.orientation.copy(mesh.transform.orientation.multiply(rotation))
      }
      return true
    })

    objects[0].traverseDFS((bone)=>{
      if(bone instanceof Bone3D){
        if(
          bone.name === 'metarig.001_thigh.L' ||
          bone.name === 'metarig.001_shin.L'
        ){
          bone.transform.orientation.copy(bone.transform.orientation.multiply(Quaternion.fromEuler(Math.PI / 120,0, 0)))
        }

        if(
          bone.name === 'metarig.001_thigh.R' ||
          bone.name === 'metarig.001_shin.R'
        ){
          bone.transform.orientation.copy(bone.transform.orientation.multiply(Quaternion.fromEuler(-Math.PI / 120,0, 0)))
        }
      }
      return true
    })
  }

  if (objects.length > 0) {
    renderer.render([...objects, camera], renderDevice)
  }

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
