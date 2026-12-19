/**
 * Screen-space ambient occlusion settings.
 * @typedef {object} SSAOOptions
 * @property {number} [intensity=1]
 * @property {number} [radius=1]
 * @property {number} [resolutionScale=1]
 */
export class SSAO {
	/** @type {number} */
	intensity
	/** @type {number} */
	radius
	/** @type {number} */
	resolutionScale

	/** @param {SSAOOptions} [options] */
	constructor({ intensity = 1, radius = 1, resolutionScale = 1 } = {}) {
		this.intensity = intensity
		this.radius = radius
		this.resolutionScale = resolutionScale
	}

	/** @param {SSAO} other @returns {this} */
	copy(other) {
		this.intensity = other.intensity
		this.radius = other.radius
		this.resolutionScale = other.resolutionScale
		return this
	}

	/** @returns {SSAO} */
	clone() { return new SSAO().copy(this) }
}

/**
 * Horizon-based ambient occlusion settings.
 * @typedef {object} HBAOOptions
 * @property {number} [intensity=1]
 * @property {number} [radius=1]
 * @property {number} [resolutionScale=1]
 */
export class HBAO {
	/** @type {number} */
	intensity
	/** @type {number} */
	radius
	/** @type {number} */
	resolutionScale

	/** @param {HBAOOptions} [options] */
	constructor({ intensity = 1, radius = 1, resolutionScale = 1 } = {}) {
		this.intensity = intensity
		this.radius = radius
		this.resolutionScale = resolutionScale
	}

	/** @param {HBAO} other @returns {this} */
	copy(other) {
		this.intensity = other.intensity
		this.radius = other.radius
		this.resolutionScale = other.resolutionScale
		return this
	}

	/** @returns {HBAO} */
	clone() { return new HBAO().copy(this) }
}
