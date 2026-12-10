#include <common>

struct BasicMaterial {
  vec4 color;
  float alpha_cutoff;
};

#ifdef VERTEX_UVS
  in vec2 v_uv;
#endif
#ifdef VERTEX_COLORS
  in vec4 v_color;
#endif

out vec4 fragment_color;

uniform MaterialBlock {
  BasicMaterial material;
};
uniform sampler2D mainTexture;

void main(){
  vec3 base_color = material.color.rgb;
  float opacity = material.color.a;
  
  #ifdef VERTEX_COLORS
    base_color *= v_color.rgb;
    opacity *= v_color.a;
  #endif
  #ifdef VERTEX_UVS
    vec4 sample_color = texture(mainTexture, v_uv);
    base_color *= sample_color.rgb;
    opacity *= sample_color.a;
  #endif
#ifdef ALPHA_MASK_MODE
  if (opacity < material.alpha_cutoff) {
    discard;
  }
#endif
  float output_opacity = 1.0;
#ifdef ALPHA_TRANSPARENT_MODE
  output_opacity = opacity;
#endif
  fragment_color = vec4(base_color, output_opacity);
}
