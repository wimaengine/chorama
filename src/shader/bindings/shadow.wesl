import constants::MAX_SHADOW_CASTERS;
import chorama::core::camera::Camera;
import chorama::core::shadow::Shadow;
import chorama::core::texture::{cube_face_uv, cube_direction};

@group(0) @binding(11) var<uniform> shadow_casters: array<Shadow, MAX_SHADOW_CASTERS>;
@group(0) @binding(16) var shadow_atlas: texture_2d_array<f32>;
@group(0) @binding(17) var shadow_atlas_sampler: sampler;

fn shadow_compare(shadow: Shadow, uv: vec2f, depth: f32, bias: f32) -> f32 {
  let clamped_uv = clamp(uv, shadow.offset, shadow.offset + shadow.size);
  let sampled_depth = textureSampleLevel(shadow_atlas, shadow_atlas_sampler, clamped_uv, i32(shadow.layer), 0.0).r;
  if (depth - bias > sampled_depth) { return 0.0; }
  return 1.0;
}

fn shadow_pcf_2d(shadow: Shadow, uv: vec2f, depth: f32, bias: f32, radius: f32) -> f32 {
  let dimensions = textureDimensions(shadow_atlas, 0);
  let step = radius / vec2f(dimensions.xy);
  var sum = 0.0;
  for (var y = -1; y <= 1; y += 1) {
    for (var x = -1; x <= 1; x += 1) {
      sum += shadow_compare(shadow, uv + vec2f(f32(x), f32(y)) * step, depth, bias);
    }
  }
  return sum / 9.0;
}

fn shadow_pcss_2d(shadow: Shadow, uv: vec2f, depth: f32, bias: f32) -> f32 {
  let dimensions = textureDimensions(shadow_atlas, 0);
  let step = shadow.pcss_search_radius / vec2f(dimensions.xy);
  var blocker_sum = 0.0;
  var blocker_count = 0.0;
  for (var y = -1; y <= 1; y += 1) {
    for (var x = -1; x <= 1; x += 1) {
      let sample_uv = clamp(uv + vec2f(f32(x), f32(y)) * step, shadow.offset, shadow.offset + shadow.size);
      let sample_depth = textureSampleLevel(shadow_atlas, shadow_atlas_sampler, sample_uv, i32(shadow.layer), 0.0).r;
      if (sample_depth < depth - bias) {
        blocker_sum += sample_depth;
        blocker_count += 1.0;
      }
    }
  }
  if (blocker_count == 0.0) { return 1.0; }
  let blocker_depth = blocker_sum / blocker_count;
  let penumbra = (depth - blocker_depth) / max(blocker_depth, 0.0001);
  let radius = clamp(shadow.pcf_radius + penumbra * shadow.pcss_penumbra, shadow.pcf_radius, shadow.pcf_radius + 12.0);
  return shadow_pcf_2d(shadow, uv, depth, bias, radius);
}

fn shadow_contribution_2d(shadow: Shadow, position: vec3f, ndotl: f32) -> f32 {
  let clip = shadow.space * vec4f(position, 1.0);
  let projected = clip.xyz / clip.w * 0.5 + vec3f(0.5);
  if (projected.x < 0.0 || projected.x > 1.0 || projected.y < 0.0 || projected.y > 1.0) { return 1.0; }
  let uv = shadow.offset + projected.xy * shadow.size;
  let bias = shadow.bias + shadow.normal_bias * (1.0 - ndotl);
  if (shadow.mode == 0u) { return shadow_compare(shadow, uv, projected.z, bias); }
  if (shadow.mode == 2u) { return shadow_pcss_2d(shadow, uv, projected.z, bias); }
  return shadow_pcf_2d(shadow, uv, projected.z, bias, shadow.pcf_radius);
}

fn shadow_contribution_cascaded(camera: Camera, index: i32, count: i32, position: vec3f, ndotl: f32) -> f32 {
  let view_depth = -(camera.view * vec4f(position, 1.0)).z;
  var cascade_index = max(count - 1, 0);
  for (var cascade = 0; cascade < count; cascade += 1) {
    if (view_depth <= shadow_casters[u32(index + cascade)].cascade_far) {
      cascade_index = cascade;
      break;
    }
  }
  return shadow_contribution_2d(shadow_casters[u32(index + cascade_index)], position, ndotl);
}

fn shadow_contribution_spot(index: i32, position: vec3f, ndotl: f32) -> f32 {
  return shadow_contribution_2d(shadow_casters[u32(index)], position, ndotl);
}

fn cube_map_depth(index: i32, direction: vec3f, near: f32, far: f32) -> f32 {
  let face_uv = cube_face_uv(direction);
  let shadow = shadow_casters[u32(index) + u32(face_uv.z)];
  let uv = shadow.offset + (face_uv.xy * 0.5 + vec2f(0.5)) * shadow.size;
  let depth = textureSampleLevel(shadow_atlas, shadow_atlas_sampler, uv, i32(shadow.layer), 0.0).r;
  let ndc = depth * 2.0 - 1.0;
  let view_depth = (2.0 * near * far) / (far + near - ndc * (far - near));
  let normalized_direction = normalize(direction);
  let scale = max(max(abs(normalized_direction.x), abs(normalized_direction.y)), abs(normalized_direction.z));
  return view_depth / (scale * far);
}

fn shadow_pcf_cube(index: i32, direction: vec3f, current_depth: f32, bias: f32, radius: f32, near: f32, far: f32) -> f32 {
  let face_uv = cube_face_uv(direction);
  let shadow = shadow_casters[u32(index) + u32(face_uv.z)];
  let dimensions = textureDimensions(shadow_atlas, 0);
  let step = 2.0 * radius / (shadow.size * vec2f(dimensions.xy));
  var sum = 0.0;
  for (var y = -1; y <= 1; y += 1) {
    for (var x = -1; x <= 1; x += 1) {
      let sample_direction = cube_direction(face_uv.z, face_uv.xy + vec2f(f32(x), f32(y)) * step);
      let map_depth = cube_map_depth(index, sample_direction, near, far);
      if (current_depth - bias <= map_depth) { sum += 1.0; }
    }
  }
  return sum / 9.0;
}

fn shadow_pcss_cube(index: i32, direction: vec3f, current_depth: f32, bias: f32, near: f32, far: f32) -> f32 {
  let face_uv = cube_face_uv(direction);
  let shadow = shadow_casters[u32(index) + u32(face_uv.z)];
  let dimensions = textureDimensions(shadow_atlas, 0);
  let step = 2.0 * shadow.pcss_search_radius / (shadow.size * vec2f(dimensions.xy));
  var blocker_sum = 0.0;
  var blocker_count = 0.0;
  for (var y = -1; y <= 1; y += 1) {
    for (var x = -1; x <= 1; x += 1) {
      let sample_direction = cube_direction(face_uv.z, face_uv.xy + vec2f(f32(x), f32(y)) * step);
      let map_depth = cube_map_depth(index, sample_direction, near, far);
      if (map_depth < current_depth - bias) {
        blocker_sum += map_depth;
        blocker_count += 1.0;
      }
    }
  }
  if (blocker_count == 0.0) { return 1.0; }
  let blocker_depth = blocker_sum / blocker_count;
  let penumbra = (current_depth - blocker_depth) / max(blocker_depth, 0.0001);
  let radius = clamp(shadow.pcf_radius + penumbra * shadow.pcss_penumbra, shadow.pcf_radius, shadow.pcf_radius + 12.0);
  return shadow_pcf_cube(index, direction, current_depth, bias, radius, near, far);
}

fn shadow_contribution_cube(index: i32, position: vec3f, ndotl: f32) -> f32 {
  let first_shadow = shadow_casters[u32(index)];
  let direction = position - first_shadow.space[3].xyz;
  let cube = cube_face_uv(direction);
  let shadow = shadow_casters[u32(index) + u32(cube.z)];
  let clip_planes = shadow.space[0].xy;
  let distance = length(direction);
  let near = clip_planes.x;
  let far = clip_planes.y;
  let current_depth = distance / far;
  let map_depth = cube_map_depth(index, direction, near, far);
  let bias = shadow.bias + shadow.normal_bias * (1.0 - ndotl);
  if (shadow.mode == 0u) { return select(1.0, 0.0, current_depth - bias > map_depth); }
  if (shadow.mode == 2u) { return shadow_pcss_cube(index, direction, current_depth, bias, near, far); }
  return shadow_pcf_cube(index, direction, current_depth, bias, shadow.pcf_radius, near, far);
}
