import package::core::math::{inverse_mat4, linearize_depth};
import package::core::texture::octahedral_decode;
import package::bindings::view::camera;

@group(0) @binding(1) var depthTexture: texture_2d<f32>;
@group(0) @binding(2) var depthTexture_sampler: sampler;
@group(0) @binding(3) var normalTexture: texture_2d<f32>;
@group(0) @binding(4) var normalTexture_sampler: sampler;
struct SSAOSettings { radius: f32, intensity: f32, _padding: vec2f }
@group(0) @binding(5) var<uniform> settings: SSAOSettings;

const SAMPLE_COUNT = 16u;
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

fn sample_depth(uv: vec2f) -> f32 {
  return textureSample(depthTexture, depthTexture_sampler, uv).r;
}

fn get_fragment_view_position(uv: vec2f, depth: f32) -> vec3f {
  let clip_position = vec4f(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  var view_position = inverse_mat4(camera.projection) * clip_position;
  view_position /= view_position.w;
  return view_position.xyz;
}

fn random_value(coordinate: vec2f) -> f32 {
  return fract(sin(dot(coordinate, vec2f(12.9898, 78.233))) * 43758.5453);
}

@fragment
fn main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let dimensions = vec2f(textureDimensions(depthTexture));
  let texel = vec2f(1.0) / dimensions;
  let safe_uv = clamp(uv, texel * 0.5, vec2f(1.0) - texel * 0.5);
  let center_depth = sample_depth(safe_uv);
  let center_position = get_fragment_view_position(safe_uv, center_depth);
  let center_geometry = 1.0 - smoothstep(0.999, 1.0, center_depth);
  let radius = max(settings.radius, 0.001);
  let pixel = floor(safe_uv * dimensions);
  let tile = vec2f(vec2u(pixel) % vec2u(4u));
  let encoded_normal = textureSample(normalTexture, normalTexture_sampler, safe_uv).rg;
  let world_normal = octahedral_decode(encoded_normal);
  let view_normal = normalize((camera.view * vec4f(world_normal, 0.0)).xyz);
  let axis_blend = smoothstep(0.9, 0.999, abs(view_normal.z));
  let reference_axis = mix(vec3f(0.0, 0.0, 1.0), vec3f(0.0, 1.0, 0.0), axis_blend);
  let tangent = normalize(cross(reference_axis, view_normal));
  let bitangent = normalize(cross(view_normal, tangent));
  let rotation = random_value(tile) * 6.28318530718;
  let rotated_tangent = tangent * cos(rotation) + bitangent * sin(rotation);
  let rotated_bitangent = bitangent * cos(rotation) - tangent * sin(rotation);

  var occlusion_sum = 0.0;
  for (var sample_index = 0u; sample_index < SAMPLE_COUNT; sample_index += 1u) {
    let kernel_sample = SAMPLE_DIRECTIONS[sample_index];
    let sample_direction = rotated_tangent * kernel_sample.x + rotated_bitangent * kernel_sample.y + view_normal * kernel_sample.z;
    let sample_distance = (f32(sample_index) + 1.0) / f32(SAMPLE_COUNT);

    let sample_position = center_position + sample_direction * radius * sample_distance;
    let clip_position = camera.projection * vec4f(sample_position, 1.0);
    let safe_clip_w = max(clip_position.w, 0.00001);
    let projected_position = clip_position.xyz / safe_clip_w;
    let sample_uv = projected_position.xy * 0.5 + 0.5;
    let edge_distance = min(min(sample_uv.x, sample_uv.y), min(1.0 - sample_uv.x, 1.0 - sample_uv.y));
    let sample_validity = smoothstep(0.0, min(texel.x, texel.y), edge_distance)
      * smoothstep(0.0, 0.001, clip_position.w)
      * (1.0 - smoothstep(0.99, 1.0, abs(projected_position.z)));
    let clamped_uv = clamp(sample_uv, texel * 0.5, vec2f(1.0) - texel * 0.5);
    let sampled_depth = sample_depth(clamped_uv);
    let has_geometry = 1.0 - smoothstep(0.999, 1.0, sampled_depth);
    let scene_view_depth = linearize_depth(sampled_depth, camera.near, camera.far);
    let depth_difference = abs(scene_view_depth + center_position.z);
    let range_weight = 1.0 - smoothstep(radius, radius * 2.0, depth_difference);
    let bias = max(0.002, -center_position.z * 0.0001);
    let softness = max(0.01, radius * 0.02);
    let occluded = smoothstep(
      scene_view_depth + bias - softness,
      scene_view_depth + bias + softness,
      -sample_position.z
    );
    occlusion_sum += sample_validity * has_geometry * range_weight * occluded;
  }

  let ao = 1.0 - center_geometry * occlusion_sum / f32(SAMPLE_COUNT) * (settings.intensity / 1.5);
  return vec4f(ao, ao, ao, 1.0);
}
