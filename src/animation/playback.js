import { PlaybackRepeat } from "./repeat.js"

export class Playback {
  /**
   * @type {number}
   */
  speed = 1

  /**
   * @type {number}
   */
  duration = 1

  /**
   * @type {number}
   */
  offset = 0

  /**
   * @type {number}
   */
  elapsed = 0

  /**
   * @type {number}
   */
  current = 0

  /**
   * @type {PlaybackRepeat}
   */
  repeatMode = PlaybackRepeat.None

  /**
   * @type {boolean}
   */
  paused = false

  /**
   * @param {PlaybackSettings} [options]
   */
  constructor({
    duration = 1,
    offset = 0,
    speed = 1,
    repeatMode = PlaybackRepeat.None
  } = {}) {
    this.duration = duration
    this.offset = offset
    this.speed = speed
    this.repeatMode = repeatMode
  }

  /**
   * @param {Playback} playback
   * @returns {this}
   */
  copy(playback) {
    this.speed = playback.speed
    this.duration = playback.duration
    this.offset = playback.offset
    this.elapsed = playback.elapsed
    this.current = playback.current
    this.repeatMode = playback.repeatMode
    this.paused = playback.paused

    return this
  }

  /**
   * @returns {Playback}
   */
  clone() {
    return new Playback().copy(this)
  }

  start() {
    this.elapsed = 0
    this.current = this.offset
    this.play()

    return this
  }

  stop() {
    this.elapsed = 0
    this.current = this.offset
    this.pause()

    return this
  }

  play() {
    this.paused = false
    return this
  }

  pause() {
    this.paused = true
    return this
  }

  /**
   * @param {number} delta
   */
  update(delta) {
    if (this.paused) {
      return this
    }

    this.elapsed += delta * this.speed

    switch (this.repeatMode) {
      case PlaybackRepeat.None:
        this.elapsed = Math.max(0, Math.min(this.duration - this.offset, this.elapsed))
        this.current = this.offset + this.elapsed
        break

      case PlaybackRepeat.Forever: {
        const range = this.duration - this.offset
        this.current = this.offset + (((this.elapsed % range) + range) % range)
        break
      }

      case PlaybackRepeat.Mirror: {
        const range = this.duration - this.offset
        const cycle = range * 2
        const phase = (((this.elapsed % cycle) + cycle) % cycle)
        this.current = this.offset + (phase <= range ? phase : cycle - phase)
        break
      }
    }

    if (Number.isNaN(this.current)) {
      this.current = this.offset
    }

    return this
  }
}

/**
 * Serialized form of `Playback`.
 *
 * @typedef PlaybackSerial
 * @property {number} speed
 * @property {number} duration
 * @property {number} offset
 * @property {number} elapsed
 * @property {number} repeatMode
 * @property {boolean} paused
 */

/**
 * @typedef PlaybackSettings
 * @property {number} [duration]
 * @property {number} [offset]
 * @property {number} [speed]
 * @property {PlaybackRepeat} [repeatMode]
 */

