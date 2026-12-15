import package::bindings::material::{mainTexture, mainTexture_sampler};
import package::core::light::{calculate_brightness, attenuate_punctual_light, attenuate_spot_light, AMBIENT_LIGHT_KIND, DIRECTIONAL_LIGHT_KIND};
import package::bindings::light::{lights, get_light_kind, get_ambient_light, get_directional_light, get_cluster_item_count, get_cluster_item};
@if(CLUSTERED_LIGHTING) import package::bindings::light::{get_cluster_index, get_cluster_item_range, get_cluster_item_index};
@if(SHADOWS || CLUSTERED_LIGHTING) import package::bindings::view::camera;
@if(SHADOWS) import package::bindings::shadow::{shadow_contribution_cascaded, shadow_contribution_cube, shadow_contribution_spot};


struct LambertMaterial {
  color: vec4f,
  alpha_cutoff: f32,
}

@group(1) @binding(0) var<uniform> material: LambertMaterial;

fn calculate_geometric_normal(position: vec3f) -> vec3f {
  return normalize(cross(dpdx(position), dpdy(position)));
}

@fragment
fn main(
  @location(0) v_position: vec3f,
  @if(VERTEX_NORMALS) @location(4) v_normal: vec3f,
  @if(VERTEX_COLORS) @location(1) v_color: vec4f,
  @if(VERTEX_UVS) @location(2) v_uv: vec2f,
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

  var total_exitance = vec3f(0.0);
  var ambient_irradiance = vec3f(0.0);

  for (var i = 0; i < lights.count; i += 1) {
    let light = lights.values[u32(i)];
    let light_kind = get_light_kind(light);
    if (light_kind == AMBIENT_LIGHT_KIND) {
      let ambient_light = get_ambient_light(light);
      ambient_irradiance += ambient_light.color.rgb * ambient_light.intensity;
    } else if (light_kind == DIRECTIONAL_LIGHT_KIND) {
      let directional_light = get_directional_light(light);
      let brightness = calculate_brightness(normal, -directional_light.direction);
      var irradiance = directional_light.color.rgb * brightness * directional_light.illuminance;
      @if(SHADOWS) {
        if (directional_light.shadow_index != -1) {
          irradiance *= shadow_contribution_cascaded(camera, directional_light.shadow_index, directional_light.shadow_cascade_count, v_position, brightness);
        }
      }
      total_exitance += base_color * irradiance;
    }
  }
  @if(CLUSTERED_LIGHTING) {
    let cluster_index = get_cluster_index(camera, v_position);
    let cluster_item_range = get_cluster_item_range(cluster_index);
    for (var i = 0u; i < cluster_item_range.y; i += 1u) {
      let item_index = get_cluster_item_index(cluster_item_range.x + i);
      let light = get_cluster_item(item_index);
      let distance_vector = light.position - v_position;
      let distance = length(distance_vector);
      let direction = distance_vector / distance;
      var attenuation = 0.0;
      if (light.kind == 0) {
        attenuation = attenuate_punctual_light(distance, light.range, light.intensity, light.decay);
      } else if (light.kind == 1) {
        attenuation = attenuate_spot_light(light, direction, distance);
      }
      let brightness = calculate_brightness(normal, direction);
      var irradiance = light.color.rgb * attenuation;
      @if(SHADOWS) {
        if (light.shadow_index != -1) {
          if (light.kind == 1) {
            irradiance *= shadow_contribution_spot(light.shadow_index, v_position, brightness);
          } else {
            irradiance *= shadow_contribution_cube(light.shadow_index, v_position, brightness);
          }
        }
      }
      total_exitance += base_color * irradiance * brightness;
    }
  }
  @else {
    let cluster_item_count = get_cluster_item_count();
    for (var i = 0u; i < cluster_item_count; i += 1u) {
      let light = get_cluster_item(i);
      let distance_vector = light.position - v_position;
      let distance = length(distance_vector);
      let direction = distance_vector / distance;
      var attenuation = 0.0;
      if (light.kind == 0) {
        attenuation = attenuate_punctual_light(distance, light.range, light.intensity, light.decay);
      } else if (light.kind == 1) {
        attenuation = attenuate_spot_light(light, direction, distance);
      }
      let brightness = calculate_brightness(normal, direction);
      var irradiance = light.color.rgb * attenuation;
      @if(SHADOWS) {
        if (light.shadow_index != -1) {
          if (light.kind == 1) {
            irradiance *= shadow_contribution_spot(light.shadow_index, v_position, brightness);
          } else {
            irradiance *= shadow_contribution_cube(light.shadow_index, v_position, brightness);
          }
        }
      }
      total_exitance += base_color * irradiance * brightness;
    }
  }

  return vec4f(ambient_irradiance * base_color + total_exitance, output_opacity);
}
