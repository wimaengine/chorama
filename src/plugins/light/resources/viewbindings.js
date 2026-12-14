import { ViewBindGroup } from "../../../renderer/resources/viewbindgroup.js"
import {
  AmbientLightUniformBuffer,
} from "./lightuniformbuffers/index.js"

export const LightViewBindings = {
  ambientLight: ViewBindGroup.uniform(7, "AmbientLightBlock", AmbientLightUniformBuffer.BlockSize, true),
  directionalLights: ViewBindGroup.uniform(8, "DirectionalLightBlock"),
  clusterItems: ViewBindGroup.texture(9, "cluster_items_data", "2d"),
  clusterHeaders: ViewBindGroup.uniform(10, "ClusterHeaders"),
  clusterItemIndices: ViewBindGroup.uniform(18, "ClusterItemIndices")
}
