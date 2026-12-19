import { Affine3, Color, Matrix4, Vector3 } from "../../math/index.js"
import { Object3D } from "../object3d.js"
import { Fog } from "./fog.js"
/** @import { SSAO, HBAO } from "./ambientocclusion.js" */
import { RenderTarget } from "../../rendertarget/index.js"
import { PerspectiveProjection, Projection } from "./projection.js"
import { Range, ViewRectangle } from "../../utils/index.js"

/** @import { Texture } from "../../texture/index.js" */

export class ReinhardToneMapping {
	/**
	 * @type {number}
	 */
	exposure

	/**
	 * @param {ReinhardToneMappingOptions} [options]
	 */
	constructor({ exposure = 1 } = {}) {
		this.exposure = exposure
	}

	/**
	 * @param {ReinhardToneMapping} toneMapping
	 * @returns {this}
	 */
	copy(toneMapping) {
		this.exposure = toneMapping.exposure
		return this
	}

	/**
	 * @returns {ReinhardToneMapping}
	 */
	clone() {
		return new ReinhardToneMapping().copy(this)
	}
}

export class ACESFilmicTonemapping {
	/**
	 * @type {number}
	 */
	exposure

	/**
	 * @param {AcesFilmicTonemappingOptions} [options]
	 */
	constructor({ exposure = 1 } = {}) {
		this.exposure = exposure
	}

	/**
	 * @param {ACESFilmicTonemapping} toneMapping
	 * @returns {this}
	 */
	copy(toneMapping) {
		this.exposure = toneMapping.exposure
		return this
	}

	/**
	 * @returns {ACESFilmicTonemapping}
	 */
	clone() {
		return new ACESFilmicTonemapping().copy(this)
	}
}

export class AgXTonemapping {
	/**
	 * @type {number}
	 */
	exposure

	/**
	 * @param {AgXTonemappingOptions} [options]
	 */
	constructor({ exposure = 1 } = {}) {
		this.exposure = exposure
	}

	/**
	 * @param {AgXTonemapping} toneMapping
	 * @returns {this}
	 */
	copy(toneMapping) {
		this.exposure = toneMapping.exposure
		return this
	}

	/**
	 * @returns {AgXTonemapping}
	 */
	clone() {
		return new AgXTonemapping().copy(this)
	}
}

export class HableTonemapping {
	/**
	 * @type {number}
	 */
	exposure

	/**
	 * @param {HableTonemappingOptions} [options]
	 */
	constructor({ exposure = 1 } = {}) {
		this.exposure = exposure
	}

	/**
	 * @param {HableTonemapping} toneMapping
	 * @returns {this}
	 */
	copy(toneMapping) {
		this.exposure = toneMapping.exposure
		return this
	}

	/**
	 * @returns {HableTonemapping}
	 */
	clone() {
		return new HableTonemapping().copy(this)
	}
}

export { HableTonemapping as HableToneMapping }

export class KhronosPBRNeutralTonemapping {
	/**
	 * @type {number}
	 */
	exposure

	/**
	 * @param {KhronosPBRNeutralTonemappingOptions} [options]
	 */
	constructor({ exposure = 1 } = {}) {
		this.exposure = exposure
	}

	/**
	 * @param {KhronosPBRNeutralTonemapping} toneMapping
	 * @returns {this}
	 */
	copy(toneMapping) {
		this.exposure = toneMapping.exposure
		return this
	}

	/**
	 * @returns {KhronosPBRNeutralTonemapping}
	 */
  clone() {
    return new KhronosPBRNeutralTonemapping().copy(this)
  }
}

/**
 * Display-referred color adjustments applied after tone mapping and before
 * linear RGB is encoded as sRGB.
 */
export class ColorGrading {
	/** @type {Texture | undefined} */
	lut

	/** @type {number} */
	saturation

	/** @type {number} */
	contrast

	/** @type {number} */
	brightness

	/** @param {ColorGradingOptions} [options] */
	constructor({ saturation = 1, contrast = 1, brightness = 0, lut = undefined } = {}) {
		this.lut = lut
		this.saturation = saturation
		this.contrast = contrast
		this.brightness = brightness
	}

	/** @param {ColorGrading} grading @returns {this} */
	copy(grading) {
		this.lut = grading.lut
		this.saturation = grading.saturation
		this.contrast = grading.contrast
		this.brightness = grading.brightness
		return this
	}

	/** @returns {ColorGrading} */
	clone() {
		return new ColorGrading().copy(this)
	}
}

/**
 * Bitmask of camera prepasses.
 * @enum {number}
 */
export const CameraPrepasses = /** @type {const} */ ({
	None: 0,
	Depth: 1 << 0,
	Normal: 1 << 1
})

/**
 * Lighting paths available to a camera.
 * @enum {number}
 */
export const CameraLightingMode = /** @type {const} */ ({
	Forward: 0,
	ForwardPlus: 1
})

export class Bloom {
	/**
	 * @type {number}
	 */
	threshold

	/**
	 * @type {number}
	 */
	intensity

	/**
	 * Soft-knee width as a fraction of the threshold.
	 * @type {number}
	 */
	softKnee

	/**
	 * @param {BloomOptions} [options]
	 */
	constructor({ threshold = 1, intensity = 0.8, softKnee = 0.5 } = {}) {
		this.threshold = threshold
		this.intensity = intensity
		this.softKnee = softKnee
	}

	/**
	 * @param {Bloom} bloom
	 * @returns {this}
	 */
	copy(bloom) {
		this.threshold = bloom.threshold
		this.intensity = bloom.intensity
		this.softKnee = bloom.softKnee
		return this
	}

	/**
	 * @returns {Bloom}
	 */
	clone() {
		return new Bloom().copy(this)
	}
}

export class Camera extends Object3D {
	near = 0.1

	far = 2000

	/**
	 * @type {Color | undefined}
	 */
	clearColor = new Color(0, 0, 0, 1)

	/**
	 * @type {number | undefined}
	 */
	clearDepth = 1

	/**
	 * @type {number | undefined}
	 */
	clearStencil = 0

	/**
	 * @type {ViewRectangle}
	 */
	viewport = new ViewRectangle()

	/**
	 * @type {ViewRectangle | undefined}
	 */
	scissor

	/**
	 * @type {Range}
	 */
	depthRange = new Range()

	/**
	 * @type {RenderTarget | undefined}
	 */
	target
	/**
	 * @type {Projection}
	 */
	projection = new PerspectiveProjection()

	/**
	 * Undefined means no camera tone mapping.
	 * @type {ReinhardToneMapping | ACESFilmicTonemapping | AgXTonemapping | HableTonemapping | KhronosPBRNeutralTonemapping | undefined}
	 */
	toneMapping = undefined

	/**
	 * Optional display-referred color grading applied in the tonemapping pass.
	 * @type {ColorGrading | undefined}
	 */
	colorGrading = undefined

	/**
	 * Undefined means no camera bloom.
	 * @type {Bloom | undefined}
	 */
	bloom = undefined

	/**
	 * Undefined means no camera fog.
	 * @type {Fog | undefined}
	 */
	fog = undefined

	/**
	 * Undefined means screen-space ambient occlusion is disabled for this camera.
	 * @type {SSAO | HBAO | undefined}
	 */
	ambientOcclusion = undefined

	/**
	 * Enabled camera prepasses.
	 * @type {number}
	 */
	prepasses = CameraPrepasses.None

	/**
	 * Lighting path selected for this camera's views.
	 * @type {number}
	 */
	lightingMode = CameraLightingMode.Forward

	/**
	 * @type {Matrix4}
	 */
	view = new Matrix4()

	/** @type {Affine3} */
	viewTransform = new Affine3()

	/** @type {Matrix4} */
	projectionMatrix = new Matrix4()

	/** @type {Matrix4} */
	viewProjectionMatrix = new Matrix4()

	/** @type {Matrix4} */
	inverseViewProjectionMatrix = new Matrix4()

	/**
	 * @param {RenderTarget | undefined} [target]
	 */
	constructor(target = undefined) {
		super()
		this.target = target
	}

	/**
	 * @override
	 * @param {Camera} object
	 * @param {Map<Object3D, Object3D>} [entityMap]
	 */
	copy(object, entityMap) {
		super.copy(/** @type {any} */(object), entityMap)
		this.near = object.near
		this.far = object.far
		this.clearColor = object.clearColor
			? (this.clearColor ? this.clearColor.copy(object.clearColor) : new Color().copy(object.clearColor))
			: undefined
		this.clearDepth = object.clearDepth
		this.clearStencil = object.clearStencil
		this.viewport.copy(object.viewport)
		this.scissor = object.scissor ? object.scissor.clone() : undefined
		this.depthRange.copy(object.depthRange)
		this.target = object.target
		this.projection = object.projection.clone()
		this.toneMapping = object.toneMapping ? object.toneMapping.clone() : undefined
		this.colorGrading = object.colorGrading ? object.colorGrading.clone() : undefined
		this.bloom = object.bloom ? object.bloom.clone() : undefined
		this.fog = object.fog ? object.fog.clone() : undefined
		this.ambientOcclusion = object.ambientOcclusion ? object.ambientOcclusion.clone() : undefined
		this.prepasses = object.prepasses
		this.lightingMode = object.lightingMode
		this.view.copy(object.view)
		this.viewTransform.copy(object.viewTransform)
		this.projectionMatrix.copy(object.projectionMatrix)
		this.viewProjectionMatrix.copy(object.viewProjectionMatrix)
		this.inverseViewProjectionMatrix.copy(object.inverseViewProjectionMatrix)
		return this
	}

	/**
	 * Projects a world-space point to normalized device coordinates.
	 * @param {Vector3} point
	 * @param {Vector3} [out]
	 * @returns {Vector3}
	 */
	project(point, out = new Vector3()) {
		return transformPoint(this.viewProjectionMatrix, point, out)
	}

	/**
	 * Unprojects normalized device coordinates to world space.
	 * @param {Vector3} point
	 * @param {Vector3} [out]
	 * @returns {Vector3}
	 */
	unproject(point, out = new Vector3()) {
		return transformPoint(this.inverseViewProjectionMatrix, point, out)
	}

	/**
	 * @override
	 * @param {Map<Object3D, Object3D>} [entityMap]
	 * @returns {this}
	 */
	clone(entityMap) {
		return super.clone(entityMap)
	}
	/**
	 * @override
	 */
	update() {
		super.update()
		Affine3.inverse(this.transform.world, this.viewTransform)
		Affine3.toMatrix4(this.viewTransform, this.view)
		this.projectionMatrix.copy(this.projection.asProjectionMatrix(this.near, this.far))
		Matrix4.multiply(this.projectionMatrix, this.view, this.viewProjectionMatrix)
		Matrix4.inverse(this.viewProjectionMatrix, this.inverseViewProjectionMatrix)
	}
}

/**
 * Transforms a point by a homogeneous matrix and divides by w.
 * @param {Matrix4} matrix
 * @param {Vector3} point
 * @param {Vector3} out
 * @returns {Vector3}
 */
function transformPoint(matrix, point, out) {
	const x = matrix.a * point.x + matrix.e * point.y + matrix.i * point.z + matrix.m
	const y = matrix.b * point.x + matrix.f * point.y + matrix.j * point.z + matrix.n
	const z = matrix.c * point.x + matrix.g * point.y + matrix.k * point.z + matrix.o
	const w = matrix.d * point.x + matrix.h * point.y + matrix.l * point.z + matrix.p
	return out.set(x / w, y / w, z / w)
}

/**
 * @typedef ReinhardToneMappingOptions
 * @property {number} [exposure]
 */

/**
 * @typedef AcesFilmicTonemappingOptions
 * @property {number} [exposure]
 */

/**
 * @typedef AgXTonemappingOptions
 * @property {number} [exposure]
 */

/**
 * @typedef HableTonemappingOptions
 * @property {number} [exposure]
 */

/**
 * @typedef KhronosPBRNeutralTonemappingOptions
 * @property {number} [exposure]
 */

/**
 * @typedef ColorGradingOptions
 * @property {number} [saturation]
 * @property {number} [contrast]
 * @property {number} [brightness]
 * @property {Texture} [lut] A 3D LUT sampled after the scalar grading controls.
 */

/**
 * @typedef BloomOptions
 * @property {number} [threshold]
 * @property {number} [intensity]
 * @property {number} [softKnee]
 */
