import constants::{MAX_DIRECTIONAL_LIGHTS, MAX_POINT_LIGHTS, MAX_SPOT_LIGHTS, MAX_SHADOW_CASTERS};
import chorama::core::light::{AmbientLight, DirectionalLights, PointLights, SpotLights, Shadow, calculate_brightness, attenuate_punctual_light, attenuate_spot_light, shadow_contribution_cascaded, shadow_contribution_cube, shadow_contribution_spot};
import chorama::core::camera::Camera;

struct PhongMaterial {
  color: vec4f,
  specularShininess: f32,
  specularStrength: f32,
  alpha_cutoff: f32,
}

@group(1) @binding(0) var<uniform> material: PhongMaterial;
@if(VERTEX_UVS) @group(1) @binding(1) var mainTexture: texture_2d<f32>;
@if(VERTEX_UVS) @group(1) @binding(2) var mainTexture_sampler: sampler;
@group(0) @binding(7) var<uniform> ambient_light: AmbientLight;
@group(0) @binding(8) var<uniform> directional_lights: DirectionalLights;
@group(0) @binding(9) var<uniform> point_lights: PointLights;
@group(0) @binding(10) var<uniform> spot_lights: SpotLights;
@if(SHADOWS) @group(0) @binding(0) var<uniform> camera: Camera;
@if(SHADOWS) @group(0) @binding(11) var<uniform> shadow_casters: array<Shadow, MAX_SHADOW_CASTERS>;
@if(SHADOWS) @group(0) @binding(16) var shadow_atlas: texture_2d_array<f32>;
@if(SHADOWS) @group(0) @binding(17) var shadow_atlas_sampler: sampler;

fn calculate_geometric_normal(position: vec3f) -> vec3f {
  return normalize(cross(dpdx(position), dpdy(position)));
}

@fragment
fn main(
  @location(0) v_position: vec3f,
  @if(VERTEX_NORMALS) @location(4) v_normal: vec3f,
  @if(VERTEX_COLORS) @location(1) v_color: vec4f,
  @if(VERTEX_UVS) @location(2) v_uv: vec2f,
  @location(6) cam_direction: vec3f,
) -> @location(0) vec4f {
  var base_color = material.color.rgb;
  var opacity = material.color.a;
  @if(VERTEX_COLORS) {
    base_color *= v_color.rgb;
    opacity *= v_color.a;
  }
  @if(VERTEX_UVS) {
    let sample_color = textureSample(mainTexture, mainTexture_sampler, v_uv);
    base_color *= sample_color.rgb;
    opacity *= sample_color.a;
  }
  @if(ALPHA_MASK_MODE) {
    if (opacity < material.alpha_cutoff) { discard; }
  }
  var output_opacity = 1.0;
  @if(ALPHA_TRANSPARENT_MODE) { output_opacity = opacity; }

  var normal = calculate_geometric_normal(v_position);
  @if(VERTEX_NORMALS) { normal = normalize(v_normal); }
  let view_direction = normalize(cam_direction);
  let directional_count = min(directional_lights.count, i32(MAX_DIRECTIONAL_LIGHTS));
  let point_count = min(point_lights.count, i32(MAX_POINT_LIGHTS));
  let spot_count = min(spot_lights.count, i32(MAX_SPOT_LIGHTS));
  var total_exitance = vec3f(0.0);

  for (var i = 0; i < directional_count; i += 1) {
    let light = directional_lights.lights[u32(i)];
    let diffuse_brightness = calculate_brightness(normal, -light.direction);
    var irradiance = light.color.rgb * light.illuminance;
    @if(SHADOWS) {
      if (light.shadow_index != -1) {
        irradiance *= shadow_contribution_cascaded(light.shadow_index, light.shadow_cascade_count, v_position, diffuse_brightness);
      }
    }
    let reflection_direction = reflect(light.direction, normal);
    let specular_brightness = calculate_brightness(reflection_direction, view_direction);
    let diffuse = base_color * irradiance * diffuse_brightness;
    let specular = pow(specular_brightness, material.specularShininess) * irradiance * material.specularStrength;
    total_exitance += diffuse + specular;
  }
  for (var i = 0; i < point_count; i += 1) {
    let light = point_lights.lights[u32(i)];
    let distance_vector = light.position - v_position;
    let distance = length(distance_vector);
    let direction = distance_vector / distance;
    let attenuation = attenuate_punctual_light(distance, light.range, light.intensity, light.decay);
    let brightness = calculate_brightness(normal, direction);
    var irradiance = light.color.rgb * attenuation;
    @if(SHADOWS) {
      if (light.shadow_index != -1) { irradiance *= shadow_contribution_cube(light.shadow_index, v_position, brightness); }
    }
    let reflection_direction = reflect(direction, normal);
    let diffuse = base_color * brightness * irradiance;
    let specular_brightness = calculate_brightness(reflection_direction, -view_direction);
    let specular = pow(specular_brightness, material.specularShininess) * irradiance * material.specularStrength;
    total_exitance += diffuse + specular;
  }
  for (var i = 0; i < spot_count; i += 1) {
    let light = spot_lights.lights[u32(i)];
    let distance_vector = light.position - v_position;
    let distance = length(distance_vector);
    let direction = distance_vector / distance;
    let attenuation = attenuate_spot_light(light, direction, distance);
    let brightness = calculate_brightness(normal, direction);
    var irradiance = light.color.rgb * attenuation;
    @if(SHADOWS) {
      if (light.shadow_index != -1) { irradiance *= shadow_contribution_spot(light.shadow_index, v_position, brightness); }
    }
    let reflection_direction = reflect(direction, normal);
    let diffuse = base_color * brightness * irradiance;
    let specular_brightness = calculate_brightness(reflection_direction, -view_direction);
    let specular = pow(specular_brightness, material.specularShininess) * irradiance * material.specularStrength;
    total_exitance += diffuse + specular;
  }

  let ambient = base_color * ambient_light.color.rgb * ambient_light.intensity;
  return vec4f(ambient + total_exitance, output_opacity);
}
