import constants::BLUR_TAPS;

const BLUR_RADIUS = (BLUR_TAPS - 1u) / 2u;

@group(0) @binding(1) var mainTexture: texture_2d<f32>;
@group(0) @binding(2) var mainTexture_sampler: sampler;

fn gaussian_weight(sample_offset: f32) -> f32 {
  let radius = max(f32(BLUR_RADIUS), 1.0);
  let sigma = max(radius * 0.5, 1.0);
  let variance = 2.0 * sigma * sigma;
  return exp(-(sample_offset * sample_offset) / variance);
}

fn gaussian_blur(uv: vec2f, direction: vec2f) -> vec3f {
  let texel = direction / vec2f(textureDimensions(mainTexture));
  var color = vec3f(0.0);
  var weight_sum = 0.0;
  let center_weight = gaussian_weight(0.0);
  color += textureSample(mainTexture, mainTexture_sampler, uv).rgb * center_weight;
  weight_sum += center_weight;
  for (var i = 1u; i <= BLUR_RADIUS; i += 1u) {
    let weight = gaussian_weight(f32(i));
    let offset = texel * f32(i);
    color += textureSample(mainTexture, mainTexture_sampler, uv + offset).rgb * weight;
    color += textureSample(mainTexture, mainTexture_sampler, uv - offset).rgb * weight;
    weight_sum += weight * 2.0;
  }
  return color / max(weight_sum, 1e-5);
}

@fragment
fn main(@location(0) uv: vec2f) -> @location(0) vec4f {
  @if(HORIZONTAL_BLUR) { return vec4f(gaussian_blur(uv, vec2f(1.0, 0.0)), 1.0); }
  @if(VERTICAL_BLUR) { return vec4f(gaussian_blur(uv, vec2f(0.0, 1.0)), 1.0); }
  return vec4f(0.0, 0.0, 0.0, 1.0);
}
