import chorama::bindings::material::{mainTexture, mainTexture_sampler, normal_texture, normal_texture_sampler, metallic_texture, metallic_texture_sampler, roughness_texture, roughness_texture_sampler, transmission_texture, transmission_texture_sampler, thickness_texture, thickness_texture_sampler, clearcoat_texture, clearcoat_texture_sampler, clearcoat_roughness_texture, clearcoat_roughness_texture_sampler, clearcoat_normal_texture, clearcoat_normal_texture_sampler, sheen_color_texture, sheen_color_texture_sampler, sheen_roughness_texture, sheen_roughness_texture_sampler, occlusion_texture, occlusion_texture_sampler, emissive_texture, emissive_texture_sampler, anisotropy_texture, anisotropy_texture_sampler, height_texture, height_texture_sampler};
import chorama::core::texture::octahedral_encode;

struct StandardMaterial {
  color: vec4f,
  metallic: f32,
  roughness: f32,
  ambient_occlusion_strength: f32,
  emissive_color: vec3f,
  emissive_intensity: f32,
  reflection_strength: f32,
  transmission: f32,
  thickness: f32,
  ior: f32,
  uv_channels: i32,
  alpha_cutoff: f32,
  clearcoat_factor: f32,
  clearcoat_roughness_factor: f32,
  clearcoat_normal_scale: f32,
  anisotropy_strength: f32,
  anisotropy_rotation: f32,
  parallax_scale: f32,
  sheen_color_factor: vec4f,
  main_texture_transform: mat2x3f,
  normal_texture_transform: mat2x3f,
  metallic_texture_transform: mat2x3f,
  roughness_texture_transform: mat2x3f,
  occlusion_texture_transform: mat2x3f,
  emissive_texture_transform: mat2x3f,
  transmission_texture_transform: mat2x3f,
  thickness_texture_transform: mat2x3f,
  clearcoat_texture_transform: mat2x3f,
  clearcoat_roughness_texture_transform: mat2x3f,
  clearcoat_normal_texture_transform: mat2x3f,
  sheen_color_texture_transform: mat2x3f,
  sheen_roughness_texture_transform: mat2x3f,
  anisotropy_texture_transform: mat2x3f,
  height_texture_transform: mat2x3f,
}

@group(1) @binding(0) var<uniform> material: StandardMaterial;

fn get_uv(channel_flag: i32, uv: vec2f, uvb: vec2f) -> vec2f {
  var selected_uv = vec2f(0.0);
  @if(VERTEX_UVS) { selected_uv = uv; }
  @if(!VERTEX_UVS && VERTEX_UVB) { selected_uv = uvb; }
  @if(VERTEX_UVB) {
    if ((material.uv_channels & channel_flag) != 0) {
      selected_uv = uvb;
    }
  }
  return vec3f(selected_uv, 1.0) * material.main_texture_transform;
}

fn calculate_geometric_normal(position: vec3f) -> vec3f {
  return normalize(cross(dpdx(position), dpdy(position)));
}

@if(NORMAL_PASS) @fragment
fn main(
  @location(0) v_position: vec3f,
  @if(VERTEX_NORMALS) @location(4) v_normal: vec3f,
  @if(VERTEX_COLORS) @location(1) v_color: vec4f,
  @if(VERTEX_UVS) @location(2) v_uv: vec2f,
  @if(VERTEX_UVB) @location(3) v_uvb: vec2f,
) -> @location(0) vec4f {
  var uv = vec2f(0.0);
  var uvb = vec2f(0.0);
  @if(VERTEX_UVS) { uv = v_uv; }
  @if(VERTEX_UVB) { uvb = v_uvb; }
  @if(ALPHA_MASK_MODE) {
    var opacity = material.color.a;
    @if(VERTEX_COLORS) { opacity *= v_color.a; }
    opacity *= textureSample(mainTexture, mainTexture_sampler, get_uv(1, uv, uvb)).a;
    if (opacity < material.alpha_cutoff) { discard; }
  }
  var normal = calculate_geometric_normal(v_position);
  @if(VERTEX_NORMALS) { normal = normalize(v_normal); }
  return vec4f(octahedral_encode(normal), 0.0, 1.0);
}

@if(!NORMAL_PASS) @fragment
fn main(
  @if(VERTEX_COLORS) @location(1) v_color: vec4f,
  @if(VERTEX_UVS) @location(2) v_uv: vec2f,
  @if(VERTEX_UVB) @location(3) v_uvb: vec2f,
) {
  var uv = vec2f(0.0);
  var uvb = vec2f(0.0);
  @if(VERTEX_UVS) { uv = v_uv; }
  @if(VERTEX_UVB) { uvb = v_uvb; }
  @if(ALPHA_MASK_MODE) {
    var opacity = material.color.a;
    @if(VERTEX_COLORS) { opacity *= v_color.a; }
    opacity *= textureSample(mainTexture, mainTexture_sampler, get_uv(1, uv, uvb)).a;
    if (opacity < material.alpha_cutoff) { discard; }
  }
}
