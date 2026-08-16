/**
 * One value, held for as long as it is worth holding, and computed exactly
 * once while several callers are asking.
 *
 * Every open page polls the status route on its own cadence, so one browser
 * with three tabs must not become three `git status` runs a tick. Sharing the
 * in-flight promise is the other half of that — the second caller in a burst
 * waits on the first load rather than starting its own.
 * @module @omdsh-plugins/omdsh-status/src/ttl-cache
 */

/** A held value and when it stops being served. */
interface Entry<T> {
  value: T
  expiresAt: number
}

/** Holds one value behind a caller-decided lifetime. */
export class TtlCache<T> {
  private entry: Entry<T> | undefined
  private inFlight: Promise<T> | undefined

  /**
   * @param ttl - how long a freshly loaded value is served, in ms. A function
   * so a caller can hold a good answer longer than a failed one.
   * @param now - the clock, injected so specs do not sleep.
   */
  constructor(
    private readonly ttl: (value: T) => number,
    private readonly now: () => number = Date.now,
  ) {}

  /**
   * The current value, loading only when the held one has expired.
   *
   * A REJECTED load is never held: the entry is written only on success, so
   * the next caller retries rather than inheriting a failure.
   * @param load - computes a fresh value.
   * @returns the held or freshly loaded value.
   */
  async read(load: () => Promise<T>): Promise<T> {
    const held = this.entry
    if (held !== undefined && held.expiresAt > this.now()) return held.value
    this.inFlight ??= load()
      .then((value) => {
        this.entry = { value, expiresAt: this.now() + this.ttl(value) }
        return value
      })
      .finally(() => { this.inFlight = undefined })
    return this.inFlight
  }

  /** Forget the held value, so the next read loads again. */
  invalidate(): void {
    this.entry = undefined
  }
}
