import { GUI } from "dat.gui"
import * as Chorama from "chorama"
import {
  AmbientLight,
  CameraPlugin,
  CanvasTarget,
  CuboidMeshBuilder,
  DirectionalLight,
  LightPlugin,
  MeshMaterial3D,
  MeshMaterialPlugin,
  OrbitCameraControls,
  PerspectiveProjection,
  StandardMaterial,
  TextureLoader
} from "chorama"

const canvas = document.createElement("canvas")
const renderTarget = new CanvasTarget(canvas)
const renderDevice = new Chorama.WebGLRenderDevice(canvas)
await renderDevice.init()

const renderer = new Chorama.WebGLRenderer({
  renderDevice,
  plugins: [
    new CameraPlugin(),
    new LightPlugin(),
    new MeshMaterialPlugin()
  ]
})

const camera = new Chorama.Camera(renderTarget)
const cameraControls = new OrbitCameraControls(camera, canvas)
cameraControls.distance = 3.8
cameraControls.elevation = 0.2

const ambientLight = new AmbientLight()
ambientLight.intensity = 0.2

const directionalLight = new DirectionalLight()
directionalLight.illuminance = 6
directionalLight.transform.orientation.copy(
  directionalLight.transform.orientation
    .rotateX(-Math.PI / 4)
    .rotateY(Math.PI / 6)
)

const textureLoader = new TextureLoader()
const woodAlbedo = textureLoader.load({ paths: ["/images/normal_mapping/wood_albedo.png"] })

const textureSets = {
  Spiral: {
    albedo: woodAlbedo,
    normal: textureLoader.load({ paths: ["/images/normal_mapping/spiral_normal.png"] }),
    height: textureLoader.load({ paths: ["/images/normal_mapping/spiral_height.png"] })
  },
  Toybox: {
    albedo: woodAlbedo,
    normal: textureLoader.load({ paths: ["/images/normal_mapping/toybox_normal.png"] }),
    height: textureLoader.load({ paths: ["/images/normal_mapping/toybox_height.png"] })
  },
  "Brick Wall": {
    albedo: textureLoader.load({ paths: ["/images/normal_mapping/brickwall_albedo.jpg"] }),
    normal: textureLoader.load({ paths: ["/images/normal_mapping/brickwall_normal.jpg"] }),
    height: textureLoader.load({ paths: ["/images/normal_mapping/brickwall_height.jpg"] })
  }
}

const material = new StandardMaterial({
  mainTexture: textureSets.Spiral.albedo,
  normalTexture: textureSets.Spiral.normal,
  heightScale: 0.05,
  metallic: 0,
  roughness: 0.8
})
const boxMesh = new CuboidMeshBuilder().build3d()
addTangents(boxMesh)
const box = new MeshMaterial3D(boxMesh, material)

if (camera.projection instanceof PerspectiveProjection) {
  camera.projection.fov = Math.PI / 180 * 50
  camera.projection.aspect = innerWidth / innerHeight
}

document.body.append(canvas)
addEventListener("resize", () => {
  if (camera.projection instanceof PerspectiveProjection) {
    camera.projection.aspect = innerWidth / innerHeight
  }
})
requestAnimationFrame(update)

function update() {
  box.transform.orientation.copy(box.transform.orientation.rotateX(0.004).rotateY(0.006))
  cameraControls.update()
  renderer.render([box, ambientLight, directionalLight, camera], renderDevice)
  requestAnimationFrame(update)
}

/** @param {import("chorama").Mesh} mesh */
function addTangents(mesh) {
  const positionData = mesh.attributes.get("position3d")
  const normalData = mesh.attributes.get("normal")
  const uvData = mesh.attributes.get("uv")
  const indices = mesh.indices
  if (!positionData || !normalData || !uvData || !indices) {
    throw new Error("A tangent-space mesh needs positions, normals, UVs, and indices")
  }

  const positions = new Float32Array(positionData.buffer, positionData.byteOffset, positionData.byteLength / 4)
  const normals = new Float32Array(normalData.buffer, normalData.byteOffset, normalData.byteLength / 4)
  const uvs = new Float32Array(uvData.buffer, uvData.byteOffset, uvData.byteLength / 4)
  const vertexCount = positions.length / 3
  const tangents = new Float32Array(vertexCount * 3)
  const bitangents = new Float32Array(vertexCount * 3)

  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i] ?? 0
    const b = indices[i + 1] ?? 0
    const c = indices[i + 2] ?? 0
    const a3 = a * 3
    const b3 = b * 3
    const c3 = c * 3
    const a2 = a * 2
    const b2 = b * 2
    const c2 = c * 2

    const edge1x = (positions[b3] ?? 0) - (positions[a3] ?? 0)
    const edge1y = (positions[b3 + 1] ?? 0) - (positions[a3 + 1] ?? 0)
    const edge1z = (positions[b3 + 2] ?? 0) - (positions[a3 + 2] ?? 0)
    const edge2x = (positions[c3] ?? 0) - (positions[a3] ?? 0)
    const edge2y = (positions[c3 + 1] ?? 0) - (positions[a3 + 1] ?? 0)
    const edge2z = (positions[c3 + 2] ?? 0) - (positions[a3 + 2] ?? 0)
    const deltaU1 = (uvs[b2] ?? 0) - (uvs[a2] ?? 0)
    const deltaV1 = (uvs[b2 + 1] ?? 0) - (uvs[a2 + 1] ?? 0)
    const deltaU2 = (uvs[c2] ?? 0) - (uvs[a2] ?? 0)
    const deltaV2 = (uvs[c2 + 1] ?? 0) - (uvs[a2 + 1] ?? 0)
    const determinant = deltaU1 * deltaV2 - deltaU2 * deltaV1
    if (Math.abs(determinant) < 0.000001) continue

    const reciprocal = 1 / determinant
    const tangent = [
      (edge1x * deltaV2 - edge2x * deltaV1) * reciprocal,
      (edge1y * deltaV2 - edge2y * deltaV1) * reciprocal,
      (edge1z * deltaV2 - edge2z * deltaV1) * reciprocal
    ]
    const bitangent = [
      (edge2x * deltaU1 - edge1x * deltaU2) * reciprocal,
      (edge2y * deltaU1 - edge1y * deltaU2) * reciprocal,
      (edge2z * deltaU1 - edge1z * deltaU2) * reciprocal
    ]

    for (const vertex of [a, b, c]) {
      const offset = vertex * 3
      for (let axis = 0; axis < 3; axis++) {
        tangents[offset + axis] = (tangents[offset + axis] ?? 0) + (tangent[axis] ?? 0)
        bitangents[offset + axis] = (bitangents[offset + axis] ?? 0) + (bitangent[axis] ?? 0)
      }
    }
  }

  const tangentData = new Float32Array(vertexCount * 4)
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const offset = vertex * 3
    const normalX = normals[offset] ?? 0
    const normalY = normals[offset + 1] ?? 0
    const normalZ = normals[offset + 2] ?? 1
    let tangentX = tangents[offset] ?? 1
    let tangentY = tangents[offset + 1] ?? 0
    let tangentZ = tangents[offset + 2] ?? 0
    const projection = normalX * tangentX + normalY * tangentY + normalZ * tangentZ
    tangentX -= normalX * projection
    tangentY -= normalY * projection
    tangentZ -= normalZ * projection
    const length = Math.hypot(tangentX, tangentY, tangentZ) || 1
    tangentX /= length
    tangentY /= length
    tangentZ /= length

    const crossX = normalY * tangentZ - normalZ * tangentY
    const crossY = normalZ * tangentX - normalX * tangentZ
    const crossZ = normalX * tangentY - normalY * tangentX
    const handedness = crossX * (bitangents[offset] ?? 0) +
      crossY * (bitangents[offset + 1] ?? 0) +
      crossZ * (bitangents[offset + 2] ?? 0) < 0 ? -1 : 1

    const tangentOffset = vertex * 4
    tangentData[tangentOffset] = tangentX
    tangentData[tangentOffset + 1] = tangentY
    tangentData[tangentOffset + 2] = tangentZ
    tangentData[tangentOffset + 3] = handedness
  }

  mesh.attributes.set("tangent", new DataView(tangentData.buffer))
}

const gui = new GUI()
/** @type {{ texture: keyof typeof textureSets, mapping: "Normal" | "Parallax" }} */
const settings = { texture: "Spiral", mapping: "Normal" }
gui
  .add(settings, "mapping", ["Normal", "Parallax"])
  .name("Mapping")
  .onChange((mapping) => {
    material.heightTexture = mapping === "Parallax" ? textureSets[settings.texture].height : undefined
  })
gui
  .add(settings, "texture", Object.keys(textureSets))
  .name("Texture Set")
  .onChange(/** @param {keyof typeof textureSets} name */ (name) => {
    material.mainTexture = textureSets[name].albedo
    material.normalTexture = textureSets[name].normal
    material.heightTexture = settings.mapping === "Parallax" ? textureSets[name].height : undefined
  })
gui.add(material, "heightScale", 0, 5, 0.01).name("Height Scale")
