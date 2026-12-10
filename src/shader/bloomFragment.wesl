struct BloomBlock {
  threshold: f32,
  intensity: f32,
  softKnee: f32,
  _padding: f32,
}

@if(EXTRACT_BRIGHT || COMPOSITE_BLOOM) @group(0) @binding(0) var<uniform> bloom: BloomBlock;
@if(EXTRACT_BRIGHT) @group(0) @binding(1) var mainTexture: texture_2d<f32>;
@if(EXTRACT_BRIGHT) @group(0) @binding(2) var mainTexture_sampler: sampler;
@if(ACCUMULATE_BLOOM) @group(0) @binding(0) var accumTexture: texture_2d<f32>;
@if(ACCUMULATE_BLOOM) @group(0) @binding(1) var accumTexture_sampler: sampler;
@if(ACCUMULATE_BLOOM) @group(0) @binding(2) var bloomTexture: texture_2d<f32>;
@if(ACCUMULATE_BLOOM) @group(0) @binding(3) var bloomTexture_sampler: sampler;
@if(COMPOSITE_BLOOM) @group(0) @binding(1) var sceneTexture: texture_2d<f32>;
@if(COMPOSITE_BLOOM) @group(0) @binding(2) var sceneTexture_sampler: sampler;
@if(COMPOSITE_BLOOM) @group(0) @binding(3) var bloomTexture: texture_2d<f32>;
@if(COMPOSITE_BLOOM) @group(0) @binding(4) var bloomTexture_sampler: sampler;

@if(EXTRACT_BRIGHT) fn brightness(color: vec3f) -> f32 {
  return max(max(color.r, color.g), color.b);
}

@if(EXTRACT_BRIGHT) fn extract_bright(color: vec3f) -> vec3f {
    let peak = brightness(color);
    let knee = max(bloom.threshold * bloom.softKnee, 1e-5);
    var soft = peak - bloom.threshold + knee;
    soft = clamp(soft, 0.0, 2.0 * knee);
    soft = soft * soft / (4.0 * knee + 1e-5);
    let hard = max(peak - bloom.threshold, 0.0);
    let amount = max(soft, hard);
    return color * (amount / max(peak, 1e-5));
}

@fragment
fn main(@location(0) uv: vec2f) -> @location(0) vec4f {
  @if(EXTRACT_BRIGHT) {
    let source_color = textureSample(mainTexture, mainTexture_sampler, uv);
    return vec4f(extract_bright(source_color.rgb), source_color.a);
  }
  @if(ACCUMULATE_BLOOM) {
    let accum_color = textureSample(accumTexture, accumTexture_sampler, uv);
    let bloom_color = textureSample(bloomTexture, bloomTexture_sampler, uv).rgb;
    return vec4f(accum_color.rgb + bloom_color, 1.0);
  }
  @if(COMPOSITE_BLOOM) {
    let scene_color = textureSample(sceneTexture, sceneTexture_sampler, uv);
    let bloom_color = textureSample(bloomTexture, bloomTexture_sampler, uv).rgb;
    return vec4f(scene_color.rgb + bloom_color * bloom.intensity, scene_color.a);
  }
  return vec4f(0.0, 0.0, 0.0, 1.0);
}
