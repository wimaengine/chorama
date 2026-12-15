import package::bindings::material::{mainTexture, mainTexture_sampler};
import package::core::light::{calculate_brightness, attenuate_punctual_light, attenuate_spot_light, AMBIENT_LIGHT_KIND, DIRECTIONAL_LIGHT_KIND};
import package::bindings::light::{lights, get_light_kind, get_ambient_light, get_directional_light, get_cluster_item_count, get_cluster_item};
@if(CLUSTERED_LIGHTING) import package::bindings::light::{get_cluster_index, get_cluster_item_range, get_cluster_item_index};
@if(SHADOWS || CLUSTERED_LIGHTING) import package::bindings::view::camera;
@if(SHADOWS) import package::bindings::shadow::{shadow_contribution_cascaded, shadow_contribution_cube, shadow_contribution_spot};


struct PhongMaterial {
  color: vec4f,
  specularShininess: f32,
  specularStrength: f32,
  alpha_cutoff: f32,
}

@group(1) @binding(0) var<uniform> material: PhongMaterial;

fn calculate_geometric_normal(position: vec3f) -> vec3f {
  return normalize(cross(dpdx(position), dpdy(position)));
}

@fragment
fn main(
  @location(0) world_position: vec3f,
  @if(VERTEX_NORMALS) @location(4) interpolated_normal: vec3f,
  @if(VERTEX_COLORS) @location(1) vertex_color: vec4f,
  @if(VERTEX_UVS) @location(2) texture_coordinates: vec2f,
  @location(6) camera_direction: vec3f,
) -> @location(0) vec4f {
  var base_color = material.color.rgb;
  var opacity = material.color.a;
  @if(VERTEX_COLORS) {
    base_color *= vertex_color.rgb;
    opacity *= vertex_color.a;
  }
  @if(VERTEX_UVS) {
    let sample_color = textureSample(mainTexture, mainTexture_sampler, texture_coordinates);
    base_color *= sample_color.rgb;
    opacity *= sample_color.a;
  }
  @if(ALPHA_MASK_MODE) {
    if (opacity < material.alpha_cutoff) { discard; }
  }
  var output_opacity = 1.0;
  @if(ALPHA_TRANSPARENT_MODE) { output_opacity = opacity; }

  var surface_normal = calculate_geometric_normal(world_position);
  @if(VERTEX_NORMALS) { surface_normal = normalize(interpolated_normal); }
  let view_direction = normalize(camera_direction);
  var direct_exitance = vec3f(0.0);
  var ambient_irradiance = vec3f(0.0);

  for (var i = 0; i < lights.count; i += 1) {
    let light_entry = lights.values[u32(i)];
    switch get_light_kind(light_entry) {
      case AMBIENT_LIGHT_KIND: {
        let ambient_light = get_ambient_light(light_entry);
        ambient_irradiance += ambient_light.color.rgb * ambient_light.intensity;
      }
      case DIRECTIONAL_LIGHT_KIND: {
        let directional_light = get_directional_light(light_entry);
        let light_ray_direction = directional_light.direction;
        let diffuse_brightness = calculate_brightness(surface_normal, -light_ray_direction);
        var light_irradiance = directional_light.color.rgb * directional_light.illuminance;
        @if(SHADOWS) {
          if (directional_light.shadow_index != -1) {
            light_irradiance *= shadow_contribution_cascaded(camera, directional_light.shadow_index, directional_light.shadow_cascade_count, world_position, diffuse_brightness);
          }
        }
        let reflection_direction = reflect(light_ray_direction, surface_normal);
        let specular_alignment = calculate_brightness(reflection_direction, view_direction);
        let diffuse = base_color * light_irradiance * diffuse_brightness;
        let specular = pow(specular_alignment, material.specularShininess) * light_irradiance * material.specularStrength;
        direct_exitance += diffuse + specular;
      }
      default: {}
    }
  }
  @if(CLUSTERED_LIGHTING) {
    let cluster_index = get_cluster_index(camera, world_position);
    let cluster_item_range = get_cluster_item_range(cluster_index);
    for (var i = 0u; i < cluster_item_range.y; i += 1u) {
      let item_index = get_cluster_item_index(cluster_item_range.x + i);
      let cluster_light = get_cluster_item(item_index);
      let surface_to_light_vector = cluster_light.position - world_position;
      let light_distance = length(surface_to_light_vector);
      let surface_to_light_direction = surface_to_light_vector / light_distance;
      var light_attenuation = 0.0;
      if (cluster_light.kind == 0) {
        light_attenuation = attenuate_punctual_light(light_distance, cluster_light.range, cluster_light.intensity, cluster_light.decay);
      } else if (cluster_light.kind == 1) {
        light_attenuation = attenuate_spot_light(cluster_light, surface_to_light_direction, light_distance);
      }
      let diffuse_brightness = calculate_brightness(surface_normal, surface_to_light_direction);
      var light_irradiance = cluster_light.color.rgb * light_attenuation;
      @if(SHADOWS) {
        if (cluster_light.shadow_index != -1) {
          if (cluster_light.kind == 1) {
            light_irradiance *= shadow_contribution_spot(cluster_light.shadow_index, world_position, diffuse_brightness);
          } else {
            light_irradiance *= shadow_contribution_cube(cluster_light.shadow_index, world_position, diffuse_brightness);
          }
        }
      }
      let reflection_direction = reflect(surface_to_light_direction, surface_normal);
      let diffuse = base_color * diffuse_brightness * light_irradiance;
      let specular_alignment = calculate_brightness(reflection_direction, -view_direction);
      let specular = pow(specular_alignment, material.specularShininess) * light_irradiance * material.specularStrength;
      direct_exitance += diffuse + specular;
    }
  }
  @else {
    let cluster_item_count = get_cluster_item_count();
    for (var i = 0u; i < cluster_item_count; i += 1u) {
      let cluster_light = get_cluster_item(i);
      let surface_to_light_vector = cluster_light.position - world_position;
      let light_distance = length(surface_to_light_vector);
      let surface_to_light_direction = surface_to_light_vector / light_distance;
      var light_attenuation = 0.0;
      if (cluster_light.kind == 0) {
        light_attenuation = attenuate_punctual_light(light_distance, cluster_light.range, cluster_light.intensity, cluster_light.decay);
      } else if (cluster_light.kind == 1) {
        light_attenuation = attenuate_spot_light(cluster_light, surface_to_light_direction, light_distance);
      }
      let diffuse_brightness = calculate_brightness(surface_normal, surface_to_light_direction);
      var light_irradiance = cluster_light.color.rgb * light_attenuation;
      @if(SHADOWS) {
        if (cluster_light.shadow_index != -1) {
          if (cluster_light.kind == 1) {
            light_irradiance *= shadow_contribution_spot(cluster_light.shadow_index, world_position, diffuse_brightness);
          } else {
            light_irradiance *= shadow_contribution_cube(cluster_light.shadow_index, world_position, diffuse_brightness);
          }
        }
      }
      let reflection_direction = reflect(surface_to_light_direction, surface_normal);
      let diffuse = base_color * diffuse_brightness * light_irradiance;
      let specular_alignment = calculate_brightness(reflection_direction, -view_direction);
      let specular = pow(specular_alignment, material.specularShininess) * light_irradiance * material.specularStrength;
      direct_exitance += diffuse + specular;
    }
  }

  return vec4f(base_color * ambient_irradiance + direct_exitance, output_opacity);
}
