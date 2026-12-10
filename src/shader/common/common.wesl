struct Camera {
  view: mat4x4f,
  projection: mat4x4f,
  cam_position: vec3f,
  near: f32,
  far: f32,
}

fn tint(tex_color: vec3f, tint_color: vec3f) -> vec3f {
  return tex_color * tint_color;
}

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

fn map_to_index_2d(index: u32, width: u32) -> vec2i {
  return vec2i(i32(index % width), i32(index / width));
}

fn map_to_index_3d(index: u32, size: vec3u) -> vec3i {
  let depth_max = size.x * size.y;
  let rem = index % depth_max;
  let z = index / depth_max;
  let xy = map_to_index_2d(rem, size.x);
  return vec3i(xy, i32(z));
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

fn inverse_mat4(matrix: mat4x4f) -> mat4x4f {
  var rows: array<vec4f, 4> = array<vec4f, 4>(
    vec4f(matrix[0][0], matrix[1][0], matrix[2][0], matrix[3][0]),
    vec4f(matrix[0][1], matrix[1][1], matrix[2][1], matrix[3][1]),
    vec4f(matrix[0][2], matrix[1][2], matrix[2][2], matrix[3][2]),
    vec4f(matrix[0][3], matrix[1][3], matrix[2][3], matrix[3][3])
  );
  var inverse_rows: array<vec4f, 4> = array<vec4f, 4>(
    vec4f(1.0, 0.0, 0.0, 0.0),
    vec4f(0.0, 1.0, 0.0, 0.0),
    vec4f(0.0, 0.0, 1.0, 0.0),
    vec4f(0.0, 0.0, 0.0, 1.0)
  );

  for (var column = 0u; column < 4u; column += 1u) {
    var pivot_row = column;
    for (var row = column + 1u; row < 4u; row += 1u) {
      if (abs(rows[row][column]) > abs(rows[pivot_row][column])) {
        pivot_row = row;
      }
    }
    let row_temp = rows[column];
    rows[column] = rows[pivot_row];
    rows[pivot_row] = row_temp;
    let inverse_temp = inverse_rows[column];
    inverse_rows[column] = inverse_rows[pivot_row];
    inverse_rows[pivot_row] = inverse_temp;

    let pivot = rows[column][column];
    rows[column] /= pivot;
    inverse_rows[column] /= pivot;

    for (var row = 0u; row < 4u; row += 1u) {
      if (row != column) {
        let factor = rows[row][column];
        rows[row] -= rows[column] * factor;
        inverse_rows[row] -= inverse_rows[column] * factor;
      }
    }
  }

  return mat4x4f(
    vec4f(inverse_rows[0].x, inverse_rows[1].x, inverse_rows[2].x, inverse_rows[3].x),
    vec4f(inverse_rows[0].y, inverse_rows[1].y, inverse_rows[2].y, inverse_rows[3].y),
    vec4f(inverse_rows[0].z, inverse_rows[1].z, inverse_rows[2].z, inverse_rows[3].z),
    vec4f(inverse_rows[0].w, inverse_rows[1].w, inverse_rows[2].w, inverse_rows[3].w)
  );
}

fn reconstruct_world_position(view: mat4x4f, projection: mat4x4f, uv: vec2f, depth: f32) -> vec3f {
  let ndc = uv * 2.0 - 1.0;
  let clip = vec4f(ndc, depth * 2.0 - 1.0, 1.0);
  var view_position = inverse_mat4(projection) * clip;
  view_position /= view_position.w;
  return (inverse_mat4(view) * vec4f(view_position.xyz, 1.0)).xyz;
}
