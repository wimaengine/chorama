#include <math>
#include <color>
#include <common>
#include <light>

struct PBRInput {
  float NdotL;
  float NdotV;
  float NdotH;
  float HdotV;
};

struct PBRProperties {
  vec3 normal;
#ifdef CLEARCOAT
  vec3 clearcoat_normal;
  float clearcoat;
  float clearcoat_roughness;
#endif
  vec3 albedo;
  vec3 emissive;
  float opacity;
  float metallic;
  float roughness; 
  float ambient_occlusion;
  float reflection_strength;
  float transmission;
  float thickness;
  float ior;
};

struct StandardMaterial {
  vec4 color;
  float metallic;
  float roughness;
  float ambient_occlusion_strength;
  vec3 emissive_color;
  float emissive_intensity;
  float reflection_strength;
  float transmission;
  float thickness;
  float ior;
  int uv_channels;
  float alpha_cutoff;
  float clearcoat_factor;
  float clearcoat_roughness_factor;
  float clearcoat_normal_scale;
  mat2x3 main_texture_transform;
  mat2x3 normal_texture_transform;
  mat2x3 metallic_texture_transform;
  mat2x3 roughness_texture_transform;
  mat2x3 occlusion_texture_transform;
  mat2x3 emissive_texture_transform;
  mat2x3 transmission_texture_transform;
  mat2x3 thickness_texture_transform;
  mat2x3 clearcoat_texture_transform;
  mat2x3 clearcoat_roughness_texture_transform;
  mat2x3 clearcoat_normal_texture_transform;
};

in vec3 v_position;
#ifdef VERTEX_UVS
  in vec2 v_uv;
#endif
#ifdef VERTEX_UVB
  in vec2 v_uvb;
#endif
#ifdef VERTEX_COLORS
  in vec4 v_color;
#endif
#ifdef VERTEX_NORMALS
  in vec3 v_normal;
#endif
#ifdef VERTEX_TANGENTS
  in vec4 v_tangent;
#endif
in vec3 cam_direction;

uniform MaterialBlock {
  StandardMaterial material;
};
uniform AmbientLightBlock {
  AmbientLight ambient_light;
};
uniform DirectionalLightBlock {
  DirectionalLights directional_lights;
};
uniform PointLightBlock {
  PointLights point_lights;
};
uniform SpotLightBlock {
  SpotLights spot_lights;
};
#ifdef MAX_SHADOW_CASTERS
  uniform sampler2DArray shadow_atlas;
#endif
uniform sampler2D mainTexture;
uniform sampler2D normal_texture;
uniform sampler2D occlusion_texture;
uniform sampler2D roughness_texture;
uniform sampler2D metallic_texture;
uniform sampler2D transmission_texture;
uniform sampler2D thickness_texture;
#ifdef CLEARCOAT
  uniform sampler2D clearcoat_texture;
  uniform sampler2D clearcoat_roughness_texture;
#endif
#ifdef CLEARCOAT_NORMAL
  uniform sampler2D clearcoat_normal_texture;
#endif
uniform sampler2D emissive_texture;
uniform samplerCube diffuse_environment;
uniform samplerCube specular_environment;

vec3 calculate_geometric_normal(vec3 position) {
  return normalize(cross(dFdx(position), dFdy(position)));
}

out vec4 fragment_color;

const int UV_CHANNEL_MAIN = 1;
const int UV_CHANNEL_NORMAL = 2;
const int UV_CHANNEL_METALLIC = 4;
const int UV_CHANNEL_ROUGHNESS = 8;
const int UV_CHANNEL_OCCLUSION = 16;
const int UV_CHANNEL_EMISSIVE = 32;
const int UV_CHANNEL_TRANSMISSION = 64;
const int UV_CHANNEL_THICKNESS = 128;
const int UV_CHANNEL_CLEARCOAT = 256;
const int UV_CHANNEL_CLEARCOAT_ROUGHNESS = 512;
const int UV_CHANNEL_CLEARCOAT_NORMAL = 1024;

vec2 get_uv(StandardMaterial material, int channel_flag, mat2x3 uv_transform) {
  #ifdef VERTEX_UVB
    if ((material.uv_channels & channel_flag) != 0) return vec3(v_uvb, 1.0) * uv_transform;
  #endif
  #ifdef VERTEX_UVS
    return vec3(v_uv, 1.0) * uv_transform;
  #elif defined(VERTEX_UVB)
    return vec3(v_uvb, 1.0) * uv_transform;
  #else
    return vec3(0.0, 0.0, 1.0) * uv_transform;
  #endif
}

mat3 get_transformed_tangent_space(mat3 tangent_space, mat2x3 uv_transform) {
  // Tangent and bitangent are derivatives with respect to the original UVs.
  // Convert them to derivatives with respect to the transformed UVs.
  float a = uv_transform[0][0];
  float c = uv_transform[0][1];
  float b = uv_transform[1][0];
  float d = uv_transform[1][1];
  float determinant = a * d - b * c;
  if (abs(determinant) < 1e-8) return tangent_space;

  float orientation = sign(determinant);
  vec3 tangent = normalize(orientation * (d * tangent_space[0] - b * tangent_space[1]));
  vec3 bitangent = normalize(orientation * (-c * tangent_space[0] + a * tangent_space[1]));
  return mat3(tangent, bitangent, tangent_space[2]);
}

vec3 fresnel_schlick(float HdotV, vec3 F0){
  return F0 + (1.0 - F0) * pow(clamp(1.0 - HdotV, 0.0, 1.0), 5.0);
}

float environment_lod(float roughness) {
  ivec2 env_size = textureSize(specular_environment, 0);
  float levels = max(log2(float(max(env_size.x, env_size.y))), 0.0);
  return roughness * levels;
}

vec3 sample_environment_reflection(vec3 N, vec3 V, float roughness) {
  vec3 reflection_direction = reflect(-V, N);
  return textureLod(specular_environment, reflection_direction, environment_lod(roughness)).rgb;
}

vec3 sample_environment_refraction(vec3 N, vec3 V, float roughness, float ior) {
  vec3 refraction_direction = refract(-V, N, 1.0 / ior);

  if (dot(refraction_direction, refraction_direction) <= 0.0) {
    return vec3(0.0);
  }

  return textureLod(specular_environment, refraction_direction, environment_lod(roughness)).rgb;
}

// Also the Trowbridge-Rietz normal distribution function
float GGX_normal_distribution(float NdotH, float roughness){
  float a = roughness * roughness;
  float a2 = a * a;
  float NdotH2 = NdotH * NdotH;  
  float denom = (NdotH2 * (a2 - 1.0) + 1.0);
  denom = PI * denom * denom;

  return a2 / denom;
}

float geometry_schlickGGX(float NdotV, float roughness){
  float r = (roughness + 1.0);
  float k = (r * r) / 8.0;
  float denom = NdotV * (1.0 - k) + k;

  return NdotV / denom;
}

float geometry_smith(float NdotV, float NdotL, float roughness){
  float ggx2 = geometry_schlickGGX(NdotV, roughness);
  float ggx1 = geometry_schlickGGX(NdotL, roughness);

  return ggx1 * ggx2;
}

vec3 cook_torrance_BRDF(PBRProperties pbr_properties, PBRInput pbr_input){
  vec3 F0 = mix(vec3(0.04), pbr_properties.albedo, pbr_properties.metallic);
  vec3 F = fresnel_schlick(pbr_input.HdotV, F0);

  float NDF = GGX_normal_distribution(pbr_input.NdotH, pbr_properties.roughness);
  float G = geometry_smith(pbr_input.NdotV, pbr_input.NdotL, pbr_properties.roughness);

  vec3 numerator = NDF * G * F;
  float denominator = 4.0 * pbr_input.NdotV * pbr_input.NdotL  + 0.0001;
  vec3 specular = numerator / denominator;
  vec3 kS = F;
  vec3 kD = (vec3(1.0) - kS) * (1.0 - pbr_properties.metallic);

  return (kD * pbr_properties.albedo / PI + specular);
}

#ifdef CLEARCOAT
float clearcoat_fresnel(PBRProperties pbr_properties, vec3 V) {
  float NdotV = abs(dot(normalize(pbr_properties.clearcoat_normal), V));
  return 0.04 + 0.96 * pow(1.0 - NdotV, 5.0);
}

float clearcoat_weight(PBRProperties pbr_properties, vec3 V) {
  return pbr_properties.clearcoat * clearcoat_fresnel(pbr_properties, V);
}

vec3 layer_clearcoat(
  PBRProperties pbr_properties,
  vec3 base_brdf,
  vec3 V,
  vec3 L,
  float base_NdotL
) {
  if (base_NdotL <= 0.0) {
    return vec3(0.0);
  }

  vec3 N = normalize(pbr_properties.clearcoat_normal);
  vec3 H = normalize(V + L);
  float NdotV = max(abs(dot(N, V)), 0.0001);
  float NdotL = max(abs(dot(N, L)), 0.0001);
  float NdotH = max(dot(N, H), 0.0);
  float clearcoat_distribution = GGX_normal_distribution(NdotH, pbr_properties.clearcoat_roughness);
  float clearcoat_geometry = geometry_smith(NdotV, NdotL, pbr_properties.clearcoat_roughness);
  float clearcoat_brdf = clearcoat_distribution * clearcoat_geometry / (4.0 * NdotV * NdotL + 0.0001);
  float weight = clearcoat_weight(pbr_properties, V);

  return mix(base_brdf * base_NdotL, vec3(clearcoat_brdf * NdotL), weight);
}
#endif

PBRInput calculate_pbr_input(vec3 N, vec3 V, vec3 L, vec3 H){
  PBRInput pbr_input;

  pbr_input.NdotV = max(dot(N, V), 0.0);
  pbr_input.NdotL = max(dot(N, L), 0.0);
  pbr_input.NdotH = max(dot(N, H), 0.0);
  pbr_input.HdotV = max(dot(H, V), 0.0);

  return pbr_input;
}

PBRProperties calculate_pbr_properties(){
  PBRProperties properties;

  properties.albedo = material.color.rgb;
  properties.emissive = material.emissive_color;
  properties.opacity = material.color.a;
  properties.metallic = material.metallic;
  properties.roughness = material.roughness;
  properties.ambient_occlusion = 1.0;
  properties.reflection_strength = material.reflection_strength;
  properties.transmission = material.transmission;
  properties.thickness = material.thickness;
  properties.ior = max(material.ior, 1.0);
#ifdef CLEARCOAT
  properties.clearcoat = clamp(material.clearcoat_factor, 0.0, 1.0);
  properties.clearcoat_roughness = clamp(material.clearcoat_roughness_factor, 0.05, 1.0);
#endif

  #ifdef VERTEX_COLORS
    properties.albedo *= v_color.rgb;
    properties.opacity *= v_color.a;
  #endif
  vec4 albedo_texture_color = texture(mainTexture, get_uv(material, UV_CHANNEL_MAIN, material.main_texture_transform));
  properties.albedo *= quick_sRGB_to_linear(albedo_texture_color.rgb);
  properties.opacity *= albedo_texture_color.a;

  vec4 metallic_texture_color = texture(metallic_texture, get_uv(material, UV_CHANNEL_METALLIC, material.metallic_texture_transform));
  properties.metallic *= metallic_texture_color.b;

  vec4 roughness_texture_color = texture(roughness_texture, get_uv(material, UV_CHANNEL_ROUGHNESS, material.roughness_texture_transform));
  properties.roughness *= roughness_texture_color.g;

  vec4 occlusion_texture_color = texture(occlusion_texture, get_uv(material, UV_CHANNEL_OCCLUSION, material.occlusion_texture_transform));
  properties.ambient_occlusion = mix(1.0, occlusion_texture_color.r, material.ambient_occlusion_strength);

  vec4 emissive_texture_color = texture(emissive_texture, get_uv(material, UV_CHANNEL_EMISSIVE, material.emissive_texture_transform));
  properties.emissive *= quick_sRGB_to_linear(emissive_texture_color.rgb);

  #ifdef CLEARCOAT
    properties.clearcoat *= texture(clearcoat_texture, get_uv(material, UV_CHANNEL_CLEARCOAT, material.clearcoat_texture_transform)).r;
    properties.clearcoat_roughness *= texture(clearcoat_roughness_texture, get_uv(material, UV_CHANNEL_CLEARCOAT_ROUGHNESS, material.clearcoat_roughness_texture_transform)).g;
  #endif

  properties.metallic = clamp(properties.metallic, 0.0, 1.0);
  properties.roughness = clamp(properties.roughness, 0.05, 1.0);
  properties.reflection_strength = clamp(properties.reflection_strength, 0.0, 1.0);
  properties.transmission = clamp(properties.transmission, 0.0, 1.0) * (1.0 - properties.metallic);

  vec4 transmission_texture_color = texture(transmission_texture, get_uv(material, UV_CHANNEL_TRANSMISSION, material.transmission_texture_transform));
  properties.transmission *= transmission_texture_color.r;

  vec4 thickness_texture_color = texture(thickness_texture, get_uv(material, UV_CHANNEL_THICKNESS, material.thickness_texture_transform));
  properties.thickness *= thickness_texture_color.r;

  properties.transmission = clamp(properties.transmission, 0.0, 1.0);
  properties.thickness = max(properties.thickness, 0.0);

  #ifdef VERTEX_NORMALS
    vec3 normal = normalize(v_normal);
  #else
    vec3 normal = calculate_geometric_normal(v_position);
  #endif
  properties.normal = normal;
  #ifdef CLEARCOAT
    properties.clearcoat_normal = normal;
  #endif

  #if defined(VERTEX_TANGENTS)
    vec3 tangent = normalize(v_tangent.xyz);
    vec3 bitangent = cross(normal, tangent) * v_tangent.w;
    mat3 tangent_space = mat3(tangent, bitangent, normal);
    vec3 surface_normal = texture(normal_texture, get_uv(material, UV_CHANNEL_NORMAL, material.normal_texture_transform)).rgb * 2.0 - 1.0;
    properties.normal = get_transformed_tangent_space(tangent_space, material.normal_texture_transform) * surface_normal;
    #ifdef CLEARCOAT_NORMAL
      vec3 clearcoat_surface_normal = texture(clearcoat_normal_texture, get_uv(material, UV_CHANNEL_CLEARCOAT_NORMAL, material.clearcoat_normal_texture_transform)).rgb * 2.0 - 1.0;
      clearcoat_surface_normal.xy *= material.clearcoat_normal_scale;
      properties.clearcoat_normal = normalize(get_transformed_tangent_space(tangent_space, material.clearcoat_normal_texture_transform) * clearcoat_surface_normal);
    #endif
  #endif

  return properties;
}

vec4 calculate_lit_color(PBRProperties pbr_properties) {
  vec3 N = normalize(pbr_properties.normal);
  vec3 V = normalize(cam_direction);
  int directional_light_count = min(directional_lights.count,MAX_DIRECTIONAL_LIGHTS);
  int point_light_count = min(point_lights.count, MAX_POINT_LIGHTS);
  int spot_light_count = min(spot_lights.count,MAX_SPOT_LIGHTS);

#ifdef CLEARCOAT
  float coat_weight = clearcoat_weight(pbr_properties, V);
#endif

  vec3 exitance = vec3(0.0);
  for (int i = 0; i < directional_light_count; i++) {
    DirectionalLight light = directional_lights.lights[i];
    vec3 L = -light.direction;
    vec3 H = normalize(L + V);
    PBRInput pbr_input = calculate_pbr_input(N, V, L, H);
    vec3 irradiance = light.color.rgb * light.illuminance;

    #ifdef MAX_SHADOW_CASTERS
      if(light.shadow_index != -1){
        irradiance *= shadow_contribution_cascaded(light.shadow_index, light.shadow_cascade_count, shadow_atlas, v_position, pbr_input.NdotL);
      }
    #endif      
#ifdef CLEARCOAT
    exitance += layer_clearcoat(
      pbr_properties,
      cook_torrance_BRDF(pbr_properties, pbr_input),
      V,
      L,
      pbr_input.NdotL
    ) * irradiance;
#else
    exitance += cook_torrance_BRDF(pbr_properties, pbr_input) * irradiance * pbr_input.NdotL;
#endif
  }

  for (int i = 0; i < point_light_count; i++) {
    PointLight light = point_lights.lights[i];
    vec3 normal = N;
    vec3 distance_vector = light.position - v_position;
    float distance = length(distance_vector);
    vec3 L = distance_vector / distance;
    vec3 H = normalize(L + V);
    PBRInput pbr_input = calculate_pbr_input(N, V, L, H);
    float attenuation = attenuate_punctual_light(distance, light.range, light.intensity, light.decay);
    vec3 irradiance = light.color.rgb * attenuation;
    
    #ifdef MAX_SHADOW_CASTERS
      if(light.shadow_index != -1){
        irradiance *= shadow_contribution_cube(light.shadow_index, shadow_atlas, v_position, pbr_input.NdotL);
      }
    #endif

#ifdef CLEARCOAT
    exitance += layer_clearcoat(
      pbr_properties,
      cook_torrance_BRDF(pbr_properties, pbr_input),
      V,
      L,
      pbr_input.NdotL
    ) * irradiance;
#else
    exitance += cook_torrance_BRDF(pbr_properties, pbr_input) * irradiance * pbr_input.NdotL;
#endif
  }

  for (int i = 0; i < spot_light_count; i++) {
    SpotLight light = spot_lights.lights[i];
    vec3 normal = N;
    vec3 distance_vector = light.position - v_position;
    float distance = length(distance_vector);
    vec3 L = distance_vector / distance;
    vec3 H = normalize(L + V);
    PBRInput pbr_input = calculate_pbr_input(N, V, L, H);
    float attenuation = attenuate_spot_light(light, L, distance);
    vec3 irradiance = light.color.rgb * attenuation;
    
    #ifdef MAX_SHADOW_CASTERS
      if(light.shadow_index != -1){
        Shadow shadow = shadow_casters[light.shadow_index];
        
        irradiance *= shadow_contribution_2d(shadow, shadow_atlas, v_position, pbr_input.NdotL);
      }
    #endif

#ifdef CLEARCOAT
    exitance += layer_clearcoat(
      pbr_properties,
      cook_torrance_BRDF(pbr_properties, pbr_input),
      V,
      L,
      pbr_input.NdotL
    ) * irradiance;
#else
    exitance += cook_torrance_BRDF(pbr_properties, pbr_input) * irradiance * pbr_input.NdotL;
#endif
  }

  vec3 emissive_exitance = pbr_properties.emissive * material.emissive_intensity;
  vec3 diffuse_irradiance = texture(diffuse_environment, N).rgb;
  vec3 ambient_exitance = pbr_properties.albedo * ambient_light.color.rgb * ambient_light.intensity * pbr_properties.ambient_occlusion;
  ambient_exitance += diffuse_irradiance * pbr_properties.albedo * (1.0 - pbr_properties.metallic) * pbr_properties.ambient_occlusion;
#ifdef CLEARCOAT
  emissive_exitance *= 1.0 - coat_weight;
  ambient_exitance *= 1.0 - coat_weight;
#endif
  vec3 surface_exitance = emissive_exitance + ambient_exitance + exitance;
  vec3 reflection_exitance = sample_environment_reflection(N, V, pbr_properties.roughness);
  vec3 refraction_exitance = sample_environment_refraction(N, V, pbr_properties.roughness, pbr_properties.ior);
  vec3 F0 = mix(vec3(0.04), pbr_properties.albedo, pbr_properties.metallic);
  float NdotV = max(dot(N, V), 0.0);
  vec3 fresnel = fresnel_schlick(NdotV, F0);
  vec3 reflection_mix = fresnel * pbr_properties.reflection_strength;
  float transmission_mix = pbr_properties.transmission * exp(-pbr_properties.thickness) * (1.0 - max(max(fresnel.r, fresnel.g), fresnel.b));
#ifdef CLEARCOAT
  vec3 clearcoat_reflection = sample_environment_reflection(
    normalize(pbr_properties.clearcoat_normal),
    V,
    pbr_properties.clearcoat_roughness
  );
  refraction_exitance *= 1.0 - coat_weight;
  vec3 final_color = mix(surface_exitance, refraction_exitance, transmission_mix);
  final_color += reflection_exitance * reflection_mix * (1.0 - coat_weight);
  final_color += clearcoat_reflection * coat_weight;
#else
  vec3 final_color = mix(surface_exitance, refraction_exitance, transmission_mix);
  final_color += reflection_exitance * reflection_mix;
#endif

  return vec4(final_color, pbr_properties.opacity);
}

vec4 calculate_unlit_color(PBRProperties pbr_properties) {
  return vec4(pbr_properties.albedo, pbr_properties.opacity);
}

void main() {
  PBRProperties pbr_properties = calculate_pbr_properties();
#ifdef ALPHA_MASK_MODE
  if (pbr_properties.opacity < material.alpha_cutoff) {
    discard;
  }
#endif

#ifdef ALPHA_TRANSPARENT_MODE
  float output_opacity = pbr_properties.opacity;
#else
  float output_opacity = 1.0;
#endif
  pbr_properties.opacity = output_opacity;

#ifdef UNLIT
  fragment_color = calculate_unlit_color(pbr_properties);
#else
  fragment_color = calculate_lit_color(pbr_properties);
#endif
}
