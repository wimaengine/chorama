/** @enum {number} */
export const TaskStatus = /** @type {const} */({
  Pending: 0,
  Fulfilled: 1,
  Rejected: 2
})

/**
 * Wraps a promise so callers can poll for its settlement without awaiting it.
 *
 * @template T
 */
export class Task {
  /** @type {Promise<T>} */
  promise

  /** @type {number} */
  status = TaskStatus.Pending

  /** @type {T | undefined} */
  value

  /** @type {unknown} */
  error

  /**
   * @param {Promise<T>} promise
   */
  constructor(promise) {
    this.promise = Promise.resolve(promise)

    // Observe rejection immediately; callers can inspect it through poll().
    this.promise.then(
      (value) => {
        this.value = value
        this.status = TaskStatus.Fulfilled
      },
      (error) => {
        this.error = error
        this.status = TaskStatus.Rejected
      }
    )
  }

  /**
   * Return the current settlement state and, when fulfilled, its value.
   *
   * @returns {{ status: 0 } | { status: 1, value: T } | { status: 2, error: unknown }}
   */
  poll() {
    if (this.status === TaskStatus.Pending) {
      return { status: TaskStatus.Pending }
    }

    if (this.status === TaskStatus.Fulfilled) {
      return { status: TaskStatus.Fulfilled, value: /** @type {T} */ (this.value) }
    }

    return { status: TaskStatus.Rejected, error: this.error }
  }
}
