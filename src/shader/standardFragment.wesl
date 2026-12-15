import package::bindings::material::{mainTexture, mainTexture_sampler, normal_texture, normal_texture_sampler, occlusion_texture, occlusion_texture_sampler, emissive_texture, emissive_texture_sampler, height_texture, height_texture_sampler};
import package::bindings::pbr::{metallic_texture, metallic_texture_sampler, roughness_texture, roughness_texture_sampler, transmission_texture, transmission_texture_sampler, thickness_texture, thickness_texture_sampler, clearcoat_texture, clearcoat_texture_sampler, clearcoat_roughness_texture, clearcoat_roughness_texture_sampler, clearcoat_normal_texture, clearcoat_normal_texture_sampler, sheen_color_texture, sheen_color_texture_sampler, sheen_roughness_texture, sheen_roughness_texture_sampler, anisotropy_texture, anisotropy_texture_sampler};
import package::core::light::{calculate_brightness, attenuate_punctual_light, attenuate_spot_light, AMBIENT_LIGHT_KIND, DIRECTIONAL_LIGHT_KIND};
import package::bindings::light::{lights, get_light_kind, get_ambient_light, get_directional_light, get_cluster_item_count, get_cluster_item};
@if(CLUSTERED_LIGHTING) import package::bindings::light::{get_cluster_index, get_cluster_item_range, get_cluster_item_index};
@if(SHADOWS || CLUSTERED_LIGHTING) import package::bindings::view::camera;
@if(SHADOWS) import package::bindings::shadow::{shadow_contribution_cascaded, shadow_contribution_cube, shadow_contribution_spot};
import package::core::color::quick_sRGB_to_linear;
import package::bindings::view::{diffuse_environment, diffuse_environment_sampler, specular_environment, specular_environment_sampler};

struct StandardMaterial {
  color: vec4f,
  metallic: f32,
  roughness: f32,
  ambient_occlusion_strength: f32,
  emissive_color: vec3f,
  emissive_intensity: f32,
  reflection_strength: f32,
  transmission: f32,
  thickness: f32,
  ior: f32,
  uv_channels: i32,
  alpha_cutoff: f32,
  clearcoat_factor: f32,
  clearcoat_roughness_factor: f32,
  clearcoat_normal_scale: f32,
  anisotropy_strength: f32,
  anisotropy_rotation: f32,
  parallax_scale: f32,
  sheen_color_factor: vec4f,
  main_texture_transform: mat2x3f,
  normal_texture_transform: mat2x3f,
  metallic_texture_transform: mat2x3f,
  roughness_texture_transform: mat2x3f,
  occlusion_texture_transform: mat2x3f,
  emissive_texture_transform: mat2x3f,
  transmission_texture_transform: mat2x3f,
  thickness_texture_transform: mat2x3f,
  clearcoat_texture_transform: mat2x3f,
  clearcoat_roughness_texture_transform: mat2x3f,
  clearcoat_normal_texture_transform: mat2x3f,
  sheen_color_texture_transform: mat2x3f,
  sheen_roughness_texture_transform: mat2x3f,
  anisotropy_texture_transform: mat2x3f,
  height_texture_transform: mat2x3f,
}

struct PBRInput {
  ndotv: f32,
  ndotl: f32,
  ndoth: f32,
  hdotv: f32,
  tdotv: f32,
  bdotv: f32,
  tdotl: f32,
  bdotl: f32,
  tdoth: f32,
  bdoth: f32,
}

struct PBRProperties {
  normal: vec3f,
  albedo: vec3f,
  emissive: vec3f,
  opacity: f32,
  metallic: f32,
  roughness: f32,
  ambient_occlusion: f32,
  reflection_strength: f32,
  transmission: f32,
  thickness: f32,
  ior: f32,
  clearcoat_normal: vec3f,
  clearcoat: f32,
  clearcoat_roughness: f32,
  sheen_color: vec3f,
  sheen_roughness: f32,
  anisotropy_tangent: vec3f,
  anisotropy_bitangent: vec3f,
  anisotropy_strength: f32,
}

@group(1) @binding(0) var<uniform> material: StandardMaterial;

fn get_uv(uv: vec2f, uvb: vec2f, channel: i32, transform: mat2x3f) -> vec2f {
  var source_uv = uv;
  @if(!VERTEX_UVS && VERTEX_UVB) { source_uv = uvb; }
  @if(VERTEX_UVB) {
    if ((material.uv_channels & channel) != 0) { source_uv = uvb; }
  }
  return vec2f(transform[0].x * source_uv.x + transform[0].y * source_uv.y + transform[0].z,
    transform[1].x * source_uv.x + transform[1].y * source_uv.y + transform[1].z);
}

fn geometric_normal(position: vec3f) -> vec3f {
  return normalize(cross(dpdx(position), dpdy(position)));
}

fn transformed_tangent_space(tangent_space: mat3x3f, transform: mat2x3f) -> mat3x3f {
  let a = transform[0].x;
  let c = transform[0].y;
  let b = transform[1].x;
  let d = transform[1].y;
  let determinant = a * d - b * c;
  if (abs(determinant) < 1e-8) { return tangent_space; }
  let orientation = sign(determinant);
  let tangent = normalize(orientation * (d * tangent_space[0] - b * tangent_space[1]));
  let bitangent = normalize(orientation * (-c * tangent_space[0] + a * tangent_space[1]));
  return mat3x3f(tangent, bitangent, tangent_space[2]);
}

fn fresnel_schlick(hdotv: f32, f0: vec3f) -> vec3f {
  return f0 + (vec3f(1.0) - f0) * pow(clamp(1.0 - hdotv, 0.0, 1.0), 5.0);
}

fn ggx_distribution(ndoth: f32, roughness: f32) -> f32 {
  let a = roughness * roughness;
  let a2 = a * a;
  let d = ndoth * ndoth * (a2 - 1.0) + 1.0;
  return a2 / (3.14159265359 * d * d);
}

fn geometry_schlick(ndotv: f32, roughness: f32) -> f32 {
  let r = roughness + 1.0;
  let k = r * r / 8.0;
  return ndotv / (ndotv * (1.0 - k) + k);
}

fn sheen_distribution(ndoth: f32, roughness: f32) -> f32 {
  let alpha_g = max(roughness * roughness, 0.0001);
  let inv_r = 1.0 / alpha_g;
  let sin2h = max(1.0 - ndoth * ndoth, 0.0);
  return (2.0 + inv_r) * pow(sin2h, inv_r * 0.5) / (2.0 * 3.14159265359);
}

fn sheen_lambda(cos_theta: f32, alpha_g: f32) -> f32 {
  let one_minus_alpha_sq = (1.0 - alpha_g) * (1.0 - alpha_g);
  let a = mix(21.5473, 25.3245, one_minus_alpha_sq);
  let b = mix(3.82987, 3.32435, one_minus_alpha_sq);
  let c = mix(0.19823, 0.16801, one_minus_alpha_sq);
  let d = mix(-1.97760, -1.27393, one_minus_alpha_sq);
  let e = mix(-4.32054, -4.85967, one_minus_alpha_sq);
  let x = abs(cos_theta);
  let l = a / (1.0 + b * pow(x, c)) + d * x + e;
  if (x < 0.5) { return exp(l); }
  let l_half = a / (1.0 + b * pow(0.5, c)) + d * 0.5 + e;
  let l_complement = a / (1.0 + b * pow(1.0 - x, c)) + d * (1.0 - x) + e;
  return exp(2.0 * l_half - l_complement);
}

fn sheen_visibility(ndotv: f32, ndotl: f32, roughness: f32) -> f32 {
  let alpha_g = max(roughness * roughness, 0.0001);
  let lambda_v = sheen_lambda(ndotv, alpha_g);
  let lambda_l = sheen_lambda(ndotl, alpha_g);
  return 1.0 / max((1.0 + lambda_v + lambda_l) * 4.0 * ndotv * ndotl, 0.0001);
}

fn brdf(properties: PBRProperties, input: PBRInput) -> vec3f {
  let f0 = mix(vec3f(0.04), properties.albedo, properties.metallic);
  let fresnel = fresnel_schlick(input.hdotv, f0);
  let isotropic_distribution = ggx_distribution(input.ndoth, properties.roughness);
  let isotropic_geometry = geometry_schlick(input.ndotv, properties.roughness) * geometry_schlick(input.ndotl, properties.roughness);
  var specular = isotropic_distribution * isotropic_geometry * fresnel / (4.0 * input.ndotv * input.ndotl + 0.0001);
  @if(ANISOTROPY && VERTEX_TANGENTS) {
    if (properties.anisotropy_strength > 0.0) {
      let alpha_roughness = properties.roughness * properties.roughness;
      let alpha_t = mix(alpha_roughness, 1.0, properties.anisotropy_strength * properties.anisotropy_strength);
      let alpha_b = alpha_roughness;
      let alpha_product = alpha_t * alpha_b;
      let f = vec3f(
        alpha_b * input.tdoth,
        alpha_t * input.bdoth,
        alpha_product * input.ndoth
      );
      let distribution_weight = alpha_product / max(dot(f, f), 0.000001);
      let distribution = alpha_product * distribution_weight * distribution_weight / 3.14159265359;
      let ggx_v = input.ndotl * length(vec3f(alpha_t * input.tdotv, alpha_b * input.bdotv, input.ndotv));
      let ggx_l = input.ndotv * length(vec3f(alpha_t * input.tdotl, alpha_b * input.bdotl, input.ndotl));
      let visibility = clamp(0.5 / max(ggx_v + ggx_l, 0.0001), 0.0, 1.0);
      specular = distribution * visibility * fresnel;
    }
  }
  let diffuse = (vec3f(1.0) - fresnel) * (1.0 - properties.metallic) * properties.albedo / 3.14159265359;
  return diffuse + specular;
}

fn direct_brdf(properties: PBRProperties, input: PBRInput, view: vec3f, light: vec3f) -> vec3f {
  var base = brdf(properties, input) * input.ndotl;
  @if(SHEEN) {
    let distribution = sheen_distribution(input.ndoth, properties.sheen_roughness);
    let visibility = sheen_visibility(input.ndotv, input.ndotl, properties.sheen_roughness);
    base += properties.sheen_color * distribution * visibility * input.ndotl;
  }
  @if(CLEARCOAT) {
    let normal = normalize(properties.clearcoat_normal);
    let half_vector = normalize(view + light);
    let ndotv = max(abs(dot(normal, view)), 0.0001);
    let ndotl = max(abs(dot(normal, light)), 0.0001);
    let ndoth = max(dot(normal, half_vector), 0.0);
    let distribution = ggx_distribution(ndoth, properties.clearcoat_roughness);
    let geometry = geometry_schlick(ndotv, properties.clearcoat_roughness) * geometry_schlick(ndotl, properties.clearcoat_roughness);
    let coat = distribution * geometry / (4.0 * ndotv * ndotl + 0.0001);
    let coat_fresnel = 0.04 + 0.96 * pow(1.0 - ndotv, 5.0);
    let weight = properties.clearcoat * coat_fresnel;
    return mix(base, vec3f(coat * ndotl), weight);
  }
  return base;
}

fn calculate_input(normal: vec3f, view: vec3f, light: vec3f, tangent: vec3f, bitangent: vec3f) -> PBRInput {
  let half_vector = normalize(view + light);
  return PBRInput(
    max(dot(normal, view), 0.0),
    max(dot(normal, light), 0.0),
    max(dot(normal, half_vector), 0.0),
    max(dot(half_vector, view), 0.0),
    dot(tangent, view), dot(bitangent, view),
    dot(tangent, light), dot(bitangent, light),
    dot(tangent, half_vector), dot(bitangent, half_vector)
  );
}

fn sample_reflection_direction(direction: vec3f, roughness: f32) -> vec3f {
  let dimensions = textureDimensions(specular_environment, 0);
  let levels = max(log2(f32(max(dimensions.x, dimensions.y))), 0.0);
  return textureSampleLevel(specular_environment, specular_environment_sampler, direction, roughness * levels).rgb;
}

fn sample_reflection(normal: vec3f, view: vec3f, roughness: f32) -> vec3f {
  return sample_reflection_direction(reflect(-view, normal), roughness);
}

fn sample_refraction(normal: vec3f, view: vec3f, roughness: f32, ior: f32) -> vec3f {
  let direction = refract(-view, normal, 1.0 / ior);
  if (dot(direction, direction) <= 0.0) { return vec3f(0.0); }
  let dimensions = textureDimensions(specular_environment, 0);
  let levels = max(log2(f32(max(dimensions.x, dimensions.y))), 0.0);
  return textureSampleLevel(specular_environment, specular_environment_sampler, direction, roughness * levels).rgb;
}

fn parallax_occlusion_offset(base_uv: vec2f, view_direction: vec3f, normal: vec3f, tangent: vec4f) -> vec2f {
  @if(PARALLAX_OCCLUSION && VERTEX_TANGENTS) {
    let t = normalize(tangent.xyz - normal * dot(normal, tangent.xyz));
    let b = normalize(cross(normal, t)) * tangent.w;
    let view = normalize(view_direction);
    let view_ts = vec3f(dot(view, t), dot(view, b), dot(view, normal));
    let view_z = max(abs(view_ts.z), 0.05);
    let layer_count = mix(8.0, 24.0, 1.0 - clamp(view_z, 0.0, 1.0));
    let layer_depth = 1.0 / layer_count;
    let delta_uv = view_ts.xy / view_z * (material.parallax_scale / layer_count);
    var current_uv = base_uv;
    var current_layer_depth = 0.0;
    var current_height = 1.0 - textureSampleLevel(height_texture, height_texture_sampler, get_uv(current_uv, current_uv, 16384, material.height_texture_transform), 0.0).r;
    var previous_uv = current_uv;
    var previous_layer_depth = current_layer_depth;
    var previous_height = current_height;
    loop {
      if (current_layer_depth >= current_height || current_layer_depth >= 1.0) { break; }
      previous_uv = current_uv;
      previous_layer_depth = current_layer_depth;
      previous_height = current_height;
      current_uv -= delta_uv;
      current_layer_depth += layer_depth;
      current_height = 1.0 - textureSampleLevel(height_texture, height_texture_sampler, get_uv(current_uv, current_uv, 16384, material.height_texture_transform), 0.0).r;
    }
    let after_depth = current_height - current_layer_depth;
    let before_depth = previous_height - previous_layer_depth;
    let blend_denominator = after_depth - before_depth;
    let blend = clamp(after_depth / select(blend_denominator, 0.00001, abs(blend_denominator) < 0.00001), 0.0, 1.0);
    return mix(current_uv, previous_uv, blend) - base_uv;
  }
  return vec2f(0.0);
}

fn calculate_properties(
  v_color: vec4f,
  uv: vec2f,
  uvb: vec2f,
  position: vec3f,
  vertex_normal: vec3f,
  tangent: vec4f,
) -> PBRProperties {
  var p = PBRProperties(
    vec3f(0.0), material.color.rgb, material.emissive_color, material.color.a,
    material.metallic, material.roughness, 1.0, material.reflection_strength,
    material.transmission, material.thickness, max(material.ior, 1.0),
    vec3f(0.0), clamp(material.clearcoat_factor, 0.0, 1.0),
    clamp(material.clearcoat_roughness_factor, 0.05, 1.0),
    vec3f(0.0), 0.0, vec3f(1.0, 0.0, 0.0), vec3f(0.0, 1.0, 0.0), 0.0
  );
  @if(VERTEX_COLORS) { p.albedo *= v_color.rgb; p.opacity *= v_color.a; }

  let main_sample = textureSample(mainTexture, mainTexture_sampler, get_uv(uv, uvb, 1, material.main_texture_transform));
  p.albedo *= quick_sRGB_to_linear(main_sample.rgb);
  p.opacity *= main_sample.a;
  p.metallic *= textureSample(metallic_texture, metallic_texture_sampler, get_uv(uv, uvb, 4, material.metallic_texture_transform)).b;
  p.roughness *= textureSample(roughness_texture, roughness_texture_sampler, get_uv(uv, uvb, 8, material.roughness_texture_transform)).g;
  let occlusion = textureSample(occlusion_texture, occlusion_texture_sampler, get_uv(uv, uvb, 16, material.occlusion_texture_transform)).r;
  p.ambient_occlusion = mix(1.0, occlusion, material.ambient_occlusion_strength);
  p.emissive *= quick_sRGB_to_linear(textureSample(emissive_texture, emissive_texture_sampler, get_uv(uv, uvb, 32, material.emissive_texture_transform)).rgb);
  @if(SHEEN) {
    p.sheen_color = material.sheen_color_factor.rgb * quick_sRGB_to_linear(textureSample(sheen_color_texture, sheen_color_texture_sampler, get_uv(uv, uvb, 2048, material.sheen_color_texture_transform)).rgb);
    p.sheen_roughness = material.sheen_color_factor.a * textureSample(sheen_roughness_texture, sheen_roughness_texture_sampler, get_uv(uv, uvb, 4096, material.sheen_roughness_texture_transform)).a;
    p.sheen_roughness = clamp(p.sheen_roughness, 0.07, 1.0);
  }
  @if(CLEARCOAT) {
    p.clearcoat *= textureSample(clearcoat_texture, clearcoat_texture_sampler, get_uv(uv, uvb, 256, material.clearcoat_texture_transform)).r;
    p.clearcoat_roughness *= textureSample(clearcoat_roughness_texture, clearcoat_roughness_texture_sampler, get_uv(uv, uvb, 512, material.clearcoat_roughness_texture_transform)).g;
  }

  p.metallic = clamp(p.metallic, 0.0, 1.0);
  p.roughness = clamp(p.roughness, 0.05, 1.0);
  p.reflection_strength = clamp(p.reflection_strength, 0.0, 1.0);
  p.transmission = clamp(p.transmission, 0.0, 1.0) * (1.0 - p.metallic);
  p.transmission *= textureSample(transmission_texture, transmission_texture_sampler, get_uv(uv, uvb, 64, material.transmission_texture_transform)).r;
  p.thickness *= textureSample(thickness_texture, thickness_texture_sampler, get_uv(uv, uvb, 128, material.thickness_texture_transform)).r;
  p.transmission = clamp(p.transmission, 0.0, 1.0);
  p.thickness = max(p.thickness, 0.0);
  var normal = geometric_normal(position);
  @if(VERTEX_NORMALS) { normal = normalize(vertex_normal); }
  p.normal = normal;
  p.clearcoat_normal = normal;
  @if(VERTEX_TANGENTS) {
    let t = normalize(tangent.xyz);
    let b = cross(normal, t) * tangent.w;
    let tangent_space = mat3x3f(t, b, normal);
    let surface_normal = textureSample(normal_texture, normal_texture_sampler, get_uv(uv, uvb, 2, material.normal_texture_transform)).rgb * 2.0 - vec3f(1.0);
    p.normal = normalize(transformed_tangent_space(tangent_space, material.normal_texture_transform) * surface_normal);
    @if(CLEARCOAT_NORMAL) {
      var coat_normal = textureSample(clearcoat_normal_texture, clearcoat_normal_texture_sampler, get_uv(uv, uvb, 1024, material.clearcoat_normal_texture_transform)).rgb * 2.0 - vec3f(1.0);
      coat_normal = vec3f(coat_normal.xy * material.clearcoat_normal_scale, coat_normal.z);
      p.clearcoat_normal = normalize(transformed_tangent_space(tangent_space, material.clearcoat_normal_texture_transform) * coat_normal);
    }
    @if(ANISOTROPY) {
      var direction = vec2f(1.0, 0.0);
      p.anisotropy_strength = clamp(material.anisotropy_strength, 0.0, 1.0);
      @if(ANISOTROPY_TEXTURE) {
        let anisotropy_sample = textureSample(anisotropy_texture, anisotropy_texture_sampler, get_uv(uv, uvb, 8192, material.anisotropy_texture_transform));
        direction = anisotropy_sample.rg * 2.0 - vec2f(1.0);
        p.anisotropy_strength *= anisotropy_sample.b;
      }
      if (dot(direction, direction) < 0.0001) { direction = vec2f(1.0, 0.0); }
      direction = normalize(direction);
      let rotation_cos = cos(material.anisotropy_rotation);
      let rotation_sin = sin(material.anisotropy_rotation);
      direction = vec2f(
        rotation_cos * direction.x - rotation_sin * direction.y,
        rotation_sin * direction.x + rotation_cos * direction.y
      );
      let base_tangent = normalize(tangent.xyz - p.normal * dot(p.normal, tangent.xyz));
      let base_bitangent = normalize(cross(p.normal, base_tangent)) * tangent.w;
      p.anisotropy_tangent = normalize(base_tangent * direction.x + base_bitangent * direction.y);
      p.anisotropy_bitangent = normalize(cross(p.normal, p.anisotropy_tangent));
    }
  }
  return p;
}

fn main_color(p: PBRProperties, position: vec3f, camera_direction: vec3f) -> vec4f {
  @if(UNLIT) { return vec4f(p.albedo, p.opacity); }
  let n = normalize(p.normal);
  let v = normalize(camera_direction);
  var direct = vec3f(0.0);
  var ambient_irradiance = vec3f(0.0);
  for (var i = 0; i < lights.count; i += 1) {
    let light = lights.values[u32(i)];
    let light_kind = get_light_kind(light);
    if (light_kind == AMBIENT_LIGHT_KIND) {
      let ambient_light = get_ambient_light(light);
      ambient_irradiance += ambient_light.color.rgb * ambient_light.intensity;
    } else if (light_kind == DIRECTIONAL_LIGHT_KIND) {
      let directional_light = get_directional_light(light);
      let direction = directional_light.direction;
      let l = -direction;
      let input = calculate_input(n, v, l, p.anisotropy_tangent, p.anisotropy_bitangent);
      var irradiance = directional_light.color.rgb * directional_light.illuminance;
      @if(SHADOWS) {
        if (directional_light.shadow_index != -1) {
          irradiance *= shadow_contribution_cascaded(camera, directional_light.shadow_index, directional_light.shadow_cascade_count, position, input.ndotl);
        }
      }
      direct += direct_brdf(p, input, v, l) * irradiance;
    }
  }
  @if(CLUSTERED_LIGHTING) {
    let cluster_index = get_cluster_index(camera, position);
    let cluster_item_range = get_cluster_item_range(cluster_index);
    for (var i = 0u; i < cluster_item_range.y; i += 1u) {
      let item_index = get_cluster_item_index(cluster_item_range.x + i);
      let light = get_cluster_item(item_index);
      let delta = light.position - position;
      let distance = length(delta);
      let l = delta / distance;
      let input = calculate_input(n, v, l, p.anisotropy_tangent, p.anisotropy_bitangent);
      var attenuation = 0.0;
      if (light.kind == 0) {
        attenuation = attenuate_punctual_light(distance, light.range, light.intensity, light.decay);
      } else if (light.kind == 1) {
        attenuation = attenuate_spot_light(light, l, distance);
      }
      var irradiance = light.color.rgb * attenuation;
      @if(SHADOWS) {
        if (light.shadow_index != -1) {
          if (light.kind == 1) {
            irradiance *= shadow_contribution_spot(light.shadow_index, position, input.ndotl);
          } else {
            irradiance *= shadow_contribution_cube(light.shadow_index, position, input.ndotl);
          }
        }
      }
      direct += direct_brdf(p, input, v, l) * irradiance;
    }
  }
  @else {
    let cluster_item_count = get_cluster_item_count();
    for (var i = 0u; i < cluster_item_count; i += 1u) {
      let light = get_cluster_item(i);
      let delta = light.position - position;
      let distance = length(delta);
      let l = delta / distance;
      let input = calculate_input(n, v, l, p.anisotropy_tangent, p.anisotropy_bitangent);
      var attenuation = 0.0;
      if (light.kind == 0) {
        attenuation = attenuate_punctual_light(distance, light.range, light.intensity, light.decay);
      } else if (light.kind == 1) {
        attenuation = attenuate_spot_light(light, l, distance);
      }
      var irradiance = light.color.rgb * attenuation;
      @if(SHADOWS) {
        if (light.shadow_index != -1) {
          if (light.kind == 1) {
            irradiance *= shadow_contribution_spot(light.shadow_index, position, input.ndotl);
          } else {
            irradiance *= shadow_contribution_cube(light.shadow_index, position, input.ndotl);
          }
        }
      }
      direct += direct_brdf(p, input, v, l) * irradiance;
    }
  }
  let diffuse_ibl = textureSample(diffuse_environment, diffuse_environment_sampler, n).rgb;
  var ambient = p.albedo * ambient_irradiance;
  ambient += diffuse_ibl * p.albedo * (1.0 - p.metallic);
  ambient *= p.ambient_occlusion;
  let f0 = mix(vec3f(0.04), p.albedo, p.metallic);
  let fresnel = fresnel_schlick(max(dot(n, v), 0.0), f0) * p.reflection_strength;
  var reflection_direction = reflect(-v, n);
  @if(ANISOTROPY && VERTEX_TANGENTS) {
    if (p.anisotropy_strength > 0.0) {
      var bent_normal = cross(cross(p.anisotropy_bitangent, v), p.anisotropy_bitangent);
      if (dot(bent_normal, bent_normal) < 0.0001) { bent_normal = n; }
      bent_normal = normalize(bent_normal);
      let blend = pow(1.0 - p.anisotropy_strength * (1.0 - p.roughness), 4.0);
      bent_normal = normalize(mix(bent_normal, n, blend));
      reflection_direction = reflect(-v, bent_normal);
      reflection_direction = normalize(mix(reflection_direction, bent_normal, p.roughness * p.roughness));
    }
  }
  let reflection = sample_reflection_direction(reflection_direction, p.roughness) * fresnel;
  var sheen_reflection = vec3f(0.0);
  @if(SHEEN) {
    let grazing = pow(1.0 - max(dot(n, v), 0.0), 5.0);
    sheen_reflection = sample_reflection(n, v, p.sheen_roughness) * p.sheen_color * grazing;
  }
  var refraction = sample_refraction(n, v, p.roughness, p.ior);
  let transmission = p.transmission * exp(-p.thickness) * (1.0 - max(max(fresnel.r, fresnel.g), fresnel.b));
  var emissive_exitance = p.emissive * material.emissive_intensity;
  var ambient_exitance = ambient;
  var surface_exitance = emissive_exitance + ambient_exitance + direct;
  @if(CLEARCOAT) {
    let coat_fresnel = 0.04 + 0.96 * pow(1.0 - abs(dot(normalize(p.clearcoat_normal), v)), 5.0);
    let coat_weight = p.clearcoat * coat_fresnel;
    emissive_exitance *= 1.0 - coat_weight;
    ambient_exitance *= 1.0 - coat_weight;
    surface_exitance = emissive_exitance + ambient_exitance + direct;
    refraction *= 1.0 - coat_weight;
    let color = mix(surface_exitance, refraction, transmission);
    let base_reflection = (reflection + sheen_reflection) * (1.0 - coat_weight);
    let coat_reflection = sample_reflection(normalize(p.clearcoat_normal), v, p.clearcoat_roughness) * coat_weight;
    return vec4f(color + base_reflection + coat_reflection, p.opacity);
  }
  return vec4f(mix(surface_exitance, refraction, transmission) + reflection + sheen_reflection, p.opacity);
}

@fragment
fn main(
  @location(0) position: vec3f,
  @if(VERTEX_COLORS) @location(1) vertex_color: vec4f,
  @if(VERTEX_UVS) @location(2) vertex_uv: vec2f,
  @if(VERTEX_UVB) @location(3) vertex_uvb: vec2f,
  @if(VERTEX_NORMALS) @location(4) input_normal: vec3f,
  @if(VERTEX_TANGENTS) @location(5) input_tangent: vec4f,
  @location(6) camera_direction: vec3f,
) -> @location(0) vec4f {
  var v_color = vec4f(1.0);
  var uv = vec2f(0.0);
  var uvb = vec2f(0.0);
  var vertex_normal = vec3f(0.0, 0.0, 1.0);
  var tangent = vec4f(1.0, 0.0, 0.0, 1.0);
  @if(VERTEX_COLORS) { v_color = vertex_color; }
  @if(VERTEX_UVS) { uv = vertex_uv; }
  @if(VERTEX_UVB) { uvb = vertex_uvb; }
  @if(VERTEX_NORMALS) { vertex_normal = input_normal; }
  @if(VERTEX_TANGENTS) { tangent = input_tangent; }
  @if(PARALLAX_OCCLUSION && VERTEX_TANGENTS) {
    var parallax_base_uv = uv;
    var apply_parallax_to_uvb = false;
    @if(VERTEX_UVB) {
      apply_parallax_to_uvb = (material.uv_channels & 16384) != 0;
      @if(!VERTEX_UVS) { apply_parallax_to_uvb = true; }
      if (apply_parallax_to_uvb) { parallax_base_uv = uvb; }
    }
    var parallax_normal = geometric_normal(position);
    @if(VERTEX_NORMALS) { parallax_normal = normalize(vertex_normal); }
    let offset = parallax_occlusion_offset(parallax_base_uv, camera_direction, parallax_normal, tangent);
    if (apply_parallax_to_uvb) { uvb += offset; }
    if (!apply_parallax_to_uvb) { uv += offset; }
  }
  var properties = calculate_properties(v_color, uv, uvb, position, vertex_normal, tangent);
  @if(ALPHA_MASK_MODE) {
    if (properties.opacity < material.alpha_cutoff) { discard; }
  }
  let material_opacity = properties.opacity;
  properties.opacity = 1.0;
  @if(ALPHA_TRANSPARENT_MODE) { properties.opacity = material_opacity; }
  return main_color(properties, position, camera_direction);
}
