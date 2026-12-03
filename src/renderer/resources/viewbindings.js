import { View } from "../core/index.js"
import { ViewBindGroup } from "./viewbindgroup.js"

export const ViewBindings = {
  camera: ViewBindGroup.uniform(0, "CameraBlock", View.BlockSize, true),
  environmentMap: {
    diffuseTexture: ViewBindGroup.texture(1, "diffuse_environment", "cube"),
    diffuseSampler: ViewBindGroup.sampler(2, "diffuse_environment"),
    specularTexture: ViewBindGroup.texture(3, "specular_environment", "cube"),
    specularSampler: ViewBindGroup.sampler(4, "specular_environment")
  },
  boneTransforms: {
    texture: ViewBindGroup.texture(5, "bone_transforms", "2d-array"),
    sampler: ViewBindGroup.sampler(6, "bone_transforms")
  },
  depthPrePass: {
    texture: ViewBindGroup.texture(12, "pre_pass_depth", "2d"),
    sampler: ViewBindGroup.sampler(13, "pre_pass_depth")
  },
  normalPrePass: {
    texture: ViewBindGroup.texture(14, "pre_pass_normal", "2d"),
    sampler: ViewBindGroup.sampler(15, "pre_pass_normal")
  }
}
