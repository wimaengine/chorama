/** @import { Material } from "../../../material/index.js" */
export class MeshMaterials {
  /** @type {Set<Material>} */
  materials = new Set()

  clear() {
    this.materials.clear()
  }

  /** @param {Material} material */
  add(material) {
    this.materials.add(material)
  }
}
