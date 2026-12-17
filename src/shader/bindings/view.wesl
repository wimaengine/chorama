import package::core::camera::Camera;

@group(0) @binding(0) var<uniform> camera: Camera;
@group(0) @binding(1) var diffuse_environment: texture_cube<f32>;
@group(0) @binding(2) var diffuse_environment_sampler: sampler;
@group(0) @binding(3) var specular_environment: texture_cube<f32>;
@group(0) @binding(4) var specular_environment_sampler: sampler;
@group(0) @binding(12) var pre_pass_depth: texture_2d<f32>;
@group(0) @binding(13) var pre_pass_depth_sampler: sampler;
@group(0) @binding(14) var pre_pass_normal: texture_2d<f32>;
@group(0) @binding(15) var pre_pass_normal_sampler: sampler;
@group(0) @binding(16) var screen_space_ao: texture_2d<f32>;
@group(0) @binding(17) var screen_space_ao_sampler: sampler;
