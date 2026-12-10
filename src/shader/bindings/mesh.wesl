import chorama::core::mesh::MeshInstance;

@group(2) @binding(0) var<uniform> mesh_instance: MeshInstance;
@group(2) @binding(1) var bone_transforms: texture_2d_array<f32>;
@group(2) @binding(2) var bone_transforms_sampler: sampler;
@group(3) @binding(0) var morph_targets: texture_2d_array<f32>;
@group(3) @binding(1) var morph_targets_sampler: sampler;
