import package::core::texture::octahedral_decode;

@group(0) @binding(1) var mainTexture: texture_2d<f32>;
@group(0) @binding(2) var mainTexture_sampler: sampler;

@fragment
fn main(@location(0) uv: vec2f) -> @location(0) vec4f {
  var color = textureSample(mainTexture, mainTexture_sampler, uv);
  @if(NORMALS_OUTPUT) { color = vec4f(abs(octahedral_decode(color.rg)), color.a); }
  return color;
}
