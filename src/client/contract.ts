/**
 * What this plugin's surface is handed.
 *
 * The seat lives in a slot the harness already declares —
 * `conversation.session.header.utilities` (ui-conversation's right-hand
 * header row) — so no SlotMap merge belongs here: this package contributes an
 * entry and declares nothing.
 *
 * The slot is session-scoped while the two feeds behind it are page-scoped,
 * which is why they arrive through the reserved `hooks` inject compartment
 * rather than declared stores: a store handle mounts under one scope and one
 * only. The host half is reached over same-origin HTTP, not over ctx.
 * @module @omdsh-plugins/omdsh-status/src/client/contract
 */

import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-runtime/client'
// Type-only: pulls ui-conversation's SlotMap merge (the target slot) into this
// program. A value import would be a purity error.
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { StatusState } from './feed.ts'
import type { ProjectState } from './project.ts'

/** The two feeds, as the readout receives them. */
export interface StatusInjected {
  /** Framework-bound sources, delivered as `useStatus` and `useProject`. */
  hooks: {
    /** The git counts of the current conversation, and whether they have landed. */
    status: ObservableSnapshot<StatusState>
    /** The project the current conversation lives in, derived from the live lists. */
    project: ObservableSnapshot<ProjectState>
  }
}

/** Full props of the readout in the session header's utilities row. */
export type HeaderStatusProps =
  PropsRuntime<'conversation.session.header.utilities'>
  & InjectFace<StatusInjected>
  & PropsLocale<'omdsh-status'>
