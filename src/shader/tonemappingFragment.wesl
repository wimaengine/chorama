import chorama::core::color::{color_grade, quick_linear_to_sRGB};
import chorama::core::tonemap::{reinhard_tonemapping, hable_tonemapping, aces_filmic_tonemapping, agx_tonemapping, khronos_pbr_neutral_tonemapping};

struct TonemappingBlock {
  exposure: f32,
  saturation: f32,
  contrast_amount: f32,
  brightness: f32,
}

@group(0) @binding(0) var<uniform> tonemapping: TonemappingBlock;
@group(0) @binding(1) var mainTexture: texture_2d<f32>;
@group(0) @binding(2) var mainTexture_sampler: sampler;
@group(0) @binding(3) var gradingLUT: texture_3d<f32>;
@group(0) @binding(4) var gradingLUT_sampler: sampler;

fn sample_color_lut(input_color: vec3f) -> vec3f {
  let color = clamp(input_color, vec3f(0.0), vec3f(1.0));
  let lut_size = vec3f(textureDimensions(gradingLUT));
  let scale = (lut_size - vec3f(1.0)) / lut_size;
  let offset = vec3f(0.5) / lut_size;
  return textureSample(gradingLUT, gradingLUT_sampler, color * scale + offset).rgb;
}

@fragment
fn main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let source_color = textureSample(mainTexture, mainTexture_sampler, uv);
  var mapped_color = source_color.rgb * tonemapping.exposure;
  @if(REINHARD_TONEMAP) { mapped_color = reinhard_tonemapping(mapped_color); }
  @if(HABLE_TONEMAP) { mapped_color = hable_tonemapping(mapped_color); }
  @if(ACES_FILMIC_TONEMAP) { mapped_color = aces_filmic_tonemapping(mapped_color); }
  @if(AGX_TONEMAP) { mapped_color = agx_tonemapping(mapped_color); }
  @if(KHRONOS_PBR_NEUTRAL_TONEMAP) { mapped_color = khronos_pbr_neutral_tonemapping(mapped_color); }
  mapped_color = color_grade(mapped_color, tonemapping.saturation, tonemapping.contrast_amount, tonemapping.brightness);
  mapped_color = sample_color_lut(mapped_color);
  mapped_color = quick_linear_to_sRGB(mapped_color);
  return vec4f(mapped_color, source_color.a);
}
