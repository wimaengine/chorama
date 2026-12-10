struct BasicMaterial {
  color: vec4f,
  alpha_cutoff: f32,
}

@group(1) @binding(0) var<uniform> material: BasicMaterial;
@if(VERTEX_UVS) @group(1) @binding(1) var mainTexture: texture_2d<f32>;
@if(VERTEX_UVS) @group(1) @binding(2) var mainTexture_sampler: sampler;

@fragment
fn main(
  @if(VERTEX_UVS) @location(2) v_uv: vec2f,
  @if(VERTEX_COLORS) @location(1) v_color: vec4f,
) -> @location(0) vec4f {
  var base_color = material.color.rgb;
  var opacity = material.color.a;
  @if(VERTEX_COLORS) {
    base_color *= v_color.rgb;
    opacity *= v_color.a;
  }
  @if(VERTEX_UVS) {
    let sample_color = textureSample(mainTexture, mainTexture_sampler, v_uv);
    base_color *= sample_color.rgb;
    opacity *= sample_color.a;
  }
  @if(ALPHA_MASK_MODE) {
    if (opacity < material.alpha_cutoff) { discard; }
  }
  var output_opacity = 1.0;
  @if(ALPHA_TRANSPARENT_MODE) { output_opacity = opacity; }
  return vec4f(base_color, output_opacity);
}
