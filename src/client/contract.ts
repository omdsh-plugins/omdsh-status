/**
 * What this plugin's surfaces are handed.
 *
 * Two seats, both in slots the harness already declares, so no SlotMap merge
 * belongs here: this package contributes entries and declares nothing.
 *
 * - `conversation.session.header.utilities` (ui-conversation) — the right-hand
 *   header row, the readout's home;
 * - `shell.overlay` (ui-layout) — the frame-wide floating layer, where the
 *   same readout holds that row's corner while the header is away.
 *
 * The two sit in DIFFERENT SCOPES — session for the header, root for the
 * overlay — and the two feeds behind them are page-scoped, which is why the
 * feeds arrive through the reserved `hooks` inject compartment rather than
 * declared stores: a store handle mounts under one scope and one only. The host
 * half is reached over same-origin HTTP, not over ctx.
 * @module @omdsh-plugins/omdsh-status/src/client/contract
 */

import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
// Type-only: pulls ui-conversation's and ui-layout's SlotMap merges (the two
// target slots) into this program. A value import would be a purity error.
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
// Type-only: pulls sessionId, useSession, and useSessions standard-kit merges.
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type { StatusState } from './feed.ts'
import type { ProjectState } from './project.ts'

/** The feeds and the seat register, as the two surfaces receive them. */
export interface StatusInjected {
  /** Framework-bound sources, delivered as `useStatus`, `useProject`, `useHeaderSeats`. */
  hooks: {
    /** The git counts of the current conversation, and whether they have landed. */
    status: ObservableSnapshot<StatusState>
    /** The project the current conversation lives in, derived from the live lists. */
    project: ObservableSnapshot<ProjectState>
    /** The conversations whose header is showing the readout right now. */
    headerSeats: ObservableSnapshot<readonly string[]>
  }
  /**
   * Announce that the header seat is drawn for one conversation, so the
   * stand-in stands down.
   * @param sessionId - the conversation the header entry is rendering for.
   * @returns the release; called when that entry unmounts.
   */
  claimHeaderSeat: (sessionId: string) => () => void
}

/** Full props of the readout in the session header's utilities row. */
export type HeaderStatusProps =
  PropsRuntime<'conversation.session.header.utilities'>
  & InjectFace<StatusInjected>
  & PropsLocale<'omdsh-status'>

/** Full props of the stand-in on the frame's floating layer. */
export type OverlayStatusProps =
  PropsRuntime<'shell.overlay'>
  & InjectFace<StatusInjected>
  & PropsLocale<'omdsh-status'>
