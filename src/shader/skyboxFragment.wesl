import chorama::core::camera::Camera;
import chorama::core::math::inverse_mat4;

struct SkyBoxBlock {
  model: mat4x4f,
  lerp: f32,
}

@group(0) @binding(0) var<uniform> camera: Camera;
@group(1) @binding(0) var<uniform> skybox: SkyBoxBlock;
@group(1) @binding(1) var day: texture_cube<f32>;
@group(1) @binding(2) var day_sampler: sampler;
@group(1) @binding(3) var night: texture_cube<f32>;
@group(1) @binding(4) var night_sampler: sampler;

fn get_skybox_direction(uv: vec2f) -> vec3f {
  var view_direction = vec3f(0.0, 0.0, -1.0);
  if (camera.projection[3][3] != 1.0) {
    let ndc = uv * 2.0 - 1.0;
    let clip = vec4f(ndc, 1.0, 1.0);
    let view_ray = inverse_mat4(camera.projection) * clip;
    view_direction = normalize(view_ray.xyz / view_ray.w);
  }
  let world_direction = normalize((inverse_mat4(camera.view) * vec4f(view_direction, 0.0)).xyz);
  return normalize((inverse_mat4(skybox.model) * vec4f(world_direction, 0.0)).xyz);
}

@fragment
fn main(@location(0) v_uv: vec2f) -> @location(0) vec4f {
  let direction = get_skybox_direction(v_uv);
  return mix(textureSample(day, day_sampler, direction), textureSample(night, night_sampler, direction), skybox.lerp);
}
