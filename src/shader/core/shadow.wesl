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

