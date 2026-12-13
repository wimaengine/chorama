/**
 * View-owned pipeline feature bits reserved for camera rendering modes.
 * These occupy the low 32-bit view field in the general pipeline key.
 */
export const CameraViewPipelineKey = /** @type {const} */ ({
  Forward: 0n,
  ForwardPlus: 1n << 0n
})
