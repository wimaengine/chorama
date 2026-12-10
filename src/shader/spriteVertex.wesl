import chorama::core::camera::Camera;

struct SpriteInstance {
  transform: mat4x4f,
  uv_rect: vec4f,
  size: vec4f,
  tint: vec4f,
  alpha_cutoff: f32,
}

@group(0) @binding(0) var<uniform> camera: Camera;
@group(2) @binding(0) var<uniform> sprite_instance: SpriteInstance;

struct VertexOutput {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
}

const SPRITE_POSITIONS = array<vec2f, 6>(
  vec2f(-0.5, 0.5), vec2f(0.5, 0.5), vec2f(-0.5, -0.5),
  vec2f(0.5, 0.5), vec2f(0.5, -0.5), vec2f(-0.5, -0.5)
);
const SPRITE_UVS = array<vec2f, 6>(
  vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(0.0, 1.0),
  vec2f(1.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0)
);

@vertex
fn main(@builtin(vertex_index) vertex_index: u32) -> VertexOutput {
  var position = SPRITE_POSITIONS[vertex_index] * sprite_instance.size.xy;
  let uv = SPRITE_UVS[vertex_index];
  let world_position = (sprite_instance.transform * vec4f(position, 0.0, 1.0)).xyz;
  var output: VertexOutput;
  output.uv = sprite_instance.uv_rect.xy + uv * (sprite_instance.uv_rect.zw - sprite_instance.uv_rect.xy);
  output.position = camera.projection * camera.view * vec4f(world_position, 1.0);
  return output;
}
