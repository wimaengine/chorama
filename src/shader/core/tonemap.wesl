struct TonemappingBlock {
  exposure: f32,
  saturation: f32,
  contrast_amount: f32,
  brightness: f32,
}

fn reinhard_tonemapping(color: vec3f) -> vec3f {
  return color / (color + vec3f(1.0));
}

fn aces_filmic_tonemapping(color: vec3f) -> vec3f {
  return clamp(
    (color * (2.51 * color + vec3f(0.03))) /
    (color * (2.43 * color + vec3f(0.59)) + vec3f(0.14)),
    vec3f(0.0),
    vec3f(1.0)
  );
}

fn hable_curve(color: vec3f) -> vec3f {
  const A = 0.15;
  const B = 0.50;
  const C = 0.10;
  const D = 0.20;
  const E = 0.02;
  const F = 0.30;
  return ((color * (A * color + C * B) + D * E) / (color * (A * color + B) + D * F)) - E / F;
}

fn hable_tonemapping(color: vec3f) -> vec3f {
  const white_point = 11.2;
  let white_scale = 1.0 / hable_curve(vec3f(white_point)).r;
  return clamp(hable_curve(color) * white_scale, vec3f(0.0), vec3f(1.0));
}

fn agx_default_contrast_approx(color: vec3f) -> vec3f {
  let color_squared = color * color;
  let color_quad = color_squared * color_squared;
  return 15.5 * color_quad * color_squared - 40.14 * color_quad * color + 31.96 * color_quad - 6.868 * color_squared * color + 0.4298 * color_squared + 0.1191 * color - 0.00232;
}

fn agx_tonemapping(color_in: vec3f) -> vec3f {
  let linear_srgb_to_linear_rec2020 = mat3x3f(
    vec3f(0.6274, 0.0691, 0.0164), vec3f(0.3293, 0.9195, 0.0880), vec3f(0.0433, 0.0113, 0.8956)
  );
  let linear_rec2020_to_linear_srgb = mat3x3f(
    vec3f(1.6605, -0.1246, -0.0182), vec3f(-0.5876, 1.1329, -0.1006), vec3f(-0.0728, -0.0083, 1.1187)
  );
  let agx_inset_matrix = mat3x3f(
    vec3f(0.856627153315983, 0.137318972929847, 0.11189821299995), vec3f(0.0951212405381588, 0.761241990602591, 0.0767994186031903), vec3f(0.0482516061458583, 0.101439036467562, 0.811302368396859)
  );
  let agx_outset_matrix = mat3x3f(
    vec3f(1.1271005818144368, -0.1413297634984383, -0.14132976349843826), vec3f(-0.11060664309660323, 1.157823702216272, -0.11060664309660294), vec3f(-0.016493938717834573, -0.016493938717834257, 1.2519364065950405)
  );
  const min_ev = -12.47393;
  const max_ev = 4.026069;
  var color = linear_srgb_to_linear_rec2020 * color_in;
  color = agx_inset_matrix * color;
  color = max(color, vec3f(1e-10));
  color = log2(color);
  color = (color - min_ev) / (max_ev - min_ev);
  color = clamp(color, vec3f(0.0), vec3f(1.0));
  color = agx_default_contrast_approx(color);
  color = agx_outset_matrix * color;
  color = pow(max(vec3f(0.0), color), vec3f(2.2));
  color = linear_rec2020_to_linear_srgb * color;
  return clamp(color, vec3f(0.0), vec3f(1.0));
}

fn khronos_pbr_neutral_tonemapping(color_in: vec3f) -> vec3f {
  const start_compression = 0.8 - 0.04;
  const desaturation = 0.15;
  var color = color_in;
  let x = min(color.r, min(color.g, color.b));
  var offset = 0.04;
  if (x < 0.08) {
    offset = x - 6.25 * x * x;
  }
  color -= vec3f(offset);
  let peak = max(color.r, max(color.g, color.b));
  if (peak < start_compression) {
    return color;
  }
  let d = 1.0 - start_compression;
  let new_peak = 1.0 - d * d / (peak + d - start_compression);
  color *= new_peak / peak;
  let g = 1.0 - 1.0 / (desaturation * (peak - new_peak) + 1.0);
  return mix(color, vec3f(new_peak), g);
}
