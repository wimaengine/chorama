import { AmbientLight, Camera, DirectionalLight, Object3D, ObjectBase, PointLight, SpotLight } from "../../../objects/index.js"
import {
  AmbientLightUniformBuffer,
  DirectionalLightUniformBuffer,
  ClusterItemsBuffer
} from "../resources/index.js"
import { ShadowMap } from "../../shadow/index.js"
import { View, Views } from "../../../renderer/index.js"
import { snapUp, Vector3 } from "../../../math/index.js"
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

    assert(views, "Views resource missing")
    assert(ambientLightUniformBuffer, "AmbientLightUniformBuffer resource missing")
    assert(directionalLightUniformBuffer, "DirectionalLightUniformBuffer resource missing")
    assert(clusterItemsBuffer, "ClusterItemsBuffer resource missing")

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
      const clusterItemCapacity = countClusterItems(objects, view.renderMask, clusterItemsBuffer.maxItems)
      const clusterItemTextureData = ClusterItemsBuffer.createTextureData(clusterItemCapacity)
      const { data: clusterItemData } = clusterItemTextureData
      const clusterItemValues = new Float32Array(clusterItemData)
      clusterItemValues[0] = 0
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
          } else if (
            (object instanceof PointLight || object instanceof SpotLight) &&
            clusterItemCount < clusterItemsBuffer.maxItems
          ) {
            const type = object instanceof SpotLight ? ClusterItemType.Spot : ClusterItemType.Point
            const shadow = shadowMap?.inner.get(object)
            const shadowIndex = shadow?.enabled ? shadow.spaceIndex : -1
            const offset = ClusterItemsBuffer.FloatsPerTexel + clusterItemCount * ClusterItemsBuffer.FloatsPerItem

            writeClusterItem(object, type, shadowIndex, clusterItemValues, offset)
            clusterItemCount++
          }
          return true
        })
      }

      directionalLightView.setInt32(0, directionalCount, true)
      // Keep both count parts exactly representable in the float texture.
      clusterItemValues[0] = clusterItemCount % 65536
      clusterItemValues[1] = Math.floor(clusterItemCount / 65536)
      directionalLightUniformBuffer.setData(camera, directionalLightData)
      clusterItemsBuffer.setData(
        camera,
        clusterItemData,
        clusterItemTextureData.width,
        clusterItemTextureData.height
      )
    }

    ambientLightUniformBuffer.setData(ambientData)
  }
}

/**
 * Counts visible point and spot lights for a view so the final texture can be allocated once.
 * @param {ObjectBase[]} objects
 * @param {import("../../../objects/index.js").RenderMask} renderMask
 * @param {number} maxItems
 * @returns {number}
 */
function countClusterItems(objects, renderMask, maxItems) {
  let count = 0

  for (let i = 0; i < objects.length && count < maxItems; i++) {
    const root = /**@type {ObjectBase}*/(objects[i])
    root.traverseDFS((object) => {
      if (!object.renderMask.test(renderMask)) return true
      if ((object instanceof PointLight || object instanceof SpotLight) && count < maxItems) count++
      return true
    })
  }

  return count
}

const ClusterItemType = /** @type {const} */ ({
  Point: 0,
  Spot: 1
})

/**
 * Writes one point or spot light directly into the per-view cluster-item block.
 * Record layout must match `ClusterItem` in `shader/core/light.wesl`.
 * @param {PointLight | SpotLight} light
 * @param {number} type
 * @param {number} shadowIndex
 * @param {Float32Array} values
 * @param {number} offset Float offset of the record.
 */
function writeClusterItem(light, type, shadowIndex, values, offset) {
  values[offset] = light.color.r
  values[offset + 1] = light.color.g
  values[offset + 2] = light.color.b
  values[offset + 3] = type

  values[offset + 4] = light.transform.world.x
  values[offset + 5] = light.transform.world.y
  values[offset + 6] = light.transform.world.z
  values[offset + 7] = light.intensity

  if (type === ClusterItemType.Spot) {
    const spot = /** @type {SpotLight} */ (light)
    const direction = spot.transform.world.transformWithoutTranslation(new Vector3(0, 0, -1))
    const halfInnerAngle = spot.innerAngle / 2
    const halfOuterAngle = spot.outerAngle / 2

    values[offset + 8] = direction.x
    values[offset + 9] = direction.y
    values[offset + 10] = direction.z
    values[offset + 11] = Math.max(0, spot.range)
    values[offset + 12] = spot.decay
    values[offset + 13] = Math.cos(Math.min(halfInnerAngle, halfOuterAngle))
    values[offset + 14] = Math.cos(halfOuterAngle)
  } else {
    const point = /** @type {PointLight} */ (light)
    values[offset + 8] = 0
    values[offset + 9] = 0
    values[offset + 10] = 0
    values[offset + 11] = Math.max(0, point.range)
    values[offset + 12] = point.decay
    values[offset + 13] = 0
    values[offset + 14] = 0
  }
  values[offset + 15] = shadowIndex
}
