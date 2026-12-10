import package::core::math::{map_to_index_2d, map_to_index_3d};

fn octahedral_encode(input_normal: vec3f) -> vec2f {
  var normal = input_normal / (abs(input_normal.x) + abs(input_normal.y) + abs(input_normal.z));
  var encoded = normal.xy;
  if (normal.z < 0.0) {
    encoded = (vec2f(1.0) - abs(encoded.yx)) * sign(encoded.xy);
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
