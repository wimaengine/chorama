const PI = 3.14159265359;
const TWO_PI = 6.28318530718;

fn sq(value: f32) -> f32 {
  return value * value;
}

fn linearize_depth(depth: f32, near_plane: f32, far_plane: f32) -> f32 {
  let ndc = depth * 2.0 - 1.0;
  return (2.0 * near_plane * far_plane) / (far_plane + near_plane - ndc * (far_plane - near_plane));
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

fn map_from_index_3d(coordinate: vec3u, size: vec3u) -> u32 {
  return coordinate.x + size.x * (coordinate.y + size.y * coordinate.z);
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
