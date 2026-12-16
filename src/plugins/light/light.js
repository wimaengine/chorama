import { Plugin, PrepareMeshInstanceBindGroupsNode, SortViewsNode, WebGLRenderer } from "../../renderer/index.js";
import {
  LightUniformBuffer,
  ClusterItemsBuffer,
  ClusterHeadersUniformBuffer,
  ClusterItemIndicesBuffer
} from "./resources/lightuniformbuffers/index.js";
import { ClusterGrid } from "./resources/clustergrid.js";
import { LightNode } from "./nodes/index.js";
import { PrepareCameraViewBindGroupsNode } from "../camera/nodes/index.js";

export class LightPlugin extends Plugin {
  /**
   * @override
   * @param {WebGLRenderer} renderer
   * @param {import("../../core/index.js").WebGLRenderDevice} renderDevice
   */
  init(renderer, renderDevice) {
    const lightUniformBuffer = new LightUniformBuffer(renderDevice)
    const clusterItemsBuffer = new ClusterItemsBuffer(renderDevice)
    const clusterHeadersUniformBuffer = new ClusterHeadersUniformBuffer(renderDevice)
    const clusterItemIndicesBuffer = new ClusterItemIndicesBuffer()
    const clusterGrid = new ClusterGrid()

    renderer.defines
      .set("MAX_LIGHTS", lightUniformBuffer.maxLights)
      .set("MAX_CLUSTER_RANGE_VECTORS", clusterHeadersUniformBuffer.maxVectors)

    renderer.setResource(lightUniformBuffer)
    renderer.setResource(clusterItemsBuffer)
    renderer.setResource(clusterHeadersUniformBuffer)
    renderer.setResource(clusterItemIndicesBuffer)
    renderer.setResource(clusterGrid)

    renderer.renderGraph
      .addNode(new LightNode())
      .addDependency(SortViewsNode.name, LightNode.name)
      .addDependency(LightNode.name, PrepareCameraViewBindGroupsNode.name)
      .addDependency(LightNode.name, PrepareMeshInstanceBindGroupsNode.name)
  }
}
