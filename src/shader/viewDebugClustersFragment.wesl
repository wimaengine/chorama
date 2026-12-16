import package::core::camera::Camera;
import package::core::math::inverse_mat4;
import constants::{MAX_CLUSTER_RANGE_VECTORS};

struct ClusterHeaders {
  grid: vec4u,
  ranges: array<vec4u, MAX_CLUSTER_RANGE_VECTORS>,
}

@group(0) @binding(0) var depthTexture: texture_2d<f32>;
@group(0) @binding(1) var depthTexture_sampler: sampler;
@group(0) @binding(2) var<uniform> camera: Camera;
@group(0) @binding(3) var<uniform> cluster_headers: ClusterHeaders;

@fragment
fn main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let sample_depth = textureSample(depthTexture, depthTexture_sampler, uv).r;
  let clip_position = vec4f(uv * 2.0 - 1.0, sample_depth * 2.0 - 1.0, 1.0);
  var view_position = inverse_mat4(camera.projection) * clip_position;
  view_position /= view_position.w;
  let view_depth = clamp(
    -view_position.z,
    camera.near,
    camera.far
  );
  let grid_size = cluster_headers.grid.yzw;
  let screen_uv = vec2f(uv.x, 1.0 - uv.y);
  let cluster_xy = min(
    vec2u(clamp(screen_uv, vec2f(0.0), vec2f(0.999999)) * vec2f(grid_size.xy)),
    grid_size.xy - vec2u(1u)
  );
  let depth_scale = log(view_depth / camera.near) / log(camera.far / camera.near);
  let cluster_z = min(
    u32(clamp(depth_scale, 0.0, 0.999999) * f32(grid_size.z)),
    grid_size.z - 1u
  );
  let cluster_index = cluster_xy.x + grid_size.x * (cluster_xy.y + grid_size.y * cluster_z);
  let packed_ranges = cluster_headers.ranges[cluster_index / 2u];
  var item_count = packed_ranges.xy.y;
  if (cluster_index % 2u == 1u) {
    item_count = packed_ranges.zw.y;
  }

  let count = f32(item_count);
  var color = vec3f(0.0);
  if (count <= 3.0) {
    color = mix(vec3f(0.0), vec3f(0.0, 1.0, 0.0), count / 3.0);
  } else if (count <= 10.0) {
    color = mix(vec3f(0.0, 1.0, 0.0), vec3f(1.0), (count - 3.0) / 7.0);
  } else {
    color = mix(vec3f(1.0), vec3f(1.0, 0.0, 0.0), clamp((count - 10.0) / 40.0, 0.0, 1.0));
  }

  return vec4f(color, 1.0);
}
