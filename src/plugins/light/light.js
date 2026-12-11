import { Plugin, PrepareMeshInstanceBindGroupsNode, WebGLRenderer } from "../../renderer/index.js";
import { SortViewsNode } from "../../renderer/graph/index.js";
import {
  AmbientLightUniformBuffer,
  DirectionalLightUniformBuffer,
  MAX_DIRECTIONAL_LIGHTS,
  MAX_POINT_LIGHTS,
  MAX_SPOT_LIGHTS,
  PointLightUniformBuffer,
  SpotLightUniformBuffer
} from "./resources/index.js";
import { LightNode } from "./nodes/index.js";

export class LightPlugin extends Plugin {
  /**
   * @override
   * @param {WebGLRenderer} renderer
   */
  init(renderer) {
    renderer.defines
      .set("MAX_DIRECTIONAL_LIGHTS", MAX_DIRECTIONAL_LIGHTS)
      .set("MAX_POINT_LIGHTS", MAX_POINT_LIGHTS)
      .set("MAX_SPOT_LIGHTS", MAX_SPOT_LIGHTS)

    renderer.setResource(new AmbientLightUniformBuffer())
    renderer.setResource(new DirectionalLightUniformBuffer())
    renderer.setResource(new PointLightUniformBuffer())
    renderer.setResource(new SpotLightUniformBuffer())

    renderer.renderGraph
      .addNode(LightNode.name, new LightNode())
      .addDependency(SortViewsNode.name, LightNode.name)
      .addDependency(LightNode.name, PrepareMeshInstanceBindGroupsNode.name)
  }
}
