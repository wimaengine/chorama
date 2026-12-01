import { OrthographicProjection } from "../../camera/index.js"
import { Vector2 } from "../../../math/index.js"

export class PCFShadowFilter {
  /**
   * Percentage-closer filtering radius in texels.
   * @type {number}
   */
  radius = 1
}

export class PCSSShadowFilter {
  /**
   * Base filter radius in texels.
   * @type {number}
   */
  radius = 1
  /**
   * Blocker search radius in texels.
   * @type {number}
   */
  searchRadius = 2
  /**
   * Penumbra scale factor.
   * @type {number}
   */
  penumbra = 1
}

export class Shadow {
  /**
   * @type {number}
   */
  bias = 0.001
  /**
   * @type {number}
   */
  normalBias = 0
  /**
   * @type {ShadowFilteringModes}
   */
  filterMode = new PCFShadowFilter()
  /**
   * Shadow map resolution in texels.
   * @type {Vector2}
   */
  resolution = new Vector2(512, 512)
}
export class OrthographicShadow extends Shadow {
  /**
   * @type {number}
   */
  near = 0.1
  /**
   * @type {number}
   */
  far = 1000
  /**
   * @type {OrthographicProjection}
   */
  projection = new OrthographicProjection()
}

export class CascadedShadow extends Shadow {
  /** @type {number} Number of camera-frustum cascades. */
  cascadeCount = 4
  /** @type {number} Blend between uniform and logarithmic cascade splits. */
  cascadeLambda = 0.5
}

export class SpotLightShadow extends Shadow {
  /**
   * @type {number}
   */
  near = 0.1
}

/**
 * @typedef {PCFShadowFilter | PCSSShadowFilter | undefined} ShadowFilteringModes
 */
