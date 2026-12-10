import package::core::texture::get_value_from_texture;

struct MeshInstance {
  transform: mat4x4f,
  skin_index: u32,
  bone_count: u32,
  morph_target_count: u32,
  morph_weights: array<vec4f, 4>,
}

fn get_skin_bone(mesh_instance: MeshInstance, joint_index: u32, bone_transforms: texture_2d_array<f32>) -> mat4x4f {
  if (mesh_instance.bone_count == 0u) {
    return mat4x4f(vec4f(1.0, 0.0, 0.0, 0.0), vec4f(0.0, 1.0, 0.0, 0.0), vec4f(0.0, 0.0, 1.0, 0.0), vec4f(0.0, 0.0, 0.0, 1.0));
  }
  let resolved_joint = min(joint_index, mesh_instance.bone_count - 1u);
  return get_value_from_texture(mesh_instance.skin_index + resolved_joint, bone_transforms);
}

fn get_morph_weight(mesh_instance: MeshInstance, morph_target_index: u32) -> f32 {
  if (morph_target_index >= mesh_instance.morph_target_count) {
    return 0.0;
  }
  let weight_vector_index = morph_target_index / 4u;
  let weight_component_index = morph_target_index % 4u;
  let weights = mesh_instance.morph_weights[weight_vector_index];
  if (weight_component_index == 0u) { return weights.x; }
  if (weight_component_index == 1u) { return weights.y; }
  if (weight_component_index == 2u) { return weights.z; }
  return weights.w;
}
