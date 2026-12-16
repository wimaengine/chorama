import { ViewBindGroup } from "../../../renderer/resources/viewbindgroup.js"
export const LightViewBindings = {
  lights: ViewBindGroup.uniform(7, "LightsBlock"),
  clusterItems: ViewBindGroup.texture(9, "cluster_items_data", "2d"),
  clusterHeaders: ViewBindGroup.uniform(10, "ClusterHeaders"),
  clusterItemIndices: ViewBindGroup.texture(18, "cluster_item_indices", "2d")
}
