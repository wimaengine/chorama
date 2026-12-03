# Color information loss notes

- `src/shader/standardFragment.glsl:472` reduces RGB Fresnel to its brightest channel when calculating `transmission_mix`, then applies that one scalar to all channels. This can skew transmitted color. It does not explain the MetalRoughSpheres issue because those materials have zero transmission.
- `src/shader/common/tonemap.glsl:92` (`khronos_pbr_neutral_tonemapping`) intentionally desaturates bright highlights toward gray. If enabled, it can reduce color in bright reflections.
- `src/plugins/meshmaterial/resources/environmentmap.js:110,371` stores generated environment maps as 8-bit UNORM. This quantizes linear color and cannot preserve HDR radiance above 1. With the current LDR source, it is unlikely to explain the metallic color loss.
- The main metallic reflection path keeps Fresnel per channel: direct lighting uses RGB Fresnel in `src/shader/standardFragment.glsl:213`, and environment reflections use RGB Fresnel at `:468-471`. No similar RGB-to-scalar collapse was found in those paths.
