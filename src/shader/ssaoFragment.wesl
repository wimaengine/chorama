import package::core::math::inverse_mat4;
import package::core::texture::octahedral_decode;
import package::bindings::view::camera;

@group(0) @binding(1) var depthTexture: texture_2d<f32>;
@group(0) @binding(2) var depthTexture_sampler: sampler;
@group(0) @binding(3) var normalTexture: texture_2d<f32>;
@group(0) @binding(4) var normalTexture_sampler: sampler;
struct SSAOSettings { radius: f32, intensity: f32, _padding: vec2f }
@group(0) @binding(5) var<uniform> settings: SSAOSettings;

const SAMPLE_COUNT = 16u;
const TWO_PI = 6.28318530718;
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
  let encoded_normal = textureSample(normalTexture, normalTexture_sampler, safe_uv).rg;
  let world_normal = octahedral_decode(encoded_normal);
  let normal = normalize((camera.view * vec4f(world_normal, 0.0)).xyz);
  let ao = ssao(safe_uv, dimensions, center_position, normal, camera.projection, inverse_projection);
  return vec4f(ao, ao, ao, 1.0);
}
