import constants::{MAX_DIRECTIONAL_LIGHTS, MAX_POINT_LIGHTS, MAX_SPOT_LIGHTS};
import chorama::core::light::{AmbientLight, DirectionalLight, PointLight, SpotLight};

struct DirectionalLights {
  count: i32,
  lights: array<DirectionalLight, MAX_DIRECTIONAL_LIGHTS>,
}

struct PointLights {
  count: i32,
  lights: array<PointLight, MAX_POINT_LIGHTS>,
}

struct SpotLights {
  count: i32,
  lights: array<SpotLight, MAX_SPOT_LIGHTS>,
}

@group(0) @binding(7) var<uniform> ambient_light: AmbientLight;
@group(0) @binding(8) var<uniform> directional_lights: DirectionalLights;
@group(0) @binding(9) var<uniform> point_lights: PointLights;
@group(0) @binding(10) var<uniform> spot_lights: SpotLights;
