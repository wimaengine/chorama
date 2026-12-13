import constants::{MAX_DIRECTIONAL_LIGHTS};
import package::core::light::{AmbientLight, DirectionalLight, ClusterItem};
import package::core::math::map_to_index_2d;

struct DirectionalLights {
  count: i32,
  lights: array<DirectionalLight, MAX_DIRECTIONAL_LIGHTS>,
}

@group(0) @binding(7) var<uniform> ambient_light: AmbientLight;
@group(0) @binding(8) var<uniform> directional_lights: DirectionalLights;
@group(0) @binding(9) var cluster_items_data: texture_2d<f32>;

fn get_cluster_item_count() -> i32 {
  let count_parts = textureLoad(cluster_items_data, vec2i(0, 0), 0);
  // The count is stored as two exact 16-bit integer-valued floats.
  return i32(count_parts.y) * 65536 + i32(count_parts.x);
}

fn get_cluster_item(index: u32) -> ClusterItem {
  let texture_width = textureDimensions(cluster_items_data).x;
  let texel_index = 1u + index * 4u;
  let color_and_kind = textureLoad(cluster_items_data, map_to_index_2d(texel_index, texture_width), 0);
  let position_intensity = textureLoad(cluster_items_data, map_to_index_2d(texel_index + 1u, texture_width), 0);
  let direction_range = textureLoad(cluster_items_data, map_to_index_2d(texel_index + 2u, texture_width), 0);
  let parameters = textureLoad(cluster_items_data, map_to_index_2d(texel_index + 3u, texture_width), 0);
  return ClusterItem(
    color_and_kind.xyz,
    i32(color_and_kind.w),
    position_intensity.xyz,
    position_intensity.w,
    direction_range.xyz,
    direction_range.w,
    parameters.x,
    parameters.y,
    parameters.z,
    i32(parameters.w)
  );
}
