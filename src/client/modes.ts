/**
 * Whether the conversation on screen is a CHAT — the one posture this readout
 * has nothing to say about.
 *
 * A chat is not work in a project. It lives in the managed Chat workspace
 * under the harness's own home, which is a directory the harness keeps rather
 * than one a person chose, so naming it beside a branch reads as a project the
 * user does not have — and the git counts of the harness's home are a fact
 * about the harness, not about anything the reader is doing. So the readout
 * draws nothing there, and polls nothing either.
 *
 * The answer comes from `sessionModes`, the registry `@omdsh-plugins/omdsh-basemode`
 * publishes: it asks each mode which conversations are its own, and the chat
 * segment's rule (`omdsh-chatmode`'s "is it accounted under the Chat
 * workspace") is the same one the mode switch is derived from. Following it
 * rather than re-deriving it is what keeps the readout and the switch from
 * ever disagreeing on screen.
 *
 * Absence is the off state, per rule 9 of the conventions: a profile composed
 * without the mode system has no Chat posture to hide from, this watch answers
 * "not a chat" for every conversation, and the readout behaves exactly as it
 * did before this module existed.
 * @module @omdsh-plugins/omdsh-status/src/client/modes
 */

import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-runtime/client'

/**
 * Service name the mode registry is published under, by
 * `@omdsh-plugins/omdsh-basemode`.
 *
 * A literal rather than an import: cordis binds services by name at runtime,
 * and a cross-plugin value import is a client-bundle purity error. The name is
 * a wire word the packages share, not a symbol one of them owns.
 */
export const SESSION_MODES = 'sessionModes'

/**
 * The segment id the Chat posture is registered under, by
 * `@omdsh-plugins/omdsh-chatmode`.
 *
 * A wire word for the same reason, and one already spelled this way elsewhere
 * in the collection — `omdsh-shortcuts` binds its mode chords to `chat`,
 * `work` and `code` as literals, with no dependency on the packages that
 * register them. An id nobody registered simply never matches, which is the
 * whole behaviour this plugin needs from the off state.
 */
export const CHAT_SEGMENT = 'chat'

/** As much of one mode segment as this plugin reads: which mode it is. */
export interface ModeSegmentLike {
  readonly id: string
}

/**
 * As much of the mode registry as a project readout needs.
 *
 * Narrowed on purpose rather than imported whole: a plugin that REGISTERS a
 * segment takes base's full `SessionModes` type, one that only reads a slice
 * declares its own face and no package dependency at all.
 */
export interface IModeSegments {
  /**
   * Which mode a conversation belongs to.
   * @param sessionId - the conversation being classified.
   * @returns the owning segment, or undefined when no mode claims it.
   */
  modeOf(sessionId: string): ModeSegmentLike | undefined
  /** The registered segments; it publishes as modes come and go. */
  readonly store: ObservableSnapshot<readonly ModeSegmentLike[]>
}

/** Follows the composed mode system, and answers "not a chat" without one. */
export class ChatWatch {
  private modes: IModeSegments | undefined

  /**
   * Follow a mode registry until the returned release is called.
   * @param modes - the resolved registry.
   * @param changed - called when the classification may have moved: a mode
   * arriving or leaving, and the release itself.
   * @returns the release, which hands the answer back to "no chats here".
   */
  follow(modes: IModeSegments, changed: () => void): () => void {
    this.modes = modes
    const stop = modes.store.subscribe(changed)
    changed()
    return () => {
      stop()
      if (this.modes === modes) this.modes = undefined
      changed()
    }
  }

  /**
   * Whether one conversation is a chat.
   *
   * Asked per conversation rather than read off the active segment, because
   * that is the question a session-scoped seat has: the readout is drawn for
   * the conversation the header belongs to, and which posture holds the column
   * is a different fact about a different screen.
   * @param sessionId - the conversation being classified.
   * @returns true only while a composed mode system says so.
   */
  holds(sessionId: string): boolean {
    try {
      return this.modes?.modeOf(sessionId)?.id === CHAT_SEGMENT
    } catch {
      // A contributor's classifier that throws declines the conversation. The
      // readout showing a project it should have hidden is a smaller failure
      // than the header row going down with it.
      return false
    }
  }
}
