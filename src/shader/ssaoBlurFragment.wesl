import package::core::math::linearize_depth;
import package::bindings::view::camera;

@group(0) @binding(1) var aoTexture: texture_2d<f32>;
@group(0) @binding(2) var aoTexture_sampler: sampler;
@group(0) @binding(3) var depthTexture: texture_2d<f32>;
@group(0) @binding(4) var depthTexture_sampler: sampler;

const BLUR_RADIUS: i32 = 2;

@fragment
fn main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let dimensions = vec2f(textureDimensions(aoTexture));
  let texel = vec2f(1.0) / dimensions;
  let safe_uv = clamp(uv, texel * 0.5, vec2f(1.0) - texel * 0.5);
  let center_depth = textureSample(depthTexture, depthTexture_sampler, safe_uv).r;
  let center_view_depth = linearize_depth(center_depth, camera.near, camera.far);
  let kernel = array<f32, 5>(1.0, 4.0, 6.0, 4.0, 1.0);
  var ao_sum = 0.0;
  var weight_sum = 0.0;

  for (var y = -BLUR_RADIUS; y <= BLUR_RADIUS; y += 1) {
    for (var x = -BLUR_RADIUS; x <= BLUR_RADIUS; x += 1) {
      let offset = vec2f(f32(x), f32(y));
      let sample_uv = clamp(safe_uv + offset * texel, texel * 0.5, vec2f(1.0) - texel * 0.5);
      let sample_depth = textureSample(depthTexture, depthTexture_sampler, sample_uv).r;
      let sample_view_depth = linearize_depth(sample_depth, camera.near, camera.far);
      let relative_depth_difference = abs(sample_view_depth - center_view_depth) / max(center_view_depth, 0.001);
      let depth_weight = exp(-relative_depth_difference * 80.0);
      let spatial_weight = kernel[u32(x + BLUR_RADIUS)] * kernel[u32(y + BLUR_RADIUS)];
      let weight = spatial_weight * depth_weight;
      let ao = textureSample(aoTexture, aoTexture_sampler, sample_uv).r;
      ao_sum += ao * weight;
      weight_sum += weight;
    }
  }

  let filtered_ao = ao_sum / max(weight_sum, 0.0001);
  return vec4f(filtered_ao, filtered_ao, filtered_ao, 1.0);
}
