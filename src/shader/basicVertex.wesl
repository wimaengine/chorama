import chorama::core::camera::Camera;
import chorama::core::math::map_to_index_2d;
import chorama::core::mesh::{MeshInstance, get_skin_bone, get_morph_weight};

@group(0) @binding(0) var<uniform> camera: Camera;
@group(2) @binding(0) var<uniform> mesh_instance: MeshInstance;
@if(SKINNED) @group(0) @binding(5) var bone_transforms: texture_2d_array<f32>;
@if(SKINNED) @group(0) @binding(6) var bone_transforms_sampler: sampler;
@if(MORPH_TARGETS) @group(3) @binding(0) var morph_targets: texture_2d_array<f32>;
@if(MORPH_TARGETS) @group(3) @binding(1) var morph_targets_sampler: sampler;

struct VertexOutput {
  @builtin(position) position: vec4f,
  @location(0) v_position: vec3f,
  @if(VERTEX_COLORS) @location(1) v_color: vec4f,
  @if(VERTEX_UVS) @location(2) v_uv: vec2f,
  @if(VERTEX_UVB) @location(3) v_uvb: vec2f,
  @if(VERTEX_NORMALS) @location(4) v_normal: vec3f,
  @if(VERTEX_TANGENTS) @location(5) v_tangent: vec4f,
  @location(6) cam_direction: vec3f,
}

@vertex
fn main(
  @if(DIMENSION_2D) @location(8) position2d: vec2f,
  @if(!DIMENSION_2D) @location(0) position3d: vec3f,
  @if(VERTEX_UVS) @location(1) uv: vec2f,
  @if(VERTEX_UVB) @location(2) uvb: vec2f,
  @if(VERTEX_NORMALS) @location(3) normal: vec3f,
  @if(VERTEX_COLORS) @location(5) color: vec4f,
  @if(VERTEX_TANGENTS) @location(4) tangent: vec4f,
  @if(SKINNED) @location(7) joint_index: vec4u,
  @if(SKINNED) @location(6) joint_weight: vec4f,
  @builtin(vertex_index) vertex_index: u32,
) -> VertexOutput {
  var morphed_position = vec3f(0.0);
  @if(DIMENSION_2D) { morphed_position = vec3f(position2d, 0.0); }
  @if(!DIMENSION_2D) { morphed_position = position3d; }
  var morphed_normal = vec3f(0.0);
  var morphed_tangent = vec3f(0.0);
  @if(VERTEX_NORMALS) { morphed_normal = normal; }
  @if(VERTEX_TANGENTS) { morphed_tangent = tangent.xyz; }

  @if(MORPH_TARGETS) {
    let morph_target_count = min(mesh_instance.morph_target_count, 16u);
    let morph_width = textureDimensions(morph_targets).x;
    let morph_coord_2d = map_to_index_2d(vertex_index, morph_width);
    for (var morph_target_index = 0u; morph_target_index < morph_target_count; morph_target_index += 1u) {
      let morph_weight = get_morph_weight(mesh_instance, morph_target_index);
      if (morph_weight != 0.0) {
        let morph_layer = i32(morph_target_index * 3u);
        morphed_position += textureLoad(morph_targets, morph_coord_2d, morph_layer, 0).xyz * morph_weight;
        @if(VERTEX_NORMALS) { morphed_normal += textureLoad(morph_targets, morph_coord_2d, morph_layer + 1, 0).xyz * morph_weight; }
        @if(VERTEX_TANGENTS) { morphed_tangent += textureLoad(morph_targets, morph_coord_2d, morph_layer + 2, 0).xyz * morph_weight; }
      }
    }
    @if(VERTEX_NORMALS) { morphed_normal = normalize(morphed_normal); }
    @if(VERTEX_TANGENTS) { morphed_tangent = normalize(morphed_tangent); }
  }

  var normal_matrix = mat3x3f(mesh_instance.transform[0].xyz, mesh_instance.transform[1].xyz, mesh_instance.transform[2].xyz);
  var world_space_position = (mesh_instance.transform * vec4f(morphed_position, 1.0)).xyz;
  var bone_mat0 = mat4x4f(vec4f(1.0, 0.0, 0.0, 0.0), vec4f(0.0, 1.0, 0.0, 0.0), vec4f(0.0, 0.0, 1.0, 0.0), vec4f(0.0, 0.0, 0.0, 1.0));
  var bone_mat1 = mat4x4f(vec4f(1.0, 0.0, 0.0, 0.0), vec4f(0.0, 1.0, 0.0, 0.0), vec4f(0.0, 0.0, 1.0, 0.0), vec4f(0.0, 0.0, 0.0, 1.0));
  var bone_mat2 = mat4x4f(vec4f(1.0, 0.0, 0.0, 0.0), vec4f(0.0, 1.0, 0.0, 0.0), vec4f(0.0, 0.0, 1.0, 0.0), vec4f(0.0, 0.0, 0.0, 1.0));
  var bone_mat3 = mat4x4f(vec4f(1.0, 0.0, 0.0, 0.0), vec4f(0.0, 1.0, 0.0, 0.0), vec4f(0.0, 0.0, 1.0, 0.0), vec4f(0.0, 0.0, 0.0, 1.0));
  @if(SKINNED) {
    bone_mat0 = get_skin_bone(mesh_instance, joint_index.x, bone_transforms);
    bone_mat1 = get_skin_bone(mesh_instance, joint_index.y, bone_transforms);
    bone_mat2 = get_skin_bone(mesh_instance, joint_index.z, bone_transforms);
    bone_mat3 = get_skin_bone(mesh_instance, joint_index.w, bone_transforms);
    let skeleton_space_position = vec4f(morphed_position, 1.0);
    let skinned_position = bone_mat0 * skeleton_space_position * joint_weight.x + bone_mat1 * skeleton_space_position * joint_weight.y + bone_mat2 * skeleton_space_position * joint_weight.z + bone_mat3 * skeleton_space_position * joint_weight.w;
    world_space_position = (mesh_instance.transform * skinned_position).xyz;
  }

  var output: VertexOutput;
  output.v_position = world_space_position;
  @if(VERTEX_COLORS) { output.v_color = color; }
  @if(VERTEX_UVS) { output.v_uv = uv; }
  @if(VERTEX_UVB) { output.v_uvb = uvb; }
  @if(VERTEX_NORMALS && SKINNED) {
    let skeleton_space_normal = mat3x3f(bone_mat0[0].xyz, bone_mat0[1].xyz, bone_mat0[2].xyz) * morphed_normal * joint_weight.x + mat3x3f(bone_mat1[0].xyz, bone_mat1[1].xyz, bone_mat1[2].xyz) * morphed_normal * joint_weight.y + mat3x3f(bone_mat2[0].xyz, bone_mat2[1].xyz, bone_mat2[2].xyz) * morphed_normal * joint_weight.z + mat3x3f(bone_mat3[0].xyz, bone_mat3[1].xyz, bone_mat3[2].xyz) * morphed_normal * joint_weight.w;
    output.v_normal = normal_matrix * skeleton_space_normal;
  }
  @if(VERTEX_NORMALS && !SKINNED) { output.v_normal = normal_matrix * morphed_normal; }
  @if(VERTEX_TANGENTS && SKINNED) {
    let skeleton_space_tangent = mat3x3f(bone_mat0[0].xyz, bone_mat0[1].xyz, bone_mat0[2].xyz) * morphed_tangent * joint_weight.x + mat3x3f(bone_mat1[0].xyz, bone_mat1[1].xyz, bone_mat1[2].xyz) * morphed_tangent * joint_weight.y + mat3x3f(bone_mat2[0].xyz, bone_mat2[1].xyz, bone_mat2[2].xyz) * morphed_tangent * joint_weight.z + mat3x3f(bone_mat3[0].xyz, bone_mat3[1].xyz, bone_mat3[2].xyz) * morphed_tangent * joint_weight.w;
    output.v_tangent = vec4f(normal_matrix * skeleton_space_tangent, tangent.w);
  }
  @if(VERTEX_TANGENTS && !SKINNED) { output.v_tangent = vec4f(normal_matrix * morphed_tangent, tangent.w); }
  output.cam_direction = camera.cam_position - world_space_position;
  output.position = camera.projection * camera.view * vec4f(world_space_position, 1.0);
  return output;
}
