fn tint(tex_color: vec3f, tint_color: vec3f) -> vec3f {
  return tex_color * tint_color;
}

const REC709_LUMINANCE_WEIGHTS = vec3f(0.2126, 0.7152, 0.0722);

fn quick_sRGB_to_linear(color: vec3f) -> vec3f {
  return pow(color, vec3f(2.2));
}

fn quick_linear_to_sRGB(color: vec3f) -> vec3f {
  return pow(color, vec3f(1.0 / 2.2));
}

fn luminance(color: vec3f) -> f32 {
  return dot(color, REC709_LUMINANCE_WEIGHTS);
}

fn saturate(color: vec3f, amount: f32) -> vec3f {
  return mix(vec3f(luminance(color)), color, amount);
}

fn contrast(color: vec3f, amount: f32) -> vec3f {
  return (color - vec3f(0.5)) * amount + vec3f(0.5);
}

fn color_grade(color_in: vec3f, saturation_amount: f32, contrast_amount: f32, brightness: f32) -> vec3f {
  var color = color_in + vec3f(brightness);
  color = contrast(color, contrast_amount);
  color = saturate(color, saturation_amount);
  return max(color, vec3f(0.0));
}
