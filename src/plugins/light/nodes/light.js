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
  LightUniformBuffer,
  LightKind,
  ClusterItemsBuffer,
  ClusterHeadersUniformBuffer,
  ClusterItemIndicesBuffer
} from "../resources/lightuniformbuffers/index.js"
import { ClusterGrid } from "../resources/clustergrid.js"
import { ShadowMap } from "../../shadow/index.js"
import { BoundingBox3D } from "maumbo"
import { View, Views } from "../../../renderer/index.js"
import { Affine3, clamp, Vector3 } from "../../../math/index.js"
import { assert } from "../../../utils/index.js"

export class LightNode {
  /**
   * @param {import("../../../renderer/graph/index.js").RenderGraphContext} context
   */
  execute(context) {
    const { objects, renderer } = context
    const shadowMap = renderer.getResource(ShadowMap)
    const views = renderer.getResource(Views)
    const lightUniformBuffer = renderer.getResource(LightUniformBuffer)
    const clusterItemsBuffer = renderer.getResource(ClusterItemsBuffer)
    const clusterHeadersUniformBuffer = renderer.getResource(ClusterHeadersUniformBuffer)
    const clusterItemIndicesBuffer = renderer.getResource(ClusterItemIndicesBuffer)
    const clusterGrid = renderer.getResource(ClusterGrid)

    assert(views, "Views resource missing")
    assert(lightUniformBuffer, "LightUniformBuffer resource missing")
    assert(clusterItemsBuffer, "ClusterItemsBuffer resource missing")
    assert(clusterHeadersUniformBuffer, "ClusterHeadersUniformBuffer resource missing")
    assert(clusterItemIndicesBuffer, "ClusterItemIndicesBuffer resource missing")
    assert(clusterGrid, "ClusterGrid resource missing")

    const viewItems = views.items()

    for (const viewItem of viewItems) {
      const view = /**@type {View}*/(viewItem)
      if (!(view.object instanceof Camera)) {
        continue
      }

      const camera = view.object
      const lightData = new ArrayBuffer(lightUniformBuffer.blockSize)
      const lightDataView = new DataView(lightData)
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

      const clusterTileSizeNDC = clusterGrid.getClusterTileSizeNDC()
      const clusterCount = useClusters ? clusterGrid.count : 1
      const clusterItemTextureData = ClusterItemsBuffer.createTextureData(clusterItemCapacity)
      const { data: clusterItemData } = clusterItemTextureData
      const clusterItemDataView = new DataView(clusterItemData)
      const clusterItemDataOffset = ClusterItemsBuffer.FloatsPerTexel * Float32Array.BYTES_PER_ELEMENT
      const clusterItemStride = ClusterItemsBuffer.FloatsPerItem * Float32Array.BYTES_PER_ELEMENT
      const clusterItemLists = Array.from({ length: clusterCount }, () => /** @type {number[]} */ ([]))
      let clusterItemCount = 0
      let lightCount = 0

      for (let j = 0; j < objects.length; j++) {
        const root = /** @type {Object3D} */ (objects[j])

        root.traverseDFS((object) => {
          if (!object.renderMask.test(view.renderMask)) {
            return true
          }

          if (object instanceof AmbientLight && lightCount < lightUniformBuffer.maxLights) {
            const recordOffset = LightUniformBuffer.HeaderSize + lightCount * LightUniformBuffer.RecordSize
            const payloadOffset = recordOffset + LightUniformBuffer.HeaderSize
            lightDataView.setInt32(recordOffset, LightKind.Ambient, true)
            object.pack(lightDataView, payloadOffset)
            lightCount++
          } else if (object instanceof DirectionalLight && lightCount < lightUniformBuffer.maxLights) {
            const recordOffset = LightUniformBuffer.HeaderSize + lightCount * LightUniformBuffer.RecordSize
            const payloadOffset = recordOffset + LightUniformBuffer.HeaderSize
            const shadow = shadowMap?.inner.get(object)

            lightDataView.setInt32(recordOffset, LightKind.Directional, true)
            object.pack(lightDataView, payloadOffset)
            lightDataView.setInt32(payloadOffset + 8 * Int32Array.BYTES_PER_ELEMENT, shadow?.enabled ? shadow.spaceIndex : -1, true)
            lightDataView.setInt32(payloadOffset + 9 * Int32Array.BYTES_PER_ELEMENT, shadow?.enabled ? shadow.spaceCount : 0, true)
            lightCount++
          } else if (object instanceof SpotLight && clusterItemCount < maxClusterItems) {
            const shadow = shadowMap?.inner.get(object)
            const offset = clusterItemDataOffset + clusterItemCount * clusterItemStride
            clusterItemDataView.setFloat32(offset + 3 * Float32Array.BYTES_PER_ELEMENT, ClusterItemKind.Spot, true)
            object.pack(clusterItemDataView, offset)
            clusterItemDataView.setFloat32(offset + 15 * Float32Array.BYTES_PER_ELEMENT, shadow?.enabled ? shadow.spaceIndex : -1, true)

            if (useClusters) {
              addItemToClusters(
                getSpotLightClusterBounds(object, camera, view, clusterGrid.size, clusterTileSizeNDC),
                clusterItemCount, clusterGrid.size, clusterItemLists
              )
            }
            clusterItemCount++
          } else if (object instanceof PointLight && clusterItemCount < maxClusterItems) {
            const shadow = shadowMap?.inner.get(object)
            const offset = clusterItemDataOffset + clusterItemCount * clusterItemStride
            clusterItemDataView.setFloat32(offset + 3 * Float32Array.BYTES_PER_ELEMENT, ClusterItemKind.Point, true)
            object.pack(clusterItemDataView, offset)
            clusterItemDataView.setFloat32(offset + 15 * Float32Array.BYTES_PER_ELEMENT, shadow?.enabled ? shadow.spaceIndex : -1, true)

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

      lightDataView.setInt32(0, lightCount, true)
      clusterItemDataView.setFloat32(0, clusterItemCount, true)

      lightUniformBuffer.setData(camera, lightData)
      clusterItemsBuffer.setData(
        camera,
        clusterItemData,
        clusterItemTextureData.width,
        clusterItemTextureData.height
      )

      // Forward shading reads every packed cluster item directly and does not
      // use cluster headers or indices. Keep the last valid clustered data in
      // place so switching modes does not resize and recreate the index texture.
      if (useClusters) {
        const clusterHeaderData = new ArrayBuffer(clusterHeadersUniformBuffer.blockSize)
        const clusterHeaderValues = new Uint32Array(clusterHeaderData)
        clusterHeaderValues[0] = clusterCount
        clusterHeaderValues[1] = clusterGrid.size.x
        clusterHeaderValues[2] = clusterGrid.size.y
        clusterHeaderValues[3] = clusterGrid.size.z
        const clusterRangeValues = new Uint32Array(clusterHeaderData, ClusterHeadersUniformBuffer.HeaderBytes)
        let clusterItemIndexCount = 0
        for (let clusterIndex = 0; clusterIndex < clusterCount; clusterIndex++) {
          clusterItemIndexCount += /** @type {number[]} */ (clusterItemLists[clusterIndex]).length
        }
        const clusterItemIndexTextureSize = ClusterItemIndicesBuffer.getTextureSize(clusterItemIndexCount)
        const clusterItemIndexData = new ArrayBuffer(
          clusterItemIndexTextureSize.width *
          clusterItemIndexTextureSize.height *
          Uint32Array.BYTES_PER_ELEMENT
        )
        const clusterItemIndices = new Uint32Array(clusterItemIndexData)
        let clusterIndexOffset = 0
        
        for (let clusterIndex = 0; clusterIndex < clusterCount; clusterIndex++) {
          const itemList = /** @type {number[]} */ (clusterItemLists[clusterIndex])
          const pairOffset = Math.floor(clusterIndex / 2) * 4 + (clusterIndex % 2) * 2
          clusterRangeValues[pairOffset] = clusterIndexOffset
          clusterRangeValues[pairOffset + 1] = itemList.length

          for (let i = 0; i < itemList.length; i++) {
            clusterItemIndices[clusterIndexOffset++] = /** @type {number} */ (itemList[i])
          }
        }

        clusterHeadersUniformBuffer.setData(camera, clusterHeaderData)
        clusterItemIndicesBuffer.setData(
          camera,
          clusterItemIndexData,
          clusterItemIndexTextureSize.width,
          clusterItemIndexTextureSize.height
        )
      }
    }

  }
}

/** @enum {number} */
const ClusterItemKind = /** @type {const} */ ({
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
