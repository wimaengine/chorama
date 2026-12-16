import { Vector2, Vector3 } from "../../../math/index.js"

/** Shared cluster-grid dimensions and coordinate helpers. */
export class ClusterGrid {
  /** @type {Vector3} Cluster counts along x, y, and z. */
  size

  constructor() {
    this.size = new Vector3(16, 16, 24)
  }

  get count() {
    return this.size.x * this.size.y * this.size.z
  }

  getClusterTileSizeNDC() {
    return new Vector2(2 / this.size.x, 2 / this.size.y)
  }
}
