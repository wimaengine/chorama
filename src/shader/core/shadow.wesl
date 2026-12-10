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

fn cube_face_uv(direction: vec3f) -> vec3f {
  let absolute_direction = abs(direction);
  if (absolute_direction.x >= absolute_direction.y && absolute_direction.x >= absolute_direction.z) {
    let face = select(1.0, 0.0, direction.x > 0.0);
    let x = select(direction.z, -direction.z, direction.x > 0.0);
    return vec3f(vec2f(x, -direction.y) / absolute_direction.x, face);
  }
  if (absolute_direction.y >= absolute_direction.x && absolute_direction.y >= absolute_direction.z) {
    let face = select(3.0, 2.0, direction.y > 0.0);
    let y = select(-direction.z, direction.z, direction.y > 0.0);
    return vec3f(vec2f(direction.x, y) / absolute_direction.y, face);
  }
  let face = select(5.0, 4.0, direction.z > 0.0);
  let x = select(-direction.x, direction.x, direction.z > 0.0);
  return vec3f(vec2f(x, -direction.y) / absolute_direction.z, face);
}

fn cube_direction(face: f32, uv: vec2f) -> vec3f {
  if (face == 0.0) { return normalize(vec3f(1.0, -uv.y, -uv.x)); }
  if (face == 1.0) { return normalize(vec3f(-1.0, -uv.y, uv.x)); }
  if (face == 2.0) { return normalize(vec3f(uv.x, 1.0, uv.y)); }
  if (face == 3.0) { return normalize(vec3f(uv.x, -1.0, -uv.y)); }
  if (face == 4.0) { return normalize(vec3f(uv.x, -uv.y, 1.0)); }
  return normalize(vec3f(-uv.x, -uv.y, -1.0));
}
