import constants::{MAX_DIRECTIONAL_LIGHTS, MAX_POINT_LIGHTS, MAX_SPOT_LIGHTS};
@if(SHADOWS) import package::main::{camera, shadow_casters, shadow_atlas, shadow_atlas_sampler};

struct AmbientLight {
  intensity: f32,
  color: vec4f,
}

struct DirectionalLight {
  color: vec4f,
  direction: vec3f,
  illuminance: f32,
  shadow_index: i32,
  shadow_cascade_count: i32,
}

struct DirectionalLights {
  count: i32,
  lights: array<DirectionalLight, MAX_DIRECTIONAL_LIGHTS>,
}

struct PointLight {
  color: vec4f,
  position: vec3f,
  intensity: f32,
  range: f32,
  decay: f32,
  shadow_index: i32,
}

struct PointLights {
  count: i32,
  lights: array<PointLight, MAX_POINT_LIGHTS>,
}

struct SpotLight {
  color: vec4f,
  position: vec3f,
  shadow_index: i32,
  direction: vec3f,
  intensity: f32,
  range: f32,
  decay: f32,
  innerAngle: f32,
  outerAngle: f32,
}

struct SpotLights {
  count: i32,
  lights: array<SpotLight, MAX_SPOT_LIGHTS>,
}

struct Shadow {
  space: mat4x4f,
  offset: vec2f,
  size: vec2f,
  bias: f32,
  normal_bias: f32,
  layer: f32,
  mode: u32,
  pcf_radius: f32,
  pcss_search_radius: f32,
  pcss_penumbra: f32,
  cascade_far: f32,
}

fn calculate_brightness(normal: vec3f, direction: vec3f) -> f32 {
  return max(dot(normal, direction), 0.0);
}

fn attenuate_punctual_light(distance: f32, range: f32, intensity: f32, decay: f32) -> f32 {
  var range_attenuation = 1.0;
  if (range > 0.0) {
    let normalized_distance = distance / range;
    let squared = normalized_distance * normalized_distance;
    range_attenuation = max(1.0 - squared * squared, 0.0);
  }
  return intensity * range_attenuation / pow(distance, decay);
}

fn attenuate_spot_light(light: SpotLight, direction: vec3f, distance: f32) -> f32 {
  let factor = max(dot(light.direction, -direction), 0.0);
  if (factor > light.outerAngle) {
    let cone_scale = 1.0 / max(light.innerAngle - light.outerAngle, 0.001);
    let cone = clamp((factor - light.outerAngle) * cone_scale, 0.0, 1.0);
    return cone * cone * attenuate_punctual_light(distance, light.range, light.intensity, light.decay);
  }
  return 0.0;
}

@if(SHADOWS) fn shadow_compare(shadow: Shadow, uv: vec2f, depth: f32, bias: f32) -> f32 {
  let clamped_uv = clamp(uv, shadow.offset, shadow.offset + shadow.size);
  let sampled_depth = textureSampleLevel(shadow_atlas, shadow_atlas_sampler, clamped_uv, i32(shadow.layer), 0.0).r;
  if (depth - bias > sampled_depth) { return 0.0; }
  return 1.0;
}

@if(SHADOWS) fn shadow_pcf_2d(shadow: Shadow, uv: vec2f, depth: f32, bias: f32, radius: f32) -> f32 {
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

@if(SHADOWS) fn shadow_pcss_2d(shadow: Shadow, uv: vec2f, depth: f32, bias: f32) -> f32 {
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

@if(SHADOWS) fn shadow_contribution_2d(shadow: Shadow, position: vec3f, ndotl: f32) -> f32 {
  let clip = shadow.space * vec4f(position, 1.0);
  let projected = clip.xyz / clip.w * 0.5 + vec3f(0.5);
  if (projected.x < 0.0 || projected.x > 1.0 || projected.y < 0.0 || projected.y > 1.0) { return 1.0; }
  let uv = shadow.offset + projected.xy * shadow.size;
  let bias = shadow.bias + shadow.normal_bias * (1.0 - ndotl);
  if (shadow.mode == 0u) { return shadow_compare(shadow, uv, projected.z, bias); }
  if (shadow.mode == 2u) { return shadow_pcss_2d(shadow, uv, projected.z, bias); }
  return shadow_pcf_2d(shadow, uv, projected.z, bias, shadow.pcf_radius);
}

@if(SHADOWS) fn shadow_contribution_cascaded(index: i32, count: i32, position: vec3f, ndotl: f32) -> f32 {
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

@if(SHADOWS) fn shadow_contribution_spot(index: i32, position: vec3f, ndotl: f32) -> f32 {
  return shadow_contribution_2d(shadow_casters[u32(index)], position, ndotl);
}

@if(SHADOWS) fn cube_face_uv(direction: vec3f) -> vec3f {
  let absolute_direction = abs(direction);
  if (absolute_direction.x >= absolute_direction.y && absolute_direction.x >= absolute_direction.z) {
    let face = select(1.0, 0.0, direction.x > 0.0);
    let x = select(direction.z, -direction.z, direction.x > 0.0);
    return vec3f(vec2f(x, -direction.y) / absolute_direction.x, face);
  }
  if (absolute_direction.y >= absolute_direction.x && absolute_direction.y >= absolute_direction.z) {
    let face = select(3.0, 2.0, direction.y > 0.0);
    let y = select(-direction.z, direction.z, direction.y > 0.0);
    return vec3f(vec2f(direction.x, y) / absolute_direction.y, face);
  }
  let face = select(5.0, 4.0, direction.z > 0.0);
  let x = select(-direction.x, direction.x, direction.z > 0.0);
  return vec3f(vec2f(x, -direction.y) / absolute_direction.z, face);
}

@if(SHADOWS) fn cube_direction(face: f32, uv: vec2f) -> vec3f {
  if (face == 0.0) { return normalize(vec3f(1.0, -uv.y, -uv.x)); }
  if (face == 1.0) { return normalize(vec3f(-1.0, -uv.y, uv.x)); }
  if (face == 2.0) { return normalize(vec3f(uv.x, 1.0, uv.y)); }
  if (face == 3.0) { return normalize(vec3f(uv.x, -1.0, -uv.y)); }
  if (face == 4.0) { return normalize(vec3f(uv.x, -uv.y, 1.0)); }
  return normalize(vec3f(-uv.x, -uv.y, -1.0));
}

@if(SHADOWS) fn cube_map_depth(index: i32, direction: vec3f, near: f32, far: f32) -> f32 {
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

@if(SHADOWS) fn shadow_pcf_cube(index: i32, direction: vec3f, current_depth: f32, bias: f32, radius: f32, near: f32, far: f32) -> f32 {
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

@if(SHADOWS) fn shadow_pcss_cube(index: i32, direction: vec3f, current_depth: f32, bias: f32, near: f32, far: f32) -> f32 {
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

@if(SHADOWS) fn shadow_contribution_cube(index: i32, position: vec3f, ndotl: f32) -> f32 {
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

