import package::core::texture::octahedral_encode;

fn calculate_geometric_normal(position: vec3f) -> vec3f {
  return normalize(cross(dpdx(position), dpdy(position)));
}

@if(NORMAL_PASS) @fragment
fn main(
  @location(0) v_position: vec3f,
  @if(VERTEX_NORMALS) @location(4) v_normal: vec3f,
) -> @location(0) vec4f {
  var normal = calculate_geometric_normal(v_position);
  @if(VERTEX_NORMALS) { normal = normalize(v_normal); }
  return vec4f(octahedral_encode(normal), 0.0, 1.0);
}

@if(!NORMAL_PASS) @fragment
fn main(@location(0) v_position: vec3f) {
}
