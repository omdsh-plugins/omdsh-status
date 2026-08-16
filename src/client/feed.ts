/**
 * One poll for the whole page.
 *
 * The readout sits in one seat — the session header's utilities row — but
 * React can mount the incoming header before it unmounts the outgoing one, and
 * a poll owned by the component would restart its clock every time the header
 * came and went. So the poll lives here, on the plugin's own fiber, and the
 * seat reads the snapshot through the `hooks` inject compartment.
 *
 * Three things move it: the clock, a change of conversation (immediately —
 * switching sessions must not show the previous project's counts for four
 * seconds), and the tab becoming visible again. And one thing stops it: a
 * hidden tab polls nothing, because a background tab spending `git status`
 * runs on a figure nobody is looking at is the definition of waste.
 *
 * Unlike the harness's own spend badge, a conversation change CLEARS the
 * previous answer rather than keeping it dimmed: the counts belong to the
 * directory they were read from, and under a different project's name they
 * are not even roughly true.
 *
 * The snapshot store is handed IN rather than created here, and the harness is
 * imported type-only as a consequence: `createSnapshotStore` lives behind a
 * `window.__ModuleLoader__` bundle that a test runner cannot import, so a
 * value import would mean this module's spec only runs against a linked
 * harness checkout. The polling rules are the part worth testing, and this way
 * they test from a bare clone.
 * @module @omdsh-plugins/omdsh-status/src/client/feed
 */

import type { SnapshotStore } from '@deepseek-ai/dsh-client-runtime/client'
import type { GitStatus } from '../shared.ts'

/** How often a visible page re-asks the host. */
export const POLL_INTERVAL_MS = 4_000

/** What the badge's git half reads. */
export interface StatusState {
  /** The conversation this state was read for; absent before the first read. */
  sessionId: string | undefined
  /** The newest answer; absent before the first one lands or while none is current. */
  git: GitStatus | null | undefined
  /** Why the newest attempt failed; absent while the last one succeeded. */
  error: string | undefined
  /** True while no answer has landed for the conversation on screen. */
  pending: boolean
}

/** The state a page starts in. */
export const INITIAL_STATUS_STATE: StatusState = {
  sessionId: undefined,
  git: undefined,
  error: undefined,
  pending: true,
}

/** What the feed needs from the world. */
export interface StatusFeedDeps {
  /** The snapshot store to publish into; the owner creates it (see the module note). */
  store: SnapshotStore<StatusState>
  /**
   * The conversation the page is showing.
   * @returns its id, or undefined on a page with none.
   */
  currentSession: () => string | undefined
  /**
   * Observe changes to that conversation.
   * @param listener - called after the current conversation changes.
   * @returns the unsubscribe.
   */
  onSessionChange: (listener: () => void) => () => void
  /**
   * Ask the host half.
   * @param sessionId - the conversation to report on.
   * @param signal - abandons a superseded poll.
   * @returns the counts, or null when the directory is not in a repository.
   */
  load: (sessionId: string, signal: AbortSignal) => Promise<GitStatus | null>
  /**
   * Whether polling should be paused; the document's own visibility by
   * default, and a seam a spec can hold open.
   * @returns true while nothing is on screen.
   */
  hidden?: () => boolean
}

/** The polling feed the readout reads. */
export class StatusFeed {
  /** The snapshot the badge reads (published through the `hooks` compartment). */
  readonly store: SnapshotStore<StatusState>

  private inFlight: AbortController | undefined
  private timer: ReturnType<typeof setInterval> | undefined
  /** The conversation the newest poll was for, so a late answer can be dropped. */
  private polledFor: string | undefined

  /**
   * @param deps - see {@link StatusFeedDeps}.
   */
  constructor(private readonly deps: StatusFeedDeps) {
    this.store = deps.store
  }

  /**
   * Ask once, now.
   *
   * A poll that lands after the conversation changed is DISCARDED rather than
   * published: it is the previous project's counts, and showing them under the
   * new project's name for one tick is worse than showing nothing.
   * @returns when the attempt has settled, published or discarded.
   */
  async poll(): Promise<void> {
    this.inFlight?.abort()
    const controller = new AbortController()
    this.inFlight = controller
    const sessionId = this.deps.currentSession()
    this.polledFor = sessionId
    // A page with no conversation has no project to read — reset rather than
    // hold the last one's counts for whenever a conversation returns.
    if (sessionId === undefined) {
      this.store.set(INITIAL_STATUS_STATE)
      return
    }
    const snapshot = this.store.getSnapshot()
    if (snapshot.sessionId !== sessionId) {
      this.store.set({ sessionId, git: undefined, error: undefined, pending: true })
    }
    try {
      const git = await this.deps.load(sessionId, controller.signal)
      if (controller.signal.aborted || this.polledFor !== sessionId) return
      this.store.set({ sessionId, git, error: undefined, pending: false })
    } catch (error: unknown) {
      if (controller.signal.aborted || this.polledFor !== sessionId) return
      const message = error instanceof Error ? error.message : String(error)
      // The last good counts are KEPT beside the error: a blip should dim the
      // badge's certainty, not blank out figures that are still roughly true.
      this.store.set({ ...this.store.getSnapshot(), error: message, pending: false })
    } finally {
      if (this.inFlight === controller) this.inFlight = undefined
    }
  }

  /**
   * Start polling, and stop when the returned disposer runs.
   * @returns the disposer; it aborts the in-flight poll with everything else.
   */
  start(): () => void {
    const hidden = this.deps.hidden ?? (() => typeof document !== 'undefined' && document.hidden)
    const tick = (): void => { if (!hidden()) void this.poll() }
    const wake = (): void => { if (!hidden()) void this.poll() }

    tick()
    this.timer = setInterval(tick, POLL_INTERVAL_MS)
    const unsubscribe = this.deps.onSessionChange(() => { void this.poll() })
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', wake)

    return () => {
      if (this.timer !== undefined) clearInterval(this.timer)
      this.timer = undefined
      unsubscribe()
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', wake)
      this.inFlight?.abort()
      this.inFlight = undefined
    }
  }
}
