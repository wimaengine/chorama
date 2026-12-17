@group(0) @binding(1) var mainTexture: texture_2d<f32>;
@group(0) @binding(2) var mainTexture_sampler: sampler;

@fragment
fn main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let occlusion = textureSample(mainTexture, mainTexture_sampler, uv).r;
  return vec4f(vec3f(occlusion), 1.0);
}
