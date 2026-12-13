import { Plugin, PrepareMeshInstanceBindGroupsNode, SortViewsNode, WebGLRenderer } from "../../renderer/index.js";
import {
  AmbientLightUniformBuffer,
  DirectionalLightUniformBuffer,
  ClusterItemsBuffer
} from "./resources/index.js";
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

    renderer.defines
      .set("MAX_DIRECTIONAL_LIGHTS", directionalLightUniformBuffer.maxLights)

    renderer.setResource(ambientLightUniformBuffer)
    renderer.setResource(directionalLightUniformBuffer)
    renderer.setResource(clusterItemsBuffer)

    renderer.renderGraph
      .addNode(LightNode.name, new LightNode())
      .addDependency(SortViewsNode.name, LightNode.name)
      .addDependency(LightNode.name, PrepareCameraViewBindGroupsNode.name)
      .addDependency(LightNode.name, PrepareMeshInstanceBindGroupsNode.name)
  }
}
