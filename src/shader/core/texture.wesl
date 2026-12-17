import package::core::math::{map_to_index_2d, map_to_index_3d};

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

fn octahedral_encode(input_normal: vec3f) -> vec2f {
  var normal = input_normal / (abs(input_normal.x) + abs(input_normal.y) + abs(input_normal.z));
  var encoded = normal.xy;
  if (normal.z < 0.0) {
    // Octahedral folding needs sign-not-zero so axis-aligned -Z normals do
    // not collapse to (0, 0), which decodes as +Z.
    let signs = select(vec2f(-1.0), vec2f(1.0), encoded.xy >= vec2f(0.0));
    encoded = (vec2f(1.0) - abs(encoded.yx)) * signs;
  }
  return encoded;
}

fn octahedral_decode(encoded: vec2f) -> vec3f {
  var normal = vec3f(encoded, 1.0 - abs(encoded.x) - abs(encoded.y));
  if (normal.z < 0.0) {
    normal = vec3f((vec2f(1.0) - abs(normal.yx)) * sign(normal.xy), normal.z);
  }
  return normalize(normal);
}

fn get_value_from_texture(index: u32, transforms: texture_2d_array<f32>) -> mat4x4f {
  let dimensions = textureDimensions(transforms);
  let size = vec3u(dimensions, textureNumLayers(transforms));
  let stride = index * 4u;
  let coord0 = map_to_index_3d(stride, size);
  let coord1 = map_to_index_3d(stride + 1u, size);
  let coord2 = map_to_index_3d(stride + 2u, size);
  let coord3 = map_to_index_3d(stride + 3u, size);
  let c0 = textureLoad(transforms, coord0.xy, coord0.z, 0);
  let c1 = textureLoad(transforms, coord1.xy, coord1.z, 0);
  let c2 = textureLoad(transforms, coord2.xy, coord2.z, 0);
  let c3 = textureLoad(transforms, coord3.xy, coord3.z, 0);
  return mat4x4f(c0, c1, c2, c3);
}

fn get_value_from_texture_2d(index: u32, transforms: texture_2d<f32>) -> mat4x4f {
  let size = textureDimensions(transforms).x;
  let stride = index * 4u;
  let coord0 = map_to_index_2d(stride, size);
  let coord1 = map_to_index_2d(stride + 1u, size);
  let coord2 = map_to_index_2d(stride + 2u, size);
  let coord3 = map_to_index_2d(stride + 3u, size);
  let c0 = textureLoad(transforms, coord0, 0);
  let c1 = textureLoad(transforms, coord1, 0);
  let c2 = textureLoad(transforms, coord2, 0);
  let c3 = textureLoad(transforms, coord3, 0);
  return mat4x4f(c0, c1, c2, c3);
}
