import chorama::core::texture::octahedral_encode;

struct PhongMaterial {
  color: vec4f,
  specularShininess: f32,
  specularStrength: f32,
  alpha_cutoff: f32,
}

@group(1) @binding(0) var<uniform> material: PhongMaterial;
@if(VERTEX_UVS) @group(1) @binding(1) var mainTexture: texture_2d<f32>;
@if(VERTEX_UVS) @group(1) @binding(2) var mainTexture_sampler: sampler;

fn calculate_geometric_normal(position: vec3f) -> vec3f {
  return normalize(cross(dpdx(position), dpdy(position)));
}

@if(NORMAL_PASS) @fragment
fn main(
  @location(0) v_position: vec3f,
  @if(VERTEX_NORMALS) @location(4) v_normal: vec3f,
  @if(VERTEX_COLORS) @location(1) v_color: vec4f,
  @if(VERTEX_UVS) @location(2) v_uv: vec2f,
) -> @location(0) vec4f {
  @if(ALPHA_MASK_MODE) {
    var opacity = material.color.a;
    @if(VERTEX_COLORS) { opacity *= v_color.a; }
    @if(VERTEX_UVS) { opacity *= textureSample(mainTexture, mainTexture_sampler, v_uv).a; }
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
) {
  @if(ALPHA_MASK_MODE) {
    var opacity = material.color.a;
    @if(VERTEX_COLORS) { opacity *= v_color.a; }
    @if(VERTEX_UVS) { opacity *= textureSample(mainTexture, mainTexture_sampler, v_uv).a; }
    if (opacity < material.alpha_cutoff) { discard; }
  }
}
