const PI = 3.14159265359;

fn sq(value: f32) -> f32 {
  return value * value;
}

fn linearize_depth(depth: f32, near_plane: f32, far_plane: f32) -> f32 {
  let ndc = depth * 2.0 - 1.0;
  return (2.0 * near_plane * far_plane) / (far_plane + near_plane - ndc * (far_plane - near_plane));
}
