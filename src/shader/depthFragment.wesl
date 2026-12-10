import chorama::core::math::linearize_depth;

struct CameraParams {
  near: f32,
  far: f32,
}

@group(1) @binding(0) var<uniform> camera: CameraParams;
@group(1) @binding(1) var depth_texture: texture_2d<f32>;
@group(1) @binding(2) var depth_texture_sampler: sampler;

@fragment
fn main(
  @if(VERTEX_UVS) @location(2) v_uv: vec2f,
) -> @location(0) vec4f {
  @if(VERTEX_UVS) {
    let sample_depth = textureSample(depth_texture, depth_texture_sampler, v_uv).r / 1.0;
    let linear_depth = linearize_depth(sample_depth, camera.near, camera.far) / camera.far;
    return vec4f(vec3f(linear_depth), 1.0);
  }
  @if(!VERTEX_UVS) {
    return vec4f(1.0, 0.0, 0.0, 1.0);
  }
}
