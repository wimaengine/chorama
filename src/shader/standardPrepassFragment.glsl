#include <common>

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

uniform MaterialBlock {
  StandardMaterial material;
};
uniform sampler2D mainTexture;

const int UV_CHANNEL_MAIN = 1;

vec2 get_uv(StandardMaterial material, int channel_flag) {
  #ifdef VERTEX_UVB
    if ((material.uv_channels & channel_flag) != 0) return v_uvb;
  #endif
  #ifdef VERTEX_UVS
    return v_uv;
  #elif defined(VERTEX_UVB)
    return v_uvb;
  #else
    return vec2(0.0);
  #endif
}

#ifdef NORMAL_PASS
out vec4 normal_output;
#endif

vec3 calculate_geometric_normal(vec3 position) {
  return normalize(cross(dFdx(position), dFdy(position)));
}

void main() {
  #ifdef ALPHA_MASK_MODE
    float opacity = material.color.a;
    #ifdef VERTEX_COLORS
      opacity *= v_color.a;
    #endif
    opacity *= texture(mainTexture, get_uv(material, UV_CHANNEL_MAIN)).a;
    if (opacity < material.alpha_cutoff) {
      discard;
    }
  #endif
  #ifndef SHADOWPASS
    prepass();
  #endif
}

void prepass(){
  #ifdef NORMAL_PASS
    #ifdef VERTEX_NORMALS
      vec3 normal = normalize(v_normal);
    #else
      vec3 normal = calculate_geometric_normal(v_position);
    #endif
    normal_output = vec4(octahedral_encode(normal), 0.0, 1.0);
  #endif
}
