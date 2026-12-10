import package::core::math::inverse_mat4;

struct Camera {
  view: mat4x4f,
  projection: mat4x4f,
  cam_position: vec3f,
  near: f32,
  far: f32,
}

fn reconstruct_world_position(view: mat4x4f, projection: mat4x4f, uv: vec2f, depth: f32) -> vec3f {
  let ndc = uv * 2.0 - 1.0;
  let clip = vec4f(ndc, depth * 2.0 - 1.0, 1.0);
  var view_position = inverse_mat4(projection) * clip;
  view_position /= view_position.w;
  return (inverse_mat4(view) * vec4f(view_position.xyz, 1.0)).xyz;
}
