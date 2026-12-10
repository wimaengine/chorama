import chorama::core::math::linearize_depth;
import chorama::core::camera::{Camera, reconstruct_world_position};

struct FogBlock {
  fogColor: vec4f,
  fogParams: vec4f,
  height: f32,
  heightFalloff: f32,
  _padding: vec2f,
}

@group(0) @binding(0) var<uniform> camera: Camera;
@group(0) @binding(1) var<uniform> fog: FogBlock;
@group(0) @binding(2) var sceneTexture: texture_2d<f32>;
@group(0) @binding(3) var sceneTexture_sampler: sampler;
// Raw depth is sampled through WebGL's sampler2D path, not a shadow comparison sampler.
@group(0) @binding(4) var depthTexture: texture_2d<f32>;
@group(0) @binding(5) var depthTexture_sampler: sampler;

@fragment
fn main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let scene_color = textureSample(sceneTexture, sceneTexture_sampler, uv);
  let sample_depth = textureSample(depthTexture, depthTexture_sampler, uv).r;
  let linear_depth = linearize_depth(sample_depth, camera.near, camera.far);
  let fog_start = fog.fogParams.x;
  let fog_end = fog.fogParams.y;
  let fog_density = max(fog.fogParams.z, 0.0);
  let fog_type = i32(fog.fogParams.w);
  var distance_fog = 0.0;
  switch fog_type {
    case 1: {
      distance_fog = clamp(1.0 - exp(-fog_density * linear_depth), 0.0, 1.0);
    }
    case 2: {
      let depth_density = fog_density * linear_depth;
      distance_fog = clamp(1.0 - exp(-depth_density * depth_density), 0.0, 1.0);
    }
    default: {
      let distance_range = max(fog_end - fog_start, 1e-5);
      distance_fog = clamp((linear_depth - fog_start) / distance_range, 0.0, 1.0);
    }
  }
  let world_position = reconstruct_world_position(camera.view, camera.projection, uv, sample_depth);
  let height_falloff = max(fog.heightFalloff, 1e-5);
  let height_inner_bound = fog.height - height_falloff;
  let camera_height_fog = 1.0 - smoothstep(height_inner_bound, fog.height, camera.cam_position.y);
  let fragment_height_fog = 1.0 - smoothstep(height_inner_bound, fog.height, world_position.y);
  let height_fog = max(camera_height_fog, fragment_height_fog);
  let fog_factor = distance_fog * height_fog;
  return vec4f(mix(scene_color.rgb, fog.fogColor.rgb, fog_factor), scene_color.a);
}
