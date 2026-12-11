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
    updateLights(
      context.objects,
      context.renderer,
      context.renderDevice.limits.minUniformBufferOffsetAlignment
    )
  }
}

/**
 * @param {import("../../../objects/index.js").ObjectBase[]} objects
 * @param {import("../../../renderer/index.js").WebGLRenderer} renderer
 * @param {number} uniformBufferOffsetAlignment
 */
function updateLights(objects, renderer, uniformBufferOffsetAlignment) {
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
    const ambientView = new DataView(ambientData, viewIndex * ambientStride, AmbientLightUniformBuffer.BlockSize)
    const directionalLights = new LightQueue()
    const pointLights = new LightQueue()
    const spotLights = new LightQueue()

    for (let j = 0; j < objects.length; j++) {
      const root = /** @type {Object3D} */ (objects[j])

      root.traverseDFS((object) => {
        if (object instanceof AmbientLight) {
          object.getData(ambientView)
        } else if (view.object instanceof Camera && object.renderMask.test(view.renderMask)) {
          if (object instanceof DirectionalLight) {
            directionalLights.add(object)
          } else if (object instanceof PointLight) {
            pointLights.add(object)
          } else if (object instanceof SpotLight) {
            spotLights.add(object)
          }
        }
        return true
      })
    }

    if (!(view.object instanceof Camera)) {
      continue
    }
    const camera = view.object

    const directionalCount = directionalLights.count(MAX_DIRECTIONAL_LIGHTS)
    const spotCount = spotLights.count(MAX_SPOT_LIGHTS)
    const pointCount = pointLights.count(MAX_POINT_LIGHTS)
    const directionalLightData = new ArrayBuffer(DirectionalLightUniformBuffer.BlockSize)
    const spotLightData = new ArrayBuffer(SpotLightUniformBuffer.BlockSize)
    const pointLightData = new ArrayBuffer(PointLightUniformBuffer.BlockSize)

    directionalLights.getData(new DataView(directionalLightData), directionalCount)
    spotLights.getData(new DataView(spotLightData), spotCount)
    pointLights.getData(new DataView(pointLightData), pointCount)

    const directionalItems = new Int32Array(directionalLightData)
    const spotItems = new Int32Array(spotLightData)
    const pointItems = new Int32Array(pointLightData)

    for (let i = 0; i < directionalCount; i++) {
      const offset = (i * 12) + 8 + 4
      const item = shadowMap?.inner.get(/**@type {DirectionalLight}*/(directionalLights.lights[i]))

      if (item?.enabled) {
        directionalItems[offset] = item.spaceIndex
        directionalItems[offset + 1] = item.spaceCount
      } else {
        directionalItems[offset] = -1
        directionalItems[offset + 1] = 0
      }
    }

    for (let i = 0; i < spotCount; i++) {
      const offset = (i * 16) + 7 + 4
      const item = shadowMap?.inner.get(/**@type {SpotLight}*/(spotLights.lights[i]))
      if (item?.enabled) {
        spotItems[offset] = item.spaceIndex
      } else {
        spotItems[offset] = -1
      }
    }

    for (let i = 0; i < pointCount; i++) {
      const offset = (i * 12) + 10 + 4
      const item = shadowMap?.inner.get(/**@type {PointLight}*/(pointLights.lights[i]))
      if (item?.enabled) {
        pointItems[offset] = item.spaceIndex
      } else {
        pointItems[offset] = -1
      }
    }

    directionalLightUniformBuffer.setData(camera, directionalLightData)
    pointLightUniformBuffer.setData(camera, pointLightData)
    spotLightUniformBuffer.setData(camera, spotLightData)
  }

  ambientLightUniformBuffer.setData(ambientData)
}

/**
 * @template {object} T
 */
class LightQueue {
  /**
   * @type {T[]}
   */
  lights = []

  /**
   * @param {T} light
   */
  add(light) {
    this.lights.push(light)
  }

  /**
   * Packs the queued lights into the supplied data view.
   *
   * @param {DataView} data
   * @param {number} [maxLights=this.lights.length]
   */
  getData(data, maxLights = this.lights.length) {
    const lights = this.lights.slice(0, maxLights)
    data.setInt32(0, lights.length, true)

    if (lights.length === 0) {
      return
    }

    const firstLight = lights[0]

    if (!firstLight) {
      return
    }

    const stride = /** @type {{BlockSize:number}} */ (/** @type {any} */ (firstLight.constructor)).BlockSize
    const headerBytes = 4 * Int32Array.BYTES_PER_ELEMENT

    for (let i = 0; i < lights.length; i++) {
      const light = /** @type {{pack:(data:DataView)=>void}} */ (lights[i])
      light.pack(new DataView(data.buffer, data.byteOffset + headerBytes + (i * stride), stride))
    }
  }

  /**
   * @param {number} [maxLights=this.lights.length]
   * @returns {number}
   */
  count(maxLights = this.lights.length) {
    return Math.min(this.lights.length, maxLights)
  }
}
