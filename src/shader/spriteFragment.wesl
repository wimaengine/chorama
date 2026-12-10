struct SpriteInstance {
  transform: mat4x4f,
  uv_rect: vec4f,
  size: vec4f,
  tint: vec4f,
  alpha_cutoff: f32,
}

@group(2) @binding(0) var<uniform> sprite_instance: SpriteInstance;
@group(1) @binding(0) var sprite_texture: texture_2d<f32>;
@group(1) @binding(1) var sprite_texture_sampler: sampler;

@fragment
fn main(@location(0) v_uv: vec2f) -> @location(0) vec4f {
  let color = textureSample(sprite_texture, sprite_texture_sampler, v_uv) * sprite_instance.tint;
  @if(ALPHA_MASK_MODE) {
    if (color.a < sprite_instance.alpha_cutoff) { discard; }
  }
  return color;
}
