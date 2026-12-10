import constants::{MAX_DIRECTIONAL_LIGHTS, MAX_POINT_LIGHTS, MAX_SPOT_LIGHTS};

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

