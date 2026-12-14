import {
  AmbientLight,
  Camera,
  CameraViewPipelineKey,
  DirectionalLight,
  Object3D,
  PointLight,
  SpotLight
} from "../../../objects/index.js"
import {
  AmbientLightUniformBuffer,
  DirectionalLightUniformBuffer,
  ClusterItemsBuffer,
  ClusterHeadersUniformBuffer,
  ClusterItemIndicesUniformBuffer
} from "../resources/lightuniformbuffers/index.js"
import { ShadowMap } from "../../shadow/index.js"
import { BoundingBox3D } from "maumbo"
import { View, Views } from "../../../renderer/index.js"
import { Affine3, clamp, snapUp, Vector3 } from "../../../math/index.js"
import { assert } from "../../../utils/index.js"

export class LightNode {
  /**
   * @param {import("../../../renderer/graph/index.js").RenderGraphContext} context
   */
  execute(context) {
    const { objects, renderer, renderDevice } = context
    const uniformBufferOffsetAlignment = renderDevice.limits.minUniformBufferOffsetAlignment
    const shadowMap = renderer.getResource(ShadowMap)
    const views = renderer.getResource(Views)
    const ambientLightUniformBuffer = renderer.getResource(AmbientLightUniformBuffer)
    const directionalLightUniformBuffer = renderer.getResource(DirectionalLightUniformBuffer)
    const clusterItemsBuffer = renderer.getResource(ClusterItemsBuffer)
    const clusterHeadersUniformBuffer = renderer.getResource(ClusterHeadersUniformBuffer)
    const clusterItemIndicesUniformBuffer = renderer.getResource(ClusterItemIndicesUniformBuffer)

    assert(views, "Views resource missing")
    assert(ambientLightUniformBuffer, "AmbientLightUniformBuffer resource missing")
    assert(directionalLightUniformBuffer, "DirectionalLightUniformBuffer resource missing")
    assert(clusterItemsBuffer, "ClusterItemsBuffer resource missing")
    assert(clusterHeadersUniformBuffer, "ClusterHeadersUniformBuffer resource missing")
    assert(clusterItemIndicesUniformBuffer, "ClusterItemIndicesUniformBuffer resource missing")

    const ambientStride = snapUp(AmbientLightUniformBuffer.BlockSize, uniformBufferOffsetAlignment)
    const viewItems = views.items()
    const ambientData = new ArrayBuffer(Math.max(1, viewItems.length) * ambientStride)

    for (let viewIndex = 0; viewIndex < viewItems.length; viewIndex++) {
      const view = /**@type {View}*/(viewItems[viewIndex])
      if (!(view.object instanceof Camera)) {
        continue
      }

      const camera = view.object
      const ambientView = new DataView(ambientData, viewIndex * ambientStride, AmbientLightUniformBuffer.BlockSize)
      const directionalLightData = new ArrayBuffer(directionalLightUniformBuffer.blockSize)
      const directionalLightView = new DataView(directionalLightData)
      const useClusters = (view.pipelineKeyBits & CameraViewPipelineKey.ForwardPlus) !== 0n
      const maxClusterItems = clusterItemsBuffer.maxItems
      let clusterItemCapacity = 0
      for (let j = 0; j < objects.length && clusterItemCapacity < maxClusterItems; j++) {
        const root = /** @type {Object3D} */ (objects[j])
        root.traverseDFS((object) => {
          if (!object.renderMask.test(view.renderMask)) return true
          if (
            (object instanceof PointLight || object instanceof SpotLight) &&
            clusterItemCapacity < maxClusterItems
          ) {
            clusterItemCapacity++
          }
          return true
        })
      }

      const clusterGrid = clusterHeadersUniformBuffer.grid
      const clusterTileSizeNDC = clusterGrid.getClusterTileSizeNDC()
      const clusterItemTextureData = ClusterItemsBuffer.createTextureData(clusterItemCapacity)
      const { data: clusterItemData } = clusterItemTextureData
      const clusterItemValues = new Float32Array(clusterItemData)
      const clusterItemLists = Array.from({ length: useClusters ? clusterGrid.count : 1 }, () => /** @type {number[]} */ ([]))
      let clusterItemCount = 0
      let directionalCount = 0

      for (let j = 0; j < objects.length; j++) {
        const root = /** @type {Object3D} */ (objects[j])

        root.traverseDFS((object) => {
          if (!object.renderMask.test(view.renderMask)) {
            return true
          }

          if (object instanceof AmbientLight) {
            object.getData(ambientView)
          } else if (object instanceof DirectionalLight && directionalCount < directionalLightUniformBuffer.maxLights) {
            const offset = 4 * Int32Array.BYTES_PER_ELEMENT + directionalCount * DirectionalLight.BlockSize
            const data = new DataView(directionalLightData, offset, DirectionalLight.BlockSize)
            const shadow = shadowMap?.inner.get(object)

            object.pack(data)
            data.setInt32(8 * Int32Array.BYTES_PER_ELEMENT, shadow?.enabled ? shadow.spaceIndex : -1, true)
            data.setInt32(9 * Int32Array.BYTES_PER_ELEMENT, shadow?.enabled ? shadow.spaceCount : 0, true)
            directionalCount++
          } else if (object instanceof SpotLight && clusterItemCount < maxClusterItems) {
            const shadow = shadowMap?.inner.get(object)
            const offset = ClusterItemsBuffer.FloatsPerTexel + clusterItemCount * ClusterItemsBuffer.FloatsPerItem
            const direction = object.transform.world.transformWithoutTranslation(new Vector3(0, 0, -1))
            const halfInnerAngle = object.innerAngle / 2
            const halfOuterAngle = object.outerAngle / 2

            clusterItemValues[offset] = object.color.r
            clusterItemValues[offset + 1] = object.color.g
            clusterItemValues[offset + 2] = object.color.b
            clusterItemValues[offset + 3] = ClusterItemType.Spot
            clusterItemValues[offset + 4] = object.transform.world.x
            clusterItemValues[offset + 5] = object.transform.world.y
            clusterItemValues[offset + 6] = object.transform.world.z
            clusterItemValues[offset + 7] = object.intensity
            clusterItemValues[offset + 8] = direction.x
            clusterItemValues[offset + 9] = direction.y
            clusterItemValues[offset + 10] = direction.z
            clusterItemValues[offset + 11] = Math.max(0, object.range)
            clusterItemValues[offset + 12] = object.decay
            clusterItemValues[offset + 13] = Math.cos(Math.min(halfInnerAngle, halfOuterAngle))
            clusterItemValues[offset + 14] = Math.cos(halfOuterAngle)
            clusterItemValues[offset + 15] = shadow?.enabled ? shadow.spaceIndex : -1

            if (useClusters) {
              addItemToClusters(
                getSpotLightClusterBounds(object, camera, view, clusterGrid.size, clusterTileSizeNDC),
                clusterItemCount, clusterGrid.size, clusterItemLists
              )
            }
            clusterItemCount++
          } else if (object instanceof PointLight && clusterItemCount < maxClusterItems) {
            const shadow = shadowMap?.inner.get(object)
            const offset = ClusterItemsBuffer.FloatsPerTexel + clusterItemCount * ClusterItemsBuffer.FloatsPerItem

            clusterItemValues[offset] = object.color.r
            clusterItemValues[offset + 1] = object.color.g
            clusterItemValues[offset + 2] = object.color.b
            clusterItemValues[offset + 3] = ClusterItemType.Point
            clusterItemValues[offset + 4] = object.transform.world.x
            clusterItemValues[offset + 5] = object.transform.world.y
            clusterItemValues[offset + 6] = object.transform.world.z
            clusterItemValues[offset + 7] = object.intensity
            clusterItemValues[offset + 8] = 0
            clusterItemValues[offset + 9] = 0
            clusterItemValues[offset + 10] = 0
            clusterItemValues[offset + 11] = Math.max(0, object.range)
            clusterItemValues[offset + 12] = object.decay
            clusterItemValues[offset + 13] = 0
            clusterItemValues[offset + 14] = 0
            clusterItemValues[offset + 15] = shadow?.enabled ? shadow.spaceIndex : -1

            if (useClusters) {
              addItemToClusters(
                getPointLightClusterBounds(object, camera, view, clusterGrid.size, clusterTileSizeNDC),
                clusterItemCount, clusterGrid.size, clusterItemLists
              )
            }
            clusterItemCount++
          }
          return true
        })
      }

      directionalLightView.setInt32(0, directionalCount, true)
      clusterItemValues[0] = clusterItemCount

      const clusterHeaderData = new ArrayBuffer(clusterHeadersUniformBuffer.blockSize)
      const clusterHeaderValues = new Uint32Array(clusterHeaderData)
      clusterHeaderValues[0] = useClusters ? clusterGrid.count : 1
      clusterHeaderValues[1] = useClusters ? clusterGrid.size.x : 1
      clusterHeaderValues[2] = useClusters ? clusterGrid.size.y : 1
      clusterHeaderValues[3] = useClusters ? clusterGrid.size.z : 1
      const clusterRangeValues = new Uint32Array(clusterHeaderData, ClusterHeadersUniformBuffer.HeaderBytes)
      const clusterItemIndexData = new ArrayBuffer(clusterItemIndicesUniformBuffer.blockSize)
      const clusterItemIndices = new Uint32Array(clusterItemIndexData)
      let clusterIndexOffset = 0

      for (let clusterIndex = 0; clusterIndex < (useClusters ? clusterGrid.count : 1); clusterIndex++) {
        const itemList = /** @type {number[]} */ (clusterItemLists[clusterIndex])
        const pairOffset = Math.floor(clusterIndex / 2) * 4 + (clusterIndex % 2) * 2
        clusterRangeValues[pairOffset] = clusterIndexOffset
        clusterRangeValues[pairOffset + 1] = itemList.length

        for (let i = 0; i < itemList.length; i++) {
          clusterItemIndices[clusterIndexOffset++] = /** @type {number} */ (itemList[i])
        }
      }

      directionalLightUniformBuffer.setData(camera, directionalLightData)
      clusterItemsBuffer.setData(
        camera,
        clusterItemData,
        clusterItemTextureData.width,
        clusterItemTextureData.height
      )
      clusterHeadersUniformBuffer.setData(camera, clusterHeaderData)
      clusterItemIndicesUniformBuffer.setData(camera, clusterItemIndexData)
    }

    ambientLightUniformBuffer.setData(ambientData)
  }
}

const ClusterItemType = /** @type {const} */ ({
  Point: 0,
  Spot: 1
})


/**
 * TODO: Backport these cluster bounds and collision helpers to maumbo.
 * @param {PointLight} light
 * @param {Camera} camera
 * @param {View} view
 * @param {{x: number, y: number, z: number}} gridSize
 * @param {{x: number, y: number}} clusterTileSizeNDC
 * @returns {BoundingBox3D | null}
 */
function getPointLightClusterBounds(light, camera, view, gridSize, clusterTileSizeNDC) {
  const world = light.transform.world
  const center = Affine3.transform(camera.viewTransform, new Vector3(world.x, world.y, world.z))
  const radius = light.range > 0 ? light.range : view.far
  const minDepth = Math.max(view.near, -center.z - radius)
  const maxDepth = Math.min(view.far, -center.z + radius)

  if (maxDepth < view.near || minDepth > view.far) return null

  let minNdcX = -1
  let maxNdcX = 1
  let minNdcY = -1
  let maxNdcY = 1

  if (minDepth > view.near) {
    minNdcX = Infinity
    maxNdcX = -Infinity
    minNdcY = Infinity
    maxNdcY = -Infinity

    for (let zSign = -1; zSign <= 1; zSign += 2) {
      for (let ySign = -1; ySign <= 1; ySign += 2) {
        for (let xSign = -1; xSign <= 1; xSign += 2) {
          const viewCorner = new Vector3(
            center.x + xSign * radius,
            center.y + ySign * radius,
            center.z + zSign * radius
          )
          const projected = camera.project(Affine3.transform(camera.transform.world, viewCorner))
          minNdcX = Math.min(minNdcX, projected.x)
          maxNdcX = Math.max(maxNdcX, projected.x)
          minNdcY = Math.min(minNdcY, projected.y)
          maxNdcY = Math.max(maxNdcY, projected.y)
        }
      }
    }
  }

  if (maxNdcX < -1 || minNdcX > 1 || maxNdcY < -1 || minNdcY > 1) return null

  const minX = clamp(Math.floor((Math.max(-1, minNdcX) + 1) / clusterTileSizeNDC.x), 0, gridSize.x - 1)
  const maxX = clamp(Math.floor((Math.min(1, maxNdcX) + 1) / clusterTileSizeNDC.x), 0, gridSize.x - 1)
  const minY = clamp(Math.floor((1 - Math.min(1, maxNdcY)) / clusterTileSizeNDC.y), 0, gridSize.y - 1)
  const maxY = clamp(Math.floor((1 - Math.max(-1, minNdcY)) / clusterTileSizeNDC.y), 0, gridSize.y - 1)
  const depthScale = Math.log(view.far / view.near)
  const minZ = clamp(Math.floor(Math.log(minDepth / view.near) / depthScale * gridSize.z), 0, gridSize.z - 1)
  const maxZ = clamp(Math.floor(Math.log(maxDepth / view.near) / depthScale * gridSize.z), 0, gridSize.z - 1)

  return new BoundingBox3D(minX, minY, minZ, maxX, maxY, maxZ)
}

/**
 * @param {SpotLight} light
 * @param {Camera} camera
 * @param {View} view
 * @param {{x: number, y: number, z: number}} gridSize
 * @param {{x: number, y: number}} clusterTileSizeNDC
 * @returns {BoundingBox3D | null}
 */
function getSpotLightClusterBounds(light, camera, view, gridSize, clusterTileSizeNDC) {
  const world = light.transform.world
  const center = Affine3.transform(camera.viewTransform, new Vector3(world.x, world.y, world.z))
  const radius = light.range > 0 ? light.range : view.far
  const minDepth = Math.max(view.near, -center.z - radius)
  const maxDepth = Math.min(view.far, -center.z + radius)

  if (maxDepth < view.near || minDepth > view.far) return null

  let minNdcX = -1
  let maxNdcX = 1
  let minNdcY = -1
  let maxNdcY = 1

  if (minDepth > view.near) {
    minNdcX = Infinity
    maxNdcX = -Infinity
    minNdcY = Infinity
    maxNdcY = -Infinity

    for (let zSign = -1; zSign <= 1; zSign += 2) {
      for (let ySign = -1; ySign <= 1; ySign += 2) {
        for (let xSign = -1; xSign <= 1; xSign += 2) {
          const viewCorner = new Vector3(
            center.x + xSign * radius,
            center.y + ySign * radius,
            center.z + zSign * radius
          )
          const projected = camera.project(Affine3.transform(camera.transform.world, viewCorner))
          minNdcX = Math.min(minNdcX, projected.x)
          maxNdcX = Math.max(maxNdcX, projected.x)
          minNdcY = Math.min(minNdcY, projected.y)
          maxNdcY = Math.max(maxNdcY, projected.y)
        }
      }
    }
  }

  if (maxNdcX < -1 || minNdcX > 1 || maxNdcY < -1 || minNdcY > 1) return null

  const minX = clamp(Math.floor((Math.max(-1, minNdcX) + 1) / clusterTileSizeNDC.x), 0, gridSize.x - 1)
  const maxX = clamp(Math.floor((Math.min(1, maxNdcX) + 1) / clusterTileSizeNDC.x), 0, gridSize.x - 1)
  const minY = clamp(Math.floor((1 - Math.min(1, maxNdcY)) / clusterTileSizeNDC.y), 0, gridSize.y - 1)
  const maxY = clamp(Math.floor((1 - Math.max(-1, minNdcY)) / clusterTileSizeNDC.y), 0, gridSize.y - 1)
  const depthScale = Math.log(view.far / view.near)
  const minZ = clamp(Math.floor(Math.log(minDepth / view.near) / depthScale * gridSize.z), 0, gridSize.z - 1)
  const maxZ = clamp(Math.floor(Math.log(maxDepth / view.near) / depthScale * gridSize.z), 0, gridSize.z - 1)

  return new BoundingBox3D(minX, minY, minZ, maxX, maxY, maxZ)
}

/**
 * Adds a light's 3D cluster bounds to the cluster lists.
 * @param {BoundingBox3D | null} bounds
 * @param {number} itemIndex
 * @param {{x: number, y: number, z: number}} gridSize
 * @param {number[][]} clusterItemLists
 */
function addItemToClusters(bounds, itemIndex, gridSize, clusterItemLists) {
  if (!bounds) return

  const minX = bounds.min.x
  const minY = bounds.min.y
  const minZ = bounds.min.z
  const maxX = bounds.max.x
  const maxY = bounds.max.y
  const maxZ = bounds.max.z
  for (let z = minZ; z <= maxZ; z++) {
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const clusterIndex = x + gridSize.x * (y + gridSize.y * z)
        const clusterItems = /** @type {number[]} */ (clusterItemLists[clusterIndex])
        clusterItems.push(itemIndex)
      }
    }
  }

}
