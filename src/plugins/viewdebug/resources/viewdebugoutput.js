/**
 * Selects a render texture to display in place of the camera's normal output.
 * @readonly
 * @enum {number}
 */
export const ViewDebugOutputType = /** @type {const} */ ({
  None: 0,
  ViewDepth: 1,
  DepthPrepass: 2,
  NormalPrepass: 3,
  Clusters: 4,
  AmbientOcclusion: 5
})

export class ViewDebugOutput {
  /** @type {number} */
  type = ViewDebugOutputType.None
}
