import package::core::math::{inverse_mat4, TWO_PI};
import package::core::texture::octahedral_decode;
import package::bindings::view::camera;

@group(0) @binding(1) var depthTexture: texture_2d<f32>;
@group(0) @binding(2) var depthTexture_sampler: sampler;
@group(0) @binding(3) var normalTexture: texture_2d<f32>;
@group(0) @binding(4) var normalTexture_sampler: sampler;
struct SSAOSettings { radius: f32, intensity: f32, _padding: vec2f }
@group(0) @binding(5) var<uniform> settings: SSAOSettings;

const SAMPLE_COUNT = 16u;
const HBAO_DIRECTION_COUNT = 8u;
const HBAO_STEP_COUNT = 6.0;
const HBAO_TANGENT_BIAS = 0.57735026919;
const HBAO_MAX_RADIUS_PIXELS = 50.0;
const SAMPLE_DIRECTIONS = array<vec3f, 16>(
  vec3f(0.176777, 0.000000, 0.984251),
  vec3f(-0.225772, -0.206826, 0.951972),
  vec3f(0.034558, 0.393771, 0.918559),
  vec3f(0.284571, -0.371173, 0.883883),
  vec3f(-0.522223, 0.092374, 0.847791),
  vec3f(0.494695, 0.314685, 0.810093),
  vec3f(-0.165466, -0.615525, 0.770552),
  vec3f(-0.315561, 0.607594, 0.728869),
  vec3f(0.684642, -0.250030, 0.684653),
  vec3f(-0.712256, -0.294009, 0.637377),
  vec3f(0.343354, 0.733729, 0.586302),
  vec3f(0.253730, -0.808932, 0.530330),
  vec3f(-0.764746, 0.443186, 0.467707),
  vec3f(0.897134, 0.197232, 0.395285),
  vec3f(-0.547507, -0.778772, 0.306186),
  vec3f(-0.126487, 0.976090, 0.176777)
);

// Hashes a pixel/sample pair into a stable pseudo-random value. Keeping this in
// the shader avoids allocating and sampling a separate noise texture.
fn randomize(coordinate: vec2f, seed: f32) -> f32 {
  return fract(sin(dot(coordinate + vec2f(seed * 17.13, seed * 31.71), vec2f(12.9898, 78.233))) * 43758.5453);
}

fn sample_depth(uv: vec2f) -> f32 {
  return textureSample(depthTexture, depthTexture_sampler, uv).r;
}

fn get_fragment_view_position(uv: vec2f, depth: f32, inverse_projection: mat4x4f) -> vec3f {
  let clip_position = vec4f(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  var view_position = inverse_projection * clip_position;
  view_position /= view_position.w;
  return view_position.xyz;
}

// https://learnopengl.com/Advanced-Lighting/SSAO
fn ssao(
  uv: vec2f,
  dimensions: vec2f,
  center_position: vec3f,
  normal: vec3f,
  projection: mat4x4f,
  inverse_projection: mat4x4f,
) -> f32 {
  let pixel = floor(uv * dimensions);
  // Construct a per-pixel tangent frame from shader-generated randomness.
  let random_angle = randomize(pixel, 0.0) * TWO_PI;
  let random_vector = vec3f(cos(random_angle), sin(random_angle), randomize(pixel, 1.0) * 2.0 - 1.0);
  let tangent = normalize(random_vector - normal * dot(random_vector, normal));
  let bitangent = normalize(cross(normal, tangent));
  let tangent_frame = mat3x3f(tangent, bitangent, normal);

  let radius = max(settings.radius, 0.001);
  let bias = 0.025;
  var occlusion = 0.0;
  for (var sample_index = 0u; sample_index < SAMPLE_COUNT; sample_index += 1u) {
    let kernel_sample = SAMPLE_DIRECTIONS[sample_index];
    let sample_position = center_position + (tangent_frame * kernel_sample) * radius;
    let clip_position = projection * vec4f(sample_position, 1.0);
    let projected_position = clip_position.xyz / clip_position.w;
    let sample_uv = projected_position.xy * 0.5 + 0.5;
    let sampled_depth = sample_depth(sample_uv);
    let scene_position = get_fragment_view_position(sample_uv, sampled_depth, inverse_projection);
    let range_check = smoothstep(0.0, 1.0, radius / max(abs(center_position.z - scene_position.z), 0.00001));
    occlusion += select(0.0, range_check, scene_position.z >= sample_position.z + bias);
  }

  let ao = clamp(1.0 - (occlusion / f32(SAMPLE_COUNT)) * settings.intensity, 0.0, 1.0);
  return ao;
}

fn min_diff(position: vec3f, right: vec3f, left: vec3f) -> vec3f {
  let right_diff = right - position;
  let left_diff = position - left;
  return select(left_diff, right_diff, dot(right_diff, right_diff) < dot(left_diff, left_diff));
}

fn compute_hbao_steps(ray_radius_pixels: f32, random_step: f32) -> vec2f {
  var step_count = min(HBAO_STEP_COUNT, ray_radius_pixels);
  var step_size_pixels = ray_radius_pixels / (step_count + 1.0);
  let max_step_count = HBAO_MAX_RADIUS_PIXELS / step_size_pixels;
  if (max_step_count < step_count) {
    step_count = max(floor(max_step_count + random_step), 1.0);
    step_size_pixels = HBAO_MAX_RADIUS_PIXELS / step_count;
  }
  return vec2f(step_size_pixels, step_count);
}

fn horizon_occlusion(
  origin_uv: vec2f,
  delta_uv_input: vec2f,
  position: vec3f,
  derivative_u: vec3f,
  derivative_v: vec3f,
  random_step: f32,
  step_count: f32,
  dimensions: vec2f,
  radius_squared: f32,
  inverse_projection: mat4x4f,
) -> f32 {
  let inverse_dimensions = vec2f(1.0) / dimensions;
  var uv = origin_uv + round((random_step * delta_uv_input) * dimensions) * inverse_dimensions;
  let delta_uv = round(delta_uv_input * dimensions) * inverse_dimensions;
  let tangent = delta_uv.x * derivative_u + delta_uv.y * derivative_v;
  let tangent_length_squared = max(dot(tangent.xy, tangent.xy), 0.00000001);
  var tangent_horizon = tangent.z * inverseSqrt(tangent_length_squared) + HBAO_TANGENT_BIAS;
  var sine_horizon = tangent_horizon * inverseSqrt(tangent_horizon * tangent_horizon + 1.0);
  var occlusion = 0.0;

  for (var step = 1.0; step <= step_count; step += 1.0) {
    uv += delta_uv;
    let scene_position = get_fragment_view_position(uv, sample_depth(uv), inverse_projection);
    let offset = scene_position - position;
    let planar_distance_squared = max(dot(offset.xy, offset.xy), 0.00000001);
    let sample_horizon = offset.z * inverseSqrt(planar_distance_squared);
    let distance_squared = dot(offset, offset);

    if (distance_squared < radius_squared && sample_horizon > tangent_horizon) {
      let sine_sample_horizon = sample_horizon * inverseSqrt(sample_horizon * sample_horizon + 1.0);
      occlusion += (distance_squared / radius_squared * -1.0 + 1.0) * (sine_sample_horizon - sine_horizon);
      tangent_horizon = sample_horizon;
      sine_horizon = sine_sample_horizon;
    }
  }
  return occlusion;
}

// Adapted from https://github.com/LoganKeenan55/ambient-occlusion/blob/main/Shaders/hbao.glsl
fn hbao(
  uv: vec2f,
  dimensions: vec2f,
  center_position: vec3f,
  projection: mat4x4f,
  inverse_projection: mat4x4f,
) -> f32 {
  let radius = max(settings.radius, 0.0001);
  let radius_squared = radius * radius;
  let focal_length = vec2f(projection[0][0], projection[1][1]);
  let inverse_dimensions = vec2f(1.0) / dimensions;
  let right = get_fragment_view_position(uv + vec2f(inverse_dimensions.x, 0.0), sample_depth(uv + vec2f(inverse_dimensions.x, 0.0)), inverse_projection);
  let left = get_fragment_view_position(uv - vec2f(inverse_dimensions.x, 0.0), sample_depth(uv - vec2f(inverse_dimensions.x, 0.0)), inverse_projection);
  let top = get_fragment_view_position(uv + vec2f(0.0, inverse_dimensions.y), sample_depth(uv + vec2f(0.0, inverse_dimensions.y)), inverse_projection);
  let bottom = get_fragment_view_position(uv - vec2f(0.0, inverse_dimensions.y), sample_depth(uv - vec2f(0.0, inverse_dimensions.y)), inverse_projection);
  let derivative_u = min_diff(center_position, right, left);
  let derivative_v = min_diff(center_position, top, bottom) * (dimensions.y / dimensions.x);
  let pixel = floor(uv * dimensions);
  let rotation = randomize(pixel, 0.0) * TWO_PI;
  let random_step = randomize(pixel, 1.0);
  let radius_uv = 0.5 * radius * focal_length / max(-center_position.z, 0.0001);
  let radius_pixels = radius_uv.x * dimensions.x;

  if (radius_pixels <= 1.0) {
    return 1.0;
  }

  let step_data = compute_hbao_steps(radius_pixels, random_step);
  let step_uv = vec2f(step_data.x) * inverse_dimensions;
  let step_count = step_data.y;
  let sine = sin(rotation);
  let cosine = cos(rotation);
  var occlusion = 0.0;

  for (var direction = 0u; direction < HBAO_DIRECTION_COUNT; direction += 1u) {
    let angle = TWO_PI * f32(direction) / f32(HBAO_DIRECTION_COUNT);
    let base_direction = vec2f(cos(angle), sin(angle));
    let rotated_direction = vec2f(
      base_direction.x * cosine - base_direction.y * sine,
      base_direction.x * sine + base_direction.y * cosine,
    );
    occlusion += horizon_occlusion(
      uv,
      rotated_direction * step_uv,
      center_position,
      derivative_u,
      derivative_v,
      random_step,
      step_count,
      dimensions,
      radius_squared,
      inverse_projection,
    );
  }

  return clamp(1.0 - (occlusion / f32(HBAO_DIRECTION_COUNT)) * settings.intensity, 0.0, 1.0);
}

@fragment
fn main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let dimensions = vec2f(textureDimensions(depthTexture));
  let texel = vec2f(1.0) / dimensions;
  let safe_uv = clamp(uv, texel * 0.5, vec2f(1.0) - texel * 0.5);
  let center_depth = sample_depth(safe_uv);
  if (center_depth >= 0.999999) {
    return vec4f(1.0);
  }

  let inverse_projection = inverse_mat4(camera.projection);
  let center_position = get_fragment_view_position(safe_uv, center_depth, inverse_projection);
  var ao = 1.0;
  @if(SSAO) {
    let encoded_normal = textureSample(normalTexture, normalTexture_sampler, safe_uv).rg;
    let world_normal = octahedral_decode(encoded_normal);
    let normal = normalize((camera.view * vec4f(world_normal, 0.0)).xyz);
    ao = ssao(safe_uv, dimensions, center_position, normal, camera.projection, inverse_projection);
  }
  @elif(HBAO) {
    ao = hbao(safe_uv, dimensions, center_position, camera.projection, inverse_projection);
  }
  return vec4f(ao, ao, ao, 1.0);
}
