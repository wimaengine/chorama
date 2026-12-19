import { Camera, HBAO } from "../../../objects/index.js"
import { Views, ViewBindGroups } from "../../../renderer/index.js"
import { ViewUniformBuffer } from "../../../renderer/resources/index.js"
import { assert } from "../../../utils/index.js"
import { SSAOPipeline, SSAOSettingsBuffers, SSAOTextures } from "../resources/index.js"
import { Texture2DPool } from "../RenderTarget2DPool.js"
import { PrePassTextures } from "../resources/prepasstextures.js"
import { ViewBindings } from "../../../renderer/resources/viewbindings.js"

export class SSAONode {
  /** @param {import("../../../renderer/graph/index.js").RenderGraphContext} context */
  execute(context) {
    const { renderer, renderDevice } = context
    const views = renderer.getResource(Views)
    const targets = renderer.getResource(SSAOTextures)
    const settingsBuffers = renderer.getResource(SSAOSettingsBuffers)
    const pool = renderer.getResource(Texture2DPool)
    const pipelineState = renderer.getResource(SSAOPipeline)
    const viewUniforms = renderer.getResource(ViewUniformBuffer)
    const viewBindGroups = renderer.getResource(ViewBindGroups)
    assert(views, "Views resource missing")
    assert(targets, "SSAOTextures resource missing")
    assert(settingsBuffers, "SSAOSettingsBuffers resource missing")
    assert(pool, "Texture2DPool resource missing")
    assert(pipelineState, "SSAOPipeline resource missing")
    assert(viewUniforms, "ViewUniformBuffer resource missing")
    assert(viewBindGroups, "ViewBindGroups resource missing")
    const ssaoPipeline = renderer.caches.getRenderPipeline(pipelineState.ssaoPipelineId)
    const hbaoPipeline = renderer.caches.getRenderPipeline(pipelineState.hbaoPipelineId)
    const blurPipeline = renderer.caches.getRenderPipeline(pipelineState.blurPipelineId)
    const cameraBuffer = renderer.caches.getUniformBuffer(renderDevice, viewUniforms.buffer)
    if ((!ssaoPipeline && !hbaoPipeline) || !blurPipeline) return
    const commandEncoder = renderDevice.createCommandEncoder()
    const actualViews = views.items()
    const cameras = new Set()
    for (const view of actualViews) {
      if (view?.object instanceof Camera) cameras.add(view.object)
    }
    targets.retain(cameras, pool)

    for (let i = 0; i < actualViews.length; i++) {
      const view = /** @type {import("../../../renderer/index.js").View} */ (actualViews[i])
      if (!(view.object instanceof Camera) || !view.object.ambientOcclusion) continue
      if (view.opaque3D.getMeshItems(view).length === 0) continue
      const camera = view.object
      const ambientOcclusion = camera.ambientOcclusion
      if (!ambientOcclusion) continue
      const pipeline = ambientOcclusion instanceof HBAO ? hbaoPipeline : ssaoPipeline
      if (!pipeline) continue
      const prepass = renderer.getResource(PrePassTextures)
      const depthSource = prepass?.get(camera)?.depth
      const normalSource = prepass?.get(camera)?.normal
      if (!depthSource || !normalSource || !view.depthTexture) continue
      const scale = Math.max(0.25, Math.min(1, ambientOcclusion.resolutionScale))
      const width = Math.max(1, Math.round(view.depthTexture.width * scale))
      const height = Math.max(1, Math.round(view.depthTexture.height * scale))
      const aoTarget = targets.getOrSet(camera, width, height, pool)
      const depthTexture = renderer.caches.getTexture(renderDevice, depthSource)
      const normalTexture = renderer.caches.getTexture(renderDevice, normalSource)
      const rawTexture = renderer.caches.getTexture(renderDevice, aoTarget.raw)
      const filteredTexture = renderer.caches.getTexture(renderDevice, aoTarget.filtered)
      const sampler = renderer.caches.getSampler(renderDevice, renderer.defaults.textureNearestSampler)
      const settingsBuffer = settingsBuffers.getOrSet(camera)
      const settingsData = new ArrayBuffer(16)
      const settingsView = new DataView(settingsData)
      settingsView.setFloat32(0, ambientOcclusion.radius, true)
      settingsView.setFloat32(4, ambientOcclusion.intensity, true)
      settingsBuffer.data = settingsData
      const settingsGPUBuffer = renderer.caches.getUniformBuffer(renderDevice, settingsBuffer)
      const bindGroup = renderDevice.createBindGroup({
        label: "SSAOBindGroup",
        layout: pipelineState.bindGroupLayout,
        entries: [
          { binding: 0, resource: { buffer: cameraBuffer, size: pipelineState.cameraBindingSize } },
          { binding: 1, resource: { view: depthTexture.view } },
          { binding: 2, resource: { sampler } },
          { binding: 3, resource: { view: normalTexture.view } },
          { binding: 4, resource: { sampler } },
          { binding: 5, resource: { buffer: settingsGPUBuffer, size: 16 } }
        ]
      })
      const pass = commandEncoder.beginRenderPass({
        colorAttachments: [{ view: rawTexture.view, loadOp: "clear", storeOp: "store", clearValue: [1, 1, 1, 1] }]
      })
      pass.setViewport(0, 0, width, height)
      pass.setPipeline(pipeline)
      pass.setBindGroup(0, bindGroup, [i * pipelineState.cameraBindingSize])
      pass.draw(3)
      pass.end()

      const blurBindGroup = renderDevice.createBindGroup({
        label: "SSAOBlurBindGroup",
        layout: pipelineState.blurBindGroupLayout,
        entries: [
          { binding: 0, resource: { buffer: cameraBuffer, size: pipelineState.cameraBindingSize } },
          { binding: 1, resource: { view: rawTexture.view } },
          { binding: 2, resource: { sampler } },
          { binding: 3, resource: { view: depthTexture.view } },
          { binding: 4, resource: { sampler } }
        ]
      })
      const blurPass = commandEncoder.beginRenderPass({
        colorAttachments: [{ view: filteredTexture.view, loadOp: "clear", storeOp: "store", clearValue: [1, 1, 1, 1] }]
      })
      blurPass.setViewport(0, 0, width, height)
      blurPass.setPipeline(blurPipeline)
      blurPass.setBindGroup(0, blurBindGroup, [i * pipelineState.cameraBindingSize])
      blurPass.draw(3)
      blurPass.end()

      const state = viewBindGroups.getOrSet(renderDevice, camera)
      state.setOrReplace(ViewBindings.ambientOcclusion.texture, aoTarget.filtered)
      state.setOrReplace(ViewBindings.ambientOcclusion.sampler, renderer.defaults.textureSampler)
    }
  }
}
