/**
 * Which conversations currently have the readout in their session header.
 *
 * The header is the readout's home, and the harness clears its whole chrome —
 * title, tabs, and the utility row the readout sits in — while a conversation
 * is still blank. That is precisely the moment the reader most wants the
 * answer: a new session in a project, about to be told what to do IN that
 * project, with nothing on screen naming the branch it will touch. So there is
 * a second seat under the composer, and this is what keeps the two from ever
 * showing at once.
 *
 * It reports MOUNT, not the rule behind it. When the header hides its chrome is
 * ui-conversation's own business (today: while the conversation is blank), and
 * re-deriving that rule here would be a private copy that drifts into either
 * two readouts or none. The header entry announces itself while it is on
 * screen; the understudy renders only while no announcement stands for its
 * conversation — true whatever the reason the header is away.
 *
 * Keyed by conversation, and a COUNT per key rather than a flag: entries are
 * per-session, React can mount the incoming header before unmounting the
 * outgoing one, and it re-runs an effect it has already cleaned up.
 *
 * The snapshot store is handed IN rather than created here, for the reason
 * [feed](./feed.ts) states at length: `createSnapshotStore` lives behind a
 * `window.__ModuleLoader__` bundle that a test runner cannot import, so
 * creating one here would mean this module's spec only runs against a linked
 * harness checkout. The counting rules are the part worth testing, and this way
 * they test from a bare clone.
 * @module @omdsh-plugins/omdsh-status/src/client/header-seat
 */

import type { SnapshotStore } from '@deepseek-ai/dsh-client-runtime/client'

/** The conversations whose header is showing the readout. */
export class HeaderSeats {
  /** Live claims per conversation; the snapshot is its key set. */
  private readonly claims = new Map<string, number>()

  /**
   * @param store - the snapshot store to publish into; the owner creates it
   * (see the module note). The understudy reads it through the `hooks`
   * compartment.
   */
  constructor(readonly store: SnapshotStore<readonly string[]>) {}

  /**
   * Announce that the header is showing this conversation's readout.
   * @param sessionId - the conversation whose header entry mounted.
   * @returns the release, safe to call more than once.
   */
  claim(sessionId: string): () => void {
    this.claims.set(sessionId, (this.claims.get(sessionId) ?? 0) + 1)
    this.publish()
    let released = false
    return () => {
      if (released) return
      released = true
      const left = (this.claims.get(sessionId) ?? 1) - 1
      if (left > 0) this.claims.set(sessionId, left)
      else this.claims.delete(sessionId)
      this.publish()
    }
  }

  /** Publish the key set as a fresh array, so a snapshot never mutates underfoot. */
  private publish(): void {
    this.store.set([...this.claims.keys()])
  }
}
