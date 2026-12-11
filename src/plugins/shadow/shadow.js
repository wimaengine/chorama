import { Plugin, SortViewsNode, PrepareMeshInstanceBindGroupsNode, WebGLRenderer } from "../../renderer/index.js";
import {
  ShadowCasterUniformBuffer,
  ShadowMap,
  ShadowPipelines
} from "./resources/index.js";
import { ShadowOccluderNode, ShadowOpaquePassNode, ShadowViewNode } from "./nodes/index.js";
import { CameraOpaquePass3DNode } from "../camera/index.js";
import { CameraViewNode, PrepareCameraViewBindGroupsNode } from "../camera/index.js";
import { BoneTextureResource } from "../meshmaterial/resources/index.js";
import { PrepareMaterialBindGroupsNode } from "../meshmaterial/nodes/index.js";

/** @import { ShadowMapOptions } from "./resources/ShadowMap.js" */

export class ShadowPlugin extends Plugin {
  /** @param {ShadowMapOptions} [options] */
  constructor(options = {}) {
    super()
    this.options = options
  }

  /**
   * @override
   * @param {WebGLRenderer} renderer
   * @param {import("../../core/index.js").WebGLRenderDevice} renderDevice
   */
  init(renderer, renderDevice) {
    const shadowCasterUniform = new ShadowCasterUniformBuffer(renderDevice)

    renderer.setResource(shadowCasterUniform)
    renderer.setResource(new ShadowMap(renderDevice, this.options))
    renderer.setResource(new ShadowPipelines())
    if (!renderer.getResource(BoneTextureResource)) {
      renderer.setResource(new BoneTextureResource(renderDevice.limits))
    }
    renderer.defines.set('MAX_SHADOW_CASTERS', shadowCasterUniform.capacity)
    renderer.defines.set('SHADOWS', true)

    renderer.renderGraph
      .addNode(ShadowViewNode.name, new ShadowViewNode())
      .addNode(ShadowOccluderNode.name, new ShadowOccluderNode())
      .addNode(ShadowOpaquePassNode.name, new ShadowOpaquePassNode())
      .addDependency(CameraViewNode.name, ShadowViewNode.name)
      .addDependency(ShadowViewNode.name, ShadowOccluderNode.name)
      .addDependency(ShadowViewNode.name, SortViewsNode.name)
      .addDependency(PrepareCameraViewBindGroupsNode.name, ShadowOccluderNode.name)
      .addDependency(PrepareMaterialBindGroupsNode.name, ShadowOccluderNode.name)
      .addDependency(SortViewsNode.name, PrepareMeshInstanceBindGroupsNode.name)
      .addDependency(ShadowOccluderNode.name, PrepareMeshInstanceBindGroupsNode.name)
      .addDependency(PrepareMeshInstanceBindGroupsNode.name, ShadowOpaquePassNode.name)
      .addDependency(ShadowOpaquePassNode.name, CameraOpaquePass3DNode.name)
    
  }
}
