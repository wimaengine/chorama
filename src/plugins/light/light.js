import { Plugin, PrepareMeshInstanceBindGroupsNode, SortViewsNode, WebGLRenderer } from "../../renderer/index.js";
import {
  AmbientLightUniformBuffer,
  DirectionalLightUniformBuffer,
  ClusterItemsBuffer,
  ClusterHeadersUniformBuffer,
  ClusterItemIndicesUniformBuffer
} from "./resources/lightuniformbuffers/index.js";
import { LightNode } from "./nodes/index.js";
import { PrepareCameraViewBindGroupsNode } from "../camera/nodes/index.js";

export class LightPlugin extends Plugin {
  /**
   * @override
   * @param {WebGLRenderer} renderer
   * @param {import("../../core/index.js").WebGLRenderDevice} renderDevice
   */
  init(renderer, renderDevice) {
    const ambientLightUniformBuffer = new AmbientLightUniformBuffer()
    const directionalLightUniformBuffer = new DirectionalLightUniformBuffer(renderDevice)
    const clusterItemsBuffer = new ClusterItemsBuffer(renderDevice)
    const clusterHeadersUniformBuffer = new ClusterHeadersUniformBuffer(renderDevice)
    const clusterItemIndicesUniformBuffer = new ClusterItemIndicesUniformBuffer(renderDevice)

    renderer.defines
      .set("MAX_DIRECTIONAL_LIGHTS", directionalLightUniformBuffer.maxLights)
      .set("MAX_CLUSTER_RANGE_VECTORS", clusterHeadersUniformBuffer.maxVectors)
      .set("MAX_CLUSTER_ITEM_INDEX_VECTORS", clusterItemIndicesUniformBuffer.maxVectors)

    renderer.setResource(ambientLightUniformBuffer)
    renderer.setResource(directionalLightUniformBuffer)
    renderer.setResource(clusterItemsBuffer)
    renderer.setResource(clusterHeadersUniformBuffer)
    renderer.setResource(clusterItemIndicesUniformBuffer)

    renderer.renderGraph
      .addNode(LightNode.name, new LightNode())
      .addDependency(SortViewsNode.name, LightNode.name)
      .addDependency(LightNode.name, PrepareCameraViewBindGroupsNode.name)
      .addDependency(LightNode.name, PrepareMeshInstanceBindGroupsNode.name)
  }
}
