import { ViewBindGroup } from "../../../renderer/resources/viewbindgroup.js"
import { AmbientLightUniformBuffer } from "./lightuniformbuffers.js"

export const LightViewBindings = {
  ambientLight: ViewBindGroup.uniform(7, "AmbientLightBlock", AmbientLightUniformBuffer.BlockSize, true),
  directionalLights: ViewBindGroup.uniform(8, "DirectionalLightBlock"),
  pointLights: ViewBindGroup.uniform(9, "PointLightBlock"),
  spotLights: ViewBindGroup.uniform(10, "SpotLightBlock")
}
