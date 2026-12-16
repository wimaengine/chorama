import { clamp, Quaternion, Vector3 } from "../math/index.js"
import { CameraController } from "./camera.js"

/** @import { Camera } from "../objects/index.js" */

const movementKeys = new Set([
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "KeyQ",
  "KeyE",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ShiftLeft",
  "ShiftRight",
  "KeyM"
])

export class FreeCameraController extends CameraController {
  yaw = 0
  pitch = 0
  sensitivity = 0.2
  walkSpeed = 3
  runSpeed = 9
  friction = 25
  scrollFactor = 0.08
  speedMultiplier = 1

  #keyboardTarget
  #documentTarget
  #toggleCapture = false
  #velocity = new Vector3()
  #movement = new Vector3()
  #worldMovement = new Vector3()
  #forward = new Vector3(0, 0, -1)
  #yawRotation = new Quaternion()
  #pitchRotation = new Quaternion()
  #keydown
  #keyup
  #pointerdown
  #pointerup
  #pointerlockchange
  #pointerlockerror

  /**
   * @param {Camera} camera
   * @param {EventTarget} [targetElement]
   * @param {EventTarget} [keyboardTarget]
   */
  constructor(camera, targetElement, keyboardTarget = getDefaultKeyboardTarget(targetElement)) {
    super(camera, targetElement)
    this.#keyboardTarget = keyboardTarget ?? this.targetElement
    this.#documentTarget = typeof document === "undefined" ? undefined : document

    this.#keydown = /** @type {EventListener} */ (this.handleKeyDown.bind(this))
    this.#keyup = /** @type {EventListener} */ (this.handleKeyUp.bind(this))
    this.#pointerdown = /** @type {EventListener} */ (this.handleCaptureDown.bind(this))
    this.#pointerup = /** @type {EventListener} */ (this.handleCaptureUp.bind(this))
    this.#pointerlockchange = /** @type {EventListener} */ (this.handlePointerLockChange.bind(this))
    this.#pointerlockerror = /** @type {EventListener} */ (this.handlePointerLockError.bind(this))
    // Read input before GUI controls can stop key events from bubbling.
    this.#keyboardTarget.addEventListener("keydown", this.#keydown, true)
    this.#keyboardTarget.addEventListener("keyup", this.#keyup, true)
    this.targetElement.addEventListener("pointerdown", this.#pointerdown)
    this.targetElement.addEventListener("pointerup", this.#pointerup)
    this.#documentTarget?.addEventListener("pointerlockchange", this.#pointerlockchange)
    this.#documentTarget?.addEventListener("pointerlockerror", this.#pointerlockerror)

    this.syncFromCamera()
  }

  /**
   * Reads the initial view direction from the camera transform.
   * @returns {this}
   */
  syncFromCamera() {
    const forward = Quaternion.transformVector3(
      this.camera.transform.orientation,
      this.#forward.set(0, 0, -1)
    ).normalize()
    this.yaw = Math.atan2(-forward.x, -forward.z)
    this.pitch = Math.asin(clamp(forward.y, -1, 1))
    return this
  }

  /** @override */
  update(deltaTime = 1 / 60) {
    const elapsed = Math.max(0, Math.min(deltaTime, 0.1))
    this.updateLook()
    this.updateMovement(elapsed)
  }

  updateLook() {
    if (this.isPointerCaptured()) {
      const radiansPerPixel = this.sensitivity / 180
      this.yaw -= this.mouseDelta.x * radiansPerPixel
      this.pitch -= this.mouseDelta.y * radiansPerPixel
      this.pitch = clamp(this.pitch, -Math.PI / 2 + 0.0001, Math.PI / 2 - 0.0001)
      Quaternion.fromAxisAngle(Vector3.Y, this.yaw, this.#yawRotation)
      Quaternion.fromAxisAngle(Vector3.X, this.pitch, this.#pitchRotation)
      Quaternion.multiply(this.#yawRotation, this.#pitchRotation, this.camera.transform.orientation)
    }
    this.mouseDelta.set(0, 0)
  }

  /**
   * @override
   * @param {PointerEvent} event
   */
  onMouseMove(event) {
    if (this.isPointerCaptured()) {
      this.mouseDelta.x += event.movementX
      this.mouseDelta.y += event.movementY
    }
  }

  /**
   * @override
   * @param {WheelEvent} event
   */
  onWheel(event) {
    const delta = event.deltaMode === 1
      ? event.deltaY
      : event.deltaMode === 2
        ? event.deltaY * 10
        : event.deltaY / 100
    this.speedMultiplier = clamp(
      this.speedMultiplier * Math.exp(-delta * this.scrollFactor),
      0.01,
      1000
    )
  }

  /**
   * @param {number} deltaTime
   */
  updateMovement(deltaTime) {
    const x = Number(hasKey(this.keys, "KeyD", "ArrowRight")) - Number(hasKey(this.keys, "KeyA", "ArrowLeft"))
    const y = Number(hasKey(this.keys, "KeyE")) - Number(hasKey(this.keys, "KeyQ"))
    const z = Number(hasKey(this.keys, "KeyS", "ArrowDown")) - Number(hasKey(this.keys, "KeyW", "ArrowUp"))
    const inputLength = Math.hypot(x, y, z)
    const speed = (hasKey(this.keys, "ShiftLeft", "ShiftRight") ? this.runSpeed : this.walkSpeed) * this.speedMultiplier

    if (inputLength > 0) {
      const scale = speed / inputLength
      this.#velocity.set(x * scale, y * scale, z * scale)
    } else {
      const damping = Math.exp(-this.friction * deltaTime)
      this.#velocity.set(
        this.#velocity.x * damping,
        this.#velocity.y * damping,
        this.#velocity.z * damping
      )
    }

    this.#movement.set(this.#velocity.x, 0, this.#velocity.z)
    this.#worldMovement.copy(
      Quaternion.transformVector3(this.camera.transform.orientation, this.#movement)
    )
    this.camera.transform.position.x += this.#worldMovement.x * deltaTime
    this.camera.transform.position.y += (this.#worldMovement.y + this.#velocity.y) * deltaTime
    this.camera.transform.position.z += this.#worldMovement.z * deltaTime
  }

  /**
   * @param {KeyboardEvent} event
   */
  handleKeyDown(event) {
    if (!movementKeys.has(event.code)) return
    event.preventDefault()
    this.keys.add(event.code)

    if (event.code === "KeyM" && !event.repeat) {
      this.#toggleCapture = !this.#toggleCapture
      if (this.#toggleCapture) this.requestPointerCapture()
      else this.releasePointerCapture()
    }
  }

  /**
   * @param {KeyboardEvent} event
   */
  handleKeyUp(event) {
    this.keys.delete(event.code)
  }

  /**
   * @param {PointerEvent} event
   */
  handleCaptureDown(event) {
    if (event.button !== 2) return
    this.requestPointerCapture()
  }

  /**
   * @param {PointerEvent} event
   */
  handleCaptureUp(event) {
    if (event.button !== 2) return
    if (!this.#toggleCapture) this.releasePointerCapture()
  }

  handlePointerLockChange() {
    if (this.isPointerCaptured()) return
    this.#toggleCapture = false
    this.mouseDelta.set(0, 0)
  }

  handlePointerLockError() {
    this.#toggleCapture = false
    this.mouseDelta.set(0, 0)
  }

  requestPointerCapture() {
    const target = /** @type {EventTarget & { requestPointerLock?: () => void | Promise<void> }} */ (this.targetElement)
    try {
      const result = target.requestPointerLock?.()
      result?.catch(() => this.handlePointerLockError())
    } catch {
      this.handlePointerLockError()
    }
  }

  releasePointerCapture() {
    if (this.isPointerCaptured()) this.#documentTarget?.exitPointerLock?.()
  }

  isPointerCaptured() {
    return this.#documentTarget?.pointerLockElement === this.targetElement
  }

  /** @override */
  dispose() {
    this.#keyboardTarget.removeEventListener("keydown", this.#keydown, true)
    this.#keyboardTarget.removeEventListener("keyup", this.#keyup, true)
    this.targetElement.removeEventListener("pointerdown", this.#pointerdown)
    this.targetElement.removeEventListener("pointerup", this.#pointerup)
    this.#documentTarget?.removeEventListener("pointerlockchange", this.#pointerlockchange)
    this.#documentTarget?.removeEventListener("pointerlockerror", this.#pointerlockerror)
    this.releasePointerCapture()
    super.dispose()
  }
}

/**
 * @param {Set<string>} keys
 * @param {string} primary
 * @param {string} [alias]
 */
function hasKey(keys, primary, alias) {
  return keys.has(primary) || (alias !== undefined && keys.has(alias))
}

/**
 * @param {EventTarget | undefined} targetElement
 */
function getDefaultKeyboardTarget(targetElement) {
  if (typeof window !== "undefined") return window
  return targetElement
}
