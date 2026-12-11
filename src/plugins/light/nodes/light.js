import { AmbientLight, Camera, DirectionalLight, Object3D, PointLight, SpotLight } from "../../../objects/index.js"
import {
  AmbientLightUniformBuffer,
  DirectionalLightUniformBuffer,
  MAX_DIRECTIONAL_LIGHTS,
  MAX_POINT_LIGHTS,
  MAX_SPOT_LIGHTS,
  PointLightUniformBuffer,
  SpotLightUniformBuffer
} from "../resources/index.js"
import { ShadowMap } from "../../shadow/index.js"
import { View, Views } from "../../../renderer/index.js"
import { snapUp } from "../../../math/index.js"
import { assert } from "../../../utils/index.js"

export class LightNode {
  subgraph() {
    return undefined
  }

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
    const pointLightUniformBuffer = renderer.getResource(PointLightUniformBuffer)
    const spotLightUniformBuffer = renderer.getResource(SpotLightUniformBuffer)

    assert(views, "Views resource missing")
    assert(ambientLightUniformBuffer, "AmbientLightUniformBuffer resource missing")
    assert(directionalLightUniformBuffer, "DirectionalLightUniformBuffer resource missing")
    assert(pointLightUniformBuffer, "PointLightUniformBuffer resource missing")
    assert(spotLightUniformBuffer, "SpotLightUniformBuffer resource missing")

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
      const directionalLightData = new ArrayBuffer(DirectionalLightUniformBuffer.BlockSize)
      const pointLightData = new ArrayBuffer(PointLightUniformBuffer.BlockSize)
      const spotLightData = new ArrayBuffer(SpotLightUniformBuffer.BlockSize)
      const directionalLightView = new DataView(directionalLightData)
      const pointLightView = new DataView(pointLightData)
      const spotLightView = new DataView(spotLightData)
      let directionalCount = 0
      let pointCount = 0
      let spotCount = 0

      for (let j = 0; j < objects.length; j++) {
        const root = /** @type {Object3D} */ (objects[j])

        root.traverseDFS((object) => {
          if (!object.renderMask.test(view.renderMask)) {
            return true
          }

          if (object instanceof AmbientLight) {
            object.getData(ambientView)
          } else if (object instanceof DirectionalLight && directionalCount < MAX_DIRECTIONAL_LIGHTS) {
            const offset = 4 * Int32Array.BYTES_PER_ELEMENT + directionalCount * DirectionalLight.BlockSize
            const data = new DataView(directionalLightData, offset, DirectionalLight.BlockSize)
            const shadow = shadowMap?.inner.get(object)

            object.pack(data)
            data.setInt32(8 * Int32Array.BYTES_PER_ELEMENT, shadow?.enabled ? shadow.spaceIndex : -1, true)
            data.setInt32(9 * Int32Array.BYTES_PER_ELEMENT, shadow?.enabled ? shadow.spaceCount : 0, true)
            directionalCount++
          } else if (object instanceof PointLight && pointCount < MAX_POINT_LIGHTS) {
            const offset = 4 * Int32Array.BYTES_PER_ELEMENT + pointCount * PointLight.BlockSize
            const data = new DataView(pointLightData, offset, PointLight.BlockSize)
            const shadow = shadowMap?.inner.get(object)

            object.pack(data)
            data.setInt32(10 * Int32Array.BYTES_PER_ELEMENT, shadow?.enabled ? shadow.spaceIndex : -1, true)
            pointCount++
          } else if (object instanceof SpotLight && spotCount < MAX_SPOT_LIGHTS) {
            const offset = 4 * Int32Array.BYTES_PER_ELEMENT + spotCount * SpotLight.BlockSize
            const data = new DataView(spotLightData, offset, SpotLight.BlockSize)
            const shadow = shadowMap?.inner.get(object)

            object.pack(data)
            data.setInt32(7 * Int32Array.BYTES_PER_ELEMENT, shadow?.enabled ? shadow.spaceIndex : -1, true)
            spotCount++
          }
          return true
        })
      }

      directionalLightView.setInt32(0, directionalCount, true)
      pointLightView.setInt32(0, pointCount, true)
      spotLightView.setInt32(0, spotCount, true)

      directionalLightUniformBuffer.setData(camera, directionalLightData)
      pointLightUniformBuffer.setData(camera, pointLightData)
      spotLightUniformBuffer.setData(camera, spotLightData)
    }

    ambientLightUniformBuffer.setData(ambientData)
  }
}
