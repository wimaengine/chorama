import { Camera, CameraLightingMode, CameraPrepasses, CameraViewPipelineKey, Object3D } from "../../../objects/index.js"
import { View, Views } from "../../../renderer/index.js"
import { Vector2, Vector3 } from "../../../math/index.js"
import { assert } from "../../../utils/index.js"
import { ImageRenderTarget } from "../../../rendertarget/index.js"
import { Texture2DPool } from "../RenderTarget2DPool.js"
import { TextureFormat } from "../../../constants/index.js"
import { CameraColorTargets, PrePassTextures } from "../resources/index.js"
import { FogUniform } from "../resources/index.js"

export class CameraViewNode {
  /**
   * @param {import("../../../renderer/graph/index.js").RenderGraphContext} context
   */
  execute(context) {
    const { objects, renderer } = context
    const views = renderer.getResource(Views)
    const targetPool = renderer.getResource(Texture2DPool)
    const colorTargets = renderer.getResource(CameraColorTargets)
    const prePassTextures = renderer.getResource(PrePassTextures)
    const fogUniform = renderer.getResource(FogUniform)

    assert(views, "Views resource missing")
    assert(targetPool, "Render target pool resource missing")
    assert(colorTargets, "Camera color targets resource missing")
    assert(prePassTextures, "PrePassTextures resource missing")
    assert(fogUniform, "FogUniform resource missing")

    fogUniform.reset()

    for (let i = 0; i < objects.length; i++) {
      const root = /**@type {Object3D} */(objects[i])

      root.traverseDFS((object) => {
        if (!(object instanceof Camera)) {
          return true
        }

        const renderTarget = object.target
        if (!renderTarget) {
          return true
        }

        const position = new Vector3(
          object.transform.world.x,
          object.transform.world.y,
          object.transform.world.z
        )

        renderTarget.changed()
        const viewportSize = new Vector2(
          Math.round(renderTarget.width * object.viewport.size.x),
          Math.round(renderTarget.height * object.viewport.size.y)
        )
        colorTargets.getOrSet(
          object,
          {
            width: viewportSize.x,
            height: viewportSize.y,
            depth: 1,
            format: TextureFormat.RGBA16Float
          }
        )
        setPrePassTextures(prePassTextures, object, targetPool, viewportSize)
        const pipelineKeyBits = getCameraPipelineKeyBits(object)
        /** @type {View} */
        const cameraView = new View({
          renderTarget,
          depthTexture: targetPool.get({
            width: viewportSize.x,
            height: viewportSize.y,
            format: TextureFormat.Depth24Plus
          }),
          viewport: object.viewport,
          scissor: object.scissor,
          depthRange: object.depthRange,
          colorLayer: object.target instanceof ImageRenderTarget ? object.target.layer : 0,
          depthLayer: 0,
          colorMipmapLevel: 0,
          depthMipmapLevel: 0,
          near: object.near,
          far: object.far,
          projection: object.projectionMatrix,
          view: object.view,
          position,
          pipelineKeyBits,
          object,
          renderMask: object.renderMask
        })

        if (object.fog) {
          fogUniform.setFog(object, object.fog)
        }

        views.push(cameraView)
        return true
      })
    }
  }
}

/**
 * @param {Camera} camera
 * @returns {bigint}
 */
function getCameraPipelineKeyBits(camera) {
  switch (camera.lightingMode) {
    case CameraLightingMode.Forward:
      return CameraViewPipelineKey.Forward
    case CameraLightingMode.ForwardPlus:
      return CameraViewPipelineKey.ForwardPlus
    default:
      throw new Error(`Unsupported camera lighting mode: ${camera.lightingMode}`)
  }
}

/**
 * @param {PrePassTextures} prePassTextures
 * @param {Camera} camera
 * @param {Texture2DPool} targetPool
 * @param {Vector2} viewportSize
 * @returns {void}
 */
function setPrePassTextures(prePassTextures, camera, targetPool, viewportSize) {
  const renderTarget = camera.target

  assert(renderTarget, "Camera render target missing")

  const renderNormals = (camera.prepasses & CameraPrepasses.Normal) !== 0 || Boolean(camera.ambientOcclusion)
  const renderDepth = (camera.prepasses & CameraPrepasses.Depth) !== 0 || renderNormals || Boolean(camera.ambientOcclusion)
  const prePassTexture = prePassTextures.getOrSet(camera)

  if (renderDepth) {
    prePassTexture.depth = updatePrePassTexture(
      targetPool,
      prePassTexture.depth,
      {
        width: viewportSize.x,
        height: viewportSize.y,
        depth: 1,
        format: TextureFormat.Depth24Plus
      }
    )
  } else if (prePassTexture.depth) {
    targetPool.recycle(prePassTexture.depth)
    prePassTexture.depth = undefined
  }

    if (renderNormals) {
      prePassTexture.normal = updatePrePassTexture(
        targetPool,
        prePassTexture.normal,
        {
          width: viewportSize.x,
          height: viewportSize.y,
          depth: 1,
          format: TextureFormat.RG16Float
        }
      )
    } else if (prePassTexture.normal) {
      targetPool.recycle(prePassTexture.normal)
    prePassTexture.normal = undefined
  }
}

/**
 * @param {Texture2DPool} targetPool
 * @param {import("../../../texture/index.js").Texture | undefined} current
 * @param {import("../../../texture/index.js").TextureSettings} descriptor
 * @returns {import("../../../texture/index.js").Texture}
 */
function updatePrePassTexture(targetPool, current, descriptor) {
  if (current && textureMatchesDescriptor(current, descriptor)) {
    return current
  }

  const nextTexture = targetPool.get(descriptor)

  if (current) {
    targetPool.recycle(current)
  }

  return nextTexture
}

/**
 * @param {import("../../../texture/index.js").Texture} texture
 * @param {import("../../../texture/index.js").TextureSettings} descriptor
 * @returns {boolean}
 */
function textureMatchesDescriptor(texture, descriptor) {
  return (
    texture.width === descriptor.width &&
    texture.height === descriptor.height &&
    texture.depth === descriptor.depth &&
    texture.format === descriptor.format
  )
}
