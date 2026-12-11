import { WebGLRenderDevice } from "../../core/index.js";
import { Plugin, PrepareMeshInstanceBindGroupsNode, WebGLRenderer } from "../../renderer/index.js";
import { CameraViewNode, PrepareCameraViewBindGroupsNode } from '../camera/index.js';
import { CameraPrePass3DNode } from "../camera/index.js";
import { MeshMaterial2DNode, MeshMaterial3DNode, PrepareMaterialBindGroupsNode } from './nodes/index.js';
import { BoneTextureResource, MaterialUniforms, MeshMaterialBindGroups, MeshMaterialPipelines, MeshMaterials, MorphTargetTextures } from './resources/index.js';

export class MeshMaterialPlugin extends Plugin {
  /**
   * @override
   * @param {WebGLRenderer} renderer
   * @param {WebGLRenderDevice} renderDevice
   */
  init(renderer, renderDevice) {
    renderer.setResource(new MeshMaterialPipelines())
    renderer.setResource(new MaterialUniforms())
    renderer.setResource(new MeshMaterials())
    renderer.setResource(new MeshMaterialBindGroups())
    if (!renderer.getResource(BoneTextureResource)) {
      renderer.setResource(new BoneTextureResource(renderDevice.limits))
    }
    renderer.setResource(new MorphTargetTextures(renderDevice.limits))
    renderer.renderGraph
      .addNode(MeshMaterial3DNode.name, new MeshMaterial3DNode())
      .addNode(MeshMaterial2DNode.name, new MeshMaterial2DNode())
      .addNode(PrepareMaterialBindGroupsNode.name, new PrepareMaterialBindGroupsNode())
      .addDependency(CameraViewNode.name, MeshMaterial3DNode.name)
      .addDependency(PrepareCameraViewBindGroupsNode.name, MeshMaterial3DNode.name)
      .addDependency(MeshMaterial3DNode.name, MeshMaterial2DNode.name)
      .addDependency(CameraViewNode.name, MeshMaterial2DNode.name)
      .addDependency(PrepareCameraViewBindGroupsNode.name, MeshMaterial2DNode.name)
      .addDependency(MeshMaterial3DNode.name, PrepareMaterialBindGroupsNode.name)
      .addDependency(MeshMaterial2DNode.name, PrepareMaterialBindGroupsNode.name)
      .addDependency(MeshMaterial3DNode.name, PrepareMeshInstanceBindGroupsNode.name)
      .addDependency(MeshMaterial2DNode.name, PrepareMeshInstanceBindGroupsNode.name)
      .addDependency(PrepareMaterialBindGroupsNode.name, CameraPrePass3DNode.name)
  }
}
