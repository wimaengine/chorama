import package::core::camera::Camera;
import package::core::math::linearize_depth;

// Sample raw depth through the WebGL sampler2D path, as in the fog shader.
@group(0) @binding(0) var depthTexture: texture_2d<f32>;
@group(0) @binding(1) var depthTexture_sampler: sampler;
@group(0) @binding(2) var<uniform> camera: Camera;

@fragment
fn main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let sample_depth = textureSample(depthTexture, depthTexture_sampler, uv).r;
  let linear_depth = linearize_depth(sample_depth, camera.near, camera.far) / camera.far;
  return vec4f(vec3f(linear_depth), 1.0);
}
