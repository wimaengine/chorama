import { Affine3, Matrix4, Vector3 } from "hisabati"
import { Camera, CascadedShadow, DirectionalLight, SpotLight, PointLight, PCFShadowFilter, PCSSShadowFilter } from "../../../objects"
import { Object3D, OrthographicProjection, PerspectiveProjection } from "../../../objects"
import { Views, View, ViewBindGroups, ViewBindings } from "../../../renderer"
import { ViewUniformBuffer } from "../../../renderer/resources/index.js"
import { Vector2 } from "../../../math/index.js"
import {
  ShadowCasterUniformBuffer,
  ShadowViewBindings,
  ShadowMap
} from "../resources/index.js"
import { assert, ViewRectangle } from "../../../utils/index.js"
import { BoneTextureResource } from "../../meshmaterial/resources/index.js"

export class ShadowViewNode {
  subgraph() {
    return undefined
  }

  /**
   * @param {import("../../../renderer").RenderGraphContext} graphcontext
   */
  execute(graphcontext) {
    const { renderDevice: device, renderer, objects } = graphcontext
    const shadowMap = renderer.getResource(ShadowMap)
    const shadowCasterUniform = renderer.getResource(ShadowCasterUniformBuffer)
    const views = renderer.getResource(Views)
    const viewBindGroups = renderer.getResource(ViewBindGroups)
    const viewUniformBuffer = renderer.getResource(ViewUniformBuffer)
    const cameraView = views?.items().find((view) => view.object instanceof Camera)
    /** @type {ShadowItem[]} */
    const casters = []
    /** @type {View[]} */
    const shadowViews = []

    assert(shadowMap, "Shadow map not set up.")
    assert(shadowCasterUniform, "ShadowCasterUniformBuffer resource missing")
    assert(views, "Views resource missing")
    assert(viewBindGroups, "ViewBindGroups resource missing")
    assert(viewUniformBuffer, "ViewUniformBuffer resource missing")

    shadowMap.reset()
    for (let i = 0; i < objects.length; i++) {
      const object = /** @type {Object3D} */ (objects[i])

      object.traverseDFS((object) => {
        if (!(object instanceof DirectionalLight || object instanceof SpotLight || object instanceof PointLight) || !object.shadow) {
          return true
        }

        const spaceIndex = casters.length
        if (!buildShadowPass(object, shadowMap, shadowViews, cameraView, casters)) {
          console.warn(`Shadow allocation failed for ${object.constructor.name}`)
          return false
        }
        const index = shadowMap.getOrSet(object)
        index.enabled = true
        index.spaceIndex = spaceIndex
        index.spaceCount = casters.length - spaceIndex
        return true
      })
    }

    for (const shadowView of shadowViews) {
      const object = shadowView.object
      assert(object, "Shadow view object missing")
      shadowView.order = -100
      populateShadowViewBindGroup(viewBindGroups.getOrSet(device, object), renderer)
    }
    views.push(...shadowViews)

    // Normalize packed regions once every allocation has contributed to the atlas size.
    const data = new ArrayBuffer(casters.length * ShadowCasterUniformBuffer.BlockSize)
    const viewData = new DataView(data)

    for (const [index, caster] of casters.entries()) {
      normalizePackedRegion(caster, shadowMap)
      caster.write(viewData, index * ShadowCasterUniformBuffer.BlockSize)
    }

    shadowCasterUniform.setData(data)
    for (const shadowView of shadowViews) {
      normalizeRectangle(shadowView.viewport, shadowMap)
      if (shadowView.scissor) normalizeRectangle(shadowView.scissor, shadowMap)
    }
  }
}

/**
 * @param {DirectionalLight | SpotLight | PointLight} light
 * @param {ShadowMap} shadowMap
 * @param {View[]} views
 * @param {View | undefined} cameraView
 * @param {ShadowItem[]} shadowItems
 * @returns {boolean}
 */
function buildShadowPass(light, shadowMap, views, cameraView, shadowItems) {
  if (light instanceof DirectionalLight) return buildDirectionalShadowPass(light, shadowMap, views, cameraView, shadowItems)
  if (light instanceof SpotLight) return buildSpotShadowPass(light, shadowMap, views, shadowItems)
  return buildPointShadowPass(light, shadowMap, views, shadowItems)
}

/**
 * @param {import("../../../renderer/resources/viewbindgroup.js").ViewBindGroup} viewBindGroup
 * @param {import("../../../renderer/renderer.js").WebGLRenderer} renderer
 */
function populateShadowViewBindGroup(viewBindGroup, renderer) {
  const viewUniformBuffer = renderer.getResource(ViewUniformBuffer)
  const shadowCasterUniform = renderer.getResource(ShadowCasterUniformBuffer)
  const boneTexture = renderer.getResource(BoneTextureResource)

  assert(viewUniformBuffer, "ViewUniformBuffer resource missing")
  if (shadowCasterUniform) {
    viewBindGroup.setOrReplace(ShadowViewBindings.shadowCasterBlock, shadowCasterUniform.buffer)
  }
  viewBindGroup.setOrReplace(ViewBindings.camera, viewUniformBuffer.buffer)

  if (!boneTexture) {
    return
  }

  viewBindGroup.setOrReplace(ViewBindings.boneTransforms.texture, boneTexture.texture)
  viewBindGroup.setOrReplace(ViewBindings.boneTransforms.sampler, renderer.defaults.textureNearestSampler)
}

/**
 * @param {DirectionalLight} light
 * @param {ShadowMap} shadowMap
 * @param {View[]} views
 * @param {View | undefined} cameraView
 * @param {ShadowItem[]} shadowItems
 * @returns {boolean}
 */
function buildDirectionalShadowPass(light, shadowMap, views, cameraView, shadowItems) {
  const shadow = light.shadow
  assert(shadow, "Allocated light requires a shadow")
  if (shadow instanceof CascadedShadow) {
    return buildCascadedDirectionalShadowPass(light, shadow, shadowMap, views, cameraView, shadowItems)
  }

  const allocation = shadowMap.allocate(shadow.resolution)
  if (!allocation) return false
  const shadowItem = new ShadowItem()
  const projection = shadow.projection.asProjectionMatrix(shadow.near, shadow.far)
  const view = Affine3.toMatrix4(light.transform.world).invert()
  const viewport = createViewport(allocation)
  writePackedRegion(shadowItem, allocation, shadow)
  packShadowMode(shadowItem, shadow.filterMode)
  Matrix4.multiply(projection, view, shadowItem.matrix)
  views.push(new View({
    viewport,
    scissor: viewport,
    colorLayer: allocation.layer,
    depthLayer: allocation.layer,
    colorMipmapLevel: 0,
    depthMipmapLevel: 0,
    position: light.transform.position,
    projection,
    view,
    near: shadow.near,
    far: shadow.far,
    tag: DirectionalLight.name,
    object: light,
    renderMask: light.renderMask
  }))
  shadowItems.push(shadowItem)
  return true
}

/**
 * @param {DirectionalLight} light
 * @param {CascadedShadow} shadow
 * @param {ShadowMap} shadowMap
 * @param {View[]} views
 * @param {View | undefined} cameraView
 * @param {ShadowItem[]} shadowItems
 * @returns {boolean}
 */
function buildCascadedDirectionalShadowPass(light, shadow, shadowMap, views, cameraView, shadowItems) {
  if (!cameraView || !(cameraView.object instanceof Camera)) return false

  const camera = cameraView.object
  const splits = getCascadeSplits(camera.near, camera.far, shadow.cascadeCount, shadow.cascadeLambda)
  for (let cascade = 0; cascade < splits.length - 1; cascade++) {
    const cascadeNear = /**@type {number}*/ (splits[cascade])
    const cascadeFar =  /**@type {number}*/ (splits[cascade + 1])
    const corners = getCameraFrustumSlice(cameraView, camera, cascadeNear, cascadeFar)
    const fitted = fitDirectionalCascade(light, corners, shadow)
    const allocation = shadowMap.allocate(shadow.resolution)
    if (!allocation) return false

    const viewport = createViewport(allocation)
    const shadowItem = new ShadowItem()
    writePackedRegion(shadowItem, allocation, shadow)
    shadowItem.cascadeFar = cascadeFar
    packShadowMode(shadowItem, shadow.filterMode)
    Matrix4.multiply(fitted.projection, fitted.view, shadowItem.matrix)
    shadowItems.push(shadowItem)

    views.push(new View({
      viewport,
      scissor: viewport,
      colorLayer: allocation.layer,
      depthLayer: allocation.layer,
      colorMipmapLevel: 0,
      depthMipmapLevel: 0,
      position: fitted.position,
      projection: fitted.projection,
      view: fitted.view,
      near: fitted.near,
      far: fitted.far,
      tag: DirectionalLight.name,
      object: light,
      renderMask: light.renderMask
    }))
  }

  return true
}

/**
 * @param {number} near
 * @param {number} far
 * @param {number} count
 * @param {number} lambda
 * @returns {number[]}
 */
function getCascadeSplits(near, far, count, lambda) {
  const splits = [near]

  for (let i = 1; i <= count; i++) {
    const fraction = i / count
    const uniform = near + (far - near) * fraction
    const logarithmic = near * Math.pow(far / near, fraction)
    splits.push(lambda * logarithmic + (1 - lambda) * uniform)
  }

  splits[splits.length - 1] = far
  return splits
}

/**
 * @param {View} cameraView
 * @param {Camera} camera
 * @param {number} sliceNear
 * @param {number} sliceFar
 * @returns {Vector3[]}
 */
function getCameraFrustumSlice(cameraView, camera, sliceNear, sliceFar) {
  const cameraNear = camera.near
  const cameraFar = camera.far
  const inverseViewProjection = Matrix4.multiply(
    cameraView.projectionMatrix,
    cameraView.viewMatrix
  ).invert()
  const nearFraction = (sliceNear - cameraNear) / (cameraFar - cameraNear)
  const farFraction = (sliceFar - cameraNear) / (cameraFar - cameraNear)
  const corners = []

  for (const y of [-1, 1]) {
    for (const x of [-1, 1]) {
      const nearPoint = unprojectPoint(inverseViewProjection, x, y, -1)
      const farPoint = unprojectPoint(inverseViewProjection, x, y, 1)
      corners.push(interpolatePoint(nearPoint, farPoint, nearFraction))
      corners.push(interpolatePoint(nearPoint, farPoint, farFraction))
    }
  }

  return corners
}

/**
 * @param {Matrix4} matrix
 * @param {number} x
 * @param {number} y
 * @param {number} z
 * @returns {Vector3}
 */
function unprojectPoint(matrix, x, y, z) {
  const worldX = matrix.a * x + matrix.e * y + matrix.i * z + matrix.m
  const worldY = matrix.b * x + matrix.f * y + matrix.j * z + matrix.n
  const worldZ = matrix.c * x + matrix.g * y + matrix.k * z + matrix.o
  const worldW = matrix.d * x + matrix.h * y + matrix.l * z + matrix.p
  return new Vector3(worldX / worldW, worldY / worldW, worldZ / worldW)
}

/**
 * @param {Vector3} from
 * @param {Vector3} to
 * @param {number} amount
 * @returns {Vector3}
 */
function interpolatePoint(from, to, amount) {
  return new Vector3(
    from.x + (to.x - from.x) * amount,
    from.y + (to.y - from.y) * amount,
    from.z + (to.z - from.z) * amount
  )
}

/**
 * @param {DirectionalLight} light
 * @param {Vector3[]} corners
 * @param {CascadedShadow} shadow
 */
function fitDirectionalCascade(light, corners, shadow) {
  let centerX = 0
  let centerY = 0
  let centerZ = 0
  for (const corner of corners) {
    centerX += corner.x
    centerY += corner.y
    centerZ += corner.z
  }
  const center = new Vector3(
    centerX / corners.length,
    centerY / corners.length,
    centerZ / corners.length
  )

  let radius = 0
  for (const corner of corners) {
    radius = Math.max(radius, Math.hypot(
      corner.x - center.x,
      corner.y - center.y,
      corner.z - center.z
    ))
  }
  radius = Math.max(0.01, Math.ceil(radius * 16) / 16)

  const direction = light.transform.world.transformWithoutTranslation(new Vector3(0, 0, -1)).normalize()
  const up = Math.abs(direction.y) > 0.95 ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0)
  const position = center.clone().add(direction.clone().multiplyScalar(-radius * 2))
  const view = Affine3.toMatrix4(new Affine3().lookAt(direction, up).translate(position)).invert()

  let minX = Infinity
  let maxX = -Infinity
  let minY = Infinity
  let maxY = -Infinity
  let minZ = Infinity
  let maxZ = -Infinity
  for (const corner of corners) {
    const point = transformPoint(view, corner)
    minX = Math.min(minX, point.x)
    maxX = Math.max(maxX, point.x)
    minY = Math.min(minY, point.y)
    maxY = Math.max(maxY, point.y)
  }
  for (const corner of corners) {
    const point = transformPoint(view, corner)
    minZ = Math.min(minZ, point.z)
    maxZ = Math.max(maxZ, point.z)
  }

  const resolutionX = Math.max(1, shadow.resolution.x)
  const resolutionY = Math.max(1, shadow.resolution.y)
  radius += radius / Math.min(resolutionX, resolutionY)
  const texelX = (2 * radius) / resolutionX
  const texelY = (2 * radius) / resolutionY
  const projectionCenterX = Math.round(((minX + maxX) * 0.5) / texelX) * texelX
  const projectionCenterY = Math.round(((minY + maxY) * 0.5) / texelY) * texelY
  const near = Math.max(0.01, -maxZ - radius)
  const far = Math.max(near + 0.01, -minZ + radius)
  const projection = new OrthographicProjection(
    projectionCenterX - radius,
    projectionCenterX + radius,
    projectionCenterY + radius,
    projectionCenterY - radius
  ).asProjectionMatrix(near, far)

  return { view, projection, near, far, position }
}

/**
 * @param {Matrix4} matrix
 * @param {Vector3} point
 * @returns {Vector3}
 */
function transformPoint(matrix, point) {
  const x = matrix.a * point.x + matrix.e * point.y + matrix.i * point.z + matrix.m
  const y = matrix.b * point.x + matrix.f * point.y + matrix.j * point.z + matrix.n
  const z = matrix.c * point.x + matrix.g * point.y + matrix.k * point.z + matrix.o
  const w = matrix.d * point.x + matrix.h * point.y + matrix.l * point.z + matrix.p
  return new Vector3(x / w, y / w, z / w)
}

/**
 * @param {SpotLight} light
 * @param {ShadowMap} shadowMap
 * @param {View[]} views
 * @param {ShadowItem[]} shadowItems
 * @returns {boolean}
 */
function buildSpotShadowPass(light, shadowMap, views, shadowItems) {
  const shadow = light.shadow
  assert(shadow, "Allocated light requires a shadow")
  const allocation = shadowMap.allocate(shadow.resolution)
  if (!allocation) return false
  const shadowItem = new ShadowItem()
  const viewMatrix = Affine3.toMatrix4(light.transform.world).invert()
  const projectionMatrix = new PerspectiveProjection(light.outerAngle, 1).asProjectionMatrix(
    shadow.near,
    light.range || 1000
  )
  const viewport = createViewport(allocation)
  const view = new View({
    viewport,
    scissor: viewport,
    colorLayer: allocation.layer,
    depthLayer: allocation.layer,
    colorMipmapLevel: 0,
    depthMipmapLevel: 0,
    position: light.transform.position,
    projection: projectionMatrix,
    view: viewMatrix,
    near: shadow.near,
    far: light.range || 1000,
    tag: SpotLight.name,
    object: light,
    renderMask: light.renderMask
  })

  writePackedRegion(shadowItem, allocation, shadow)
  packShadowMode(shadowItem, shadow.filterMode)
  Matrix4.multiply(projectionMatrix, viewMatrix, shadowItem.matrix)

  views.push(view)
  shadowItems.push(shadowItem)
  return true
}

/**
 * @param {PointLight} light
 * @param {ShadowMap} shadowMap
 * @param {View[]} shadowViews
 * @param {ShadowItem[]} shadowItems
 * @returns {boolean}
 */
function buildPointShadowPass(light, shadowMap, shadowViews, shadowItems) {
  const shadow = light.shadow
  assert(shadow, "Allocated light requires a shadow")
  const sides = [
    [Vector3.X, Vector3.NegY],
    [Vector3.NegX, Vector3.NegY],
    [Vector3.Y, Vector3.Z],
    [Vector3.NegY, Vector3.NegZ],
    [Vector3.Z, Vector3.NegY],
    [Vector3.NegZ, Vector3.NegY]
  ]
  const projectionMatrix = new PerspectiveProjection(Math.PI / 2, 1).asProjectionMatrix(
    shadow.near,
    light.range || 1000
  )
  for (let i = 0; i < sides.length; i++) {
    const side = /**@type {[Vector3, Vector3]} */ (sides[i])
    const allocation = shadowMap.allocate(shadow.resolution)
    if (!allocation) return false
    const viewport = createViewport(allocation)

    const worldMatrix = light.transform.world
    const viewMatrix = Affine3.toMatrix4(new Affine3()
      .lookAt(side[0], side[1])
      .translate(new Vector3(
        worldMatrix.x,
        worldMatrix.y,
        worldMatrix.z
      )))
      .invert()

    const shadowItem = new ShadowItem()
    shadowItem.matrix.a = shadow.near
    shadowItem.matrix.b = light.range || 1000
    shadowItem.matrix.m = light.transform.world.x
    shadowItem.matrix.n = light.transform.world.y
    shadowItem.matrix.o = light.transform.world.z
    writePackedRegion(shadowItem, allocation, shadow)
    packShadowMode(shadowItem, shadow.filterMode)
    shadowItems.push(shadowItem)

    shadowViews.push(new View({
      viewport,
      scissor: viewport,
      colorLayer: allocation.layer,
      depthLayer: allocation.layer,
      colorMipmapLevel: 0,
      depthMipmapLevel: 0,
      view: viewMatrix,
      projection: projectionMatrix,
      position: light.transform.position,
      near: shadow.near,
      far: light.range || 1000,
      tag: PointLight.name,
      object: light,
      renderMask: light.renderMask
    }))
  }

  return true
}

/**
 * @param {ShadowItem} item
 * @param {import("../../../objects/light/index.js").ShadowFilteringModes} mode
 */
function packShadowMode(item, mode) {
  if (typeof mode === "undefined") {
    item.mode = 0
  } else if (mode instanceof PCFShadowFilter) {
    item.mode = 1
    item.pcfRadius = mode.radius
  } else if (mode instanceof PCSSShadowFilter) {
    item.mode = 2
    item.pcfRadius = mode.radius
    item.pcssSearchRadius = mode.searchRadius
    item.pcssPenumbra = mode.penumbra
  }else {
    throw new Error("Invalid shadow filtering mode")
  }
}

export class ShadowItem {
  matrix = new Matrix4()
  offset = new Vector2()
  size = new Vector2(1, 1)
  bias = 0.001
  normalBias = 0
  /**
   * 0 = hard compare, 1 = PCF, 2 = PCSS.
   * @type {number}
   */
  mode = 0
  pcfRadius = 0
  pcssSearchRadius = 0
  pcssPenumbra = 0
  layer = 0
  cascadeFar = 0
  /**
   * @param {DataView} view
   * @param {number} offset
   */
  write(view, offset) {
    let i = 0
    for (const value of this.matrix) {
      view.setFloat32(offset + (i * 4), value, true)
      i++
    }
    view.setFloat32(offset + 64, this.offset.x, true)
    view.setFloat32(offset + 68, this.offset.y, true)
    view.setFloat32(offset + 72, this.size.x, true)
    view.setFloat32(offset + 76, this.size.y, true)
    view.setFloat32(offset + 80, this.bias, true)
    view.setFloat32(offset + 84, this.normalBias, true)
    view.setFloat32(offset + 88, this.layer, true)
    view.setUint32(offset + 92, this.mode >>> 0, true)
    view.setFloat32(offset + 96, this.pcfRadius, true)
    view.setFloat32(offset + 100, this.pcssSearchRadius, true)
    view.setFloat32(offset + 104, this.pcssPenumbra, true)
    view.setFloat32(offset + 108, this.cascadeFar, true)
  }
}

/**
 * @param {{ offset: Vector2, size: Vector2 }} allocation
 * @returns {ViewRectangle}
 */
function createViewport(allocation) {
  const viewport = new ViewRectangle()

  viewport.offset.copy(allocation.offset)
  viewport.size.copy(allocation.size)

  return viewport
}

/**
 * @param {ShadowItem} item
 * @param {{ layer: number, offset: Vector2, size: Vector2 }} allocation
 * @param {{ bias: number, normalBias: number }} shadow
 */
function writePackedRegion(item, allocation, shadow) {
  item.layer = allocation.layer
  item.offset.copy(allocation.offset)
  item.size.copy(allocation.size)
  item.bias = shadow.bias
  item.normalBias = shadow.normalBias
}

/**
 * @param {ShadowItem} item
 * @param {ShadowMap} shadowMap
 */
function normalizePackedRegion(item, shadowMap) {
  const atlasWidth = shadowMap.shadowAtlas.width
  const atlasHeight = shadowMap.shadowAtlas.height
  item.offset.x /= atlasWidth
  item.offset.y /= atlasHeight
  item.size.x /= atlasWidth
  item.size.y /= atlasHeight
}

/**
 * @param {ViewRectangle} rectangle
 * @param {ShadowMap} shadowMap
 */
function normalizeRectangle(rectangle, shadowMap) {
  rectangle.offset.x /= shadowMap.shadowAtlas.width
  rectangle.offset.y /= shadowMap.shadowAtlas.height
  rectangle.size.x /= shadowMap.shadowAtlas.width
  rectangle.size.y /= shadowMap.shadowAtlas.height
}
