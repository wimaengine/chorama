import constants::{MAX_LIGHTS, MAX_CLUSTER_RANGE_VECTORS, MAX_CLUSTER_ITEM_INDEX_VECTORS};
import package::core::camera::Camera;
import package::core::light::{AmbientLight, DirectionalLight, Light, ClusterItem};
import package::core::math::{map_to_index_2d, map_from_index_3d};

struct Lights {
  count: i32,
  values: array<Light, MAX_LIGHTS>,
}

fn get_light_kind(light: Light) -> i32 {
  return light.kind;
}

fn get_ambient_light(light: Light) -> AmbientLight {
  return AmbientLight(light.payload[0].x, light.payload[1]);
}

fn get_directional_light(light: Light) -> DirectionalLight {
  return DirectionalLight(
    light.payload[0],
    light.payload[1].xyz,
    light.payload[1].w,
    bitcast<i32>(light.payload[2].x),
    bitcast<i32>(light.payload[2].y)
  );
}

struct ClusterHeaders {
  grid: vec4u,
  ranges: array<vec4u, MAX_CLUSTER_RANGE_VECTORS>,
}

struct ClusterItemIndices {
  values: array<vec4u, MAX_CLUSTER_ITEM_INDEX_VECTORS>,
}

@group(0) @binding(7) var<uniform> lights: Lights;
@group(0) @binding(9) var cluster_items_data: texture_2d<f32>;
@group(0) @binding(10) var<uniform> cluster_headers: ClusterHeaders;
@group(0) @binding(18) var<uniform> cluster_item_indices: ClusterItemIndices;

fn get_cluster_item_count() -> u32 {
  return u32(textureLoad(cluster_items_data, vec2i(0, 0), 0).x);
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

fn get_cluster_item_range(cluster_index: u32) -> vec2u {
  let packed_ranges = cluster_headers.ranges[cluster_index / 2u];
  if (cluster_index % 2u == 0u) {
    return packed_ranges.xy;
  }
  return packed_ranges.zw;
}

fn get_cluster_item_index(index: u32) -> u32 {
  let packed_indices = cluster_item_indices.values[index / 4u];
  return packed_indices[index % 4u];
}

fn get_cluster_index(camera: Camera, world_position: vec3f) -> u32 {
  let grid_size = cluster_headers.grid.yzw;
  let view_position = (camera.view * vec4f(world_position, 1.0)).xyz;
  let clip_position = camera.projection * vec4f(view_position, 1.0);
  let ndc = clip_position.xy / clip_position.w;
  let screen_uv = vec2f(ndc.x * 0.5 + 0.5, 0.5 - ndc.y * 0.5);
  let xy = min(
    vec2u(clamp(screen_uv, vec2f(0.0), vec2f(0.999999)) * vec2f(grid_size.xy)),
    grid_size.xy - vec2u(1u)
  );
  let depth = clamp(-view_position.z, camera.near, camera.far);
  let depth_scale = log(depth / camera.near) / log(camera.far / camera.near);
  let z = min(u32(clamp(depth_scale, 0.0, 0.999999) * f32(grid_size.z)), grid_size.z - 1u);
  return map_from_index_3d(vec3u(xy, z), grid_size);
}
