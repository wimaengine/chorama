import { Plugin, WebGLRenderer } from "../../renderer/index.js"
import { CanvasBlitNode, TonemappingNode } from "../camera/nodes/index.js"
import { ViewDebugNode } from "./nodes/index.js"
import { ViewDebugOutput, ViewDebugPipeline } from "./resources/index.js"

export class ViewDebugPlugin extends Plugin {
  /**
   * @override
   * @param {WebGLRenderer} renderer
   * @param {import("../../core/index.js").WebGLRenderDevice} renderDevice
   */
  init(renderer, renderDevice) {
    renderer.setResource(new ViewDebugOutput())
    renderer.setResource(new ViewDebugPipeline(renderer, renderDevice))
    renderer.renderGraph
      .addNode(ViewDebugNode.name, new ViewDebugNode())
      .addDependency(TonemappingNode.name, ViewDebugNode.name)
      .addDependency(ViewDebugNode.name, CanvasBlitNode.name)
  }
}
