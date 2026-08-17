/**
 * Project and git status at a glance, browser half. Two entries into slots the
 * harness already declares, over one poll:
 *
 * - `conversation.session.header.utilities` (ui-conversation) — the readout in
 *   the conversation header, just left of the harness's own Session log
 *   export button: the current project's name, and beside it the git branch
 *   with the counts of what has changed. The slot renders in the header's
 *   trailing cluster; an `order` below the harness's default keeps the readout
 *   left of the log button rather than right of it.
 * - `conversation.input.dock` (ui-conversation) — the same readout in the row
 *   above the composer card, for the conversations whose header the harness is
 *   not drawing at all. That is a blank one, which is the moment the answer is
 *   worth most: a new session in a project, about to be told what to do in it.
 *   Exactly one of the two ever draws; see [seats](./seats.tsx).
 *
 * Nothing here is a harness change: the slot is a published seat, the
 * registration goes through `slots.inject()` (which waits for the declaration,
 * withdraws with it, and re-registers if it returns), and removing this
 * plugin's row removes the readout and the poll behind it.
 *
 * One companion is READ and never required: `sessionModes`, on a restricted
 * fiber, so a chat gets no readout and no poll (see [modes](./modes.ts)). A
 * profile without a mode system behaves exactly as this plugin did before.
 * @module @omdsh-plugins/omdsh-status/client
 */

import { createSnapshotStore } from '@deepseek-ai/dsh-client-runtime/client'
import type { ClientContext, ISessions, IWorkspaces } from '@deepseek-ai/dsh-client-runtime/client'
// Type-only: pulls the locale plugin's Context merge (ctx.locale).
import type {} from '@deepseek-ai/dsh-client-locale/client'
import { fetchGitStatus } from './api.ts'
import type { StatusInjected } from './contract.ts'
import { INITIAL_STATUS_STATE, StatusFeed } from './feed.ts'
import type { StatusState } from './feed.ts'
import { en, zh, type StatusKey } from './locales.ts'
import { HeaderSeats } from './header-seat.ts'
import { ChatWatch, SESSION_MODES } from './modes.ts'
import type { IModeSegments } from './modes.ts'
import { NO_PROJECT, projectOf } from './project.ts'
import type { ProjectState } from './project.ts'
import { DockStatus, HeaderStatus } from './seats.tsx'

export type { StatusState } from './feed.ts'
export { INITIAL_STATUS_STATE, POLL_INTERVAL_MS, StatusFeed } from './feed.ts'
export type { StatusFeedDeps } from './feed.ts'
export { StatusRequestError, fetchGitStatus } from './api.ts'
export type { StatusInjected, HeaderStatusProps, DockStatusProps } from './contract.ts'
export { HeaderSeats } from './header-seat.ts'
export { CHAT_SEGMENT, ChatWatch, SESSION_MODES } from './modes.ts'
export type { IModeSegments, ModeSegmentLike } from './modes.ts'
export { basenameOf, NO_PROJECT, projectOf } from './project.ts'
export type { ProjectState } from './project.ts'
export { DockStatus, HeaderStatus } from './seats.tsx'
export { StatusReadout } from './StatusReadout.tsx'
export type { StatusReadoutProps } from './StatusReadout.tsx'
export type { StatusKey } from './locales.ts'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** The readout's copy. Named for the package: a namespace has one owner. */
    'omdsh-status': StatusKey
  }
}

/** Dictionary namespace owned by this plugin. */
const NS = 'omdsh-status'

/**
 * Where the readout sits among the header's utilities.
 *
 * The harness's own utility (the Session log export button) registers at the
 * default order, and entries render in ascending order — so an order below
 * the default keeps this readout on its LEFT: project and branch first, the
 * export button last. Nothing this package knows of uses the band below zero;
 * a deployment that later installs something even further left may renumber,
 * which is the slot system's stated answer to "just left of the log button".
 */
export const UTILITIES_ORDER = -1

/**
 * Where the understudy sits in the row above the composer card.
 *
 * Below the default, so it stays the line closest to the hero's own workspace
 * chip: a queue row or a todo strip registered later is about the work, and
 * this is about where the work will happen.
 */
export const DOCK_ORDER = -1

/** Required services (cordis fiber inject). */
export const inject = ['slots', 'sessions', 'workspaces', 'locale']

/**
 * Mount the readout and the poll behind it.
 * @param ctx - client root context.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'omdsh-status: dictionaries')

  // Resolved by name and cast to the real face: a package compiled outside the
  // harness typechecks its browser and host halves as ONE program, so
  // `ctx.sessions` is whichever Context declaration the compiler saw first.
  const sessions = ctx.get('sessions') as unknown as ISessions
  const workspaces = ctx.get('workspaces') as unknown as IWorkspaces

  // Plugin-owned observables rather than declared stores: the target slot is
  // session-scoped while both feeds are page-scoped, and a store handle mounts
  // under one scope and one only. The `hooks` compartment is the sanctioned
  // channel for exactly this.
  const projectStore = createSnapshotStore<ProjectState>(NO_PROJECT)
  const statusStore = createSnapshotStore<StatusState>(INITIAL_STATUS_STATE)

  // Which conversations are chats, once a mode system is composed — see
  // [modes](./modes.ts). Until one is, nothing is a chat and nothing hides.
  const chats = new ChatWatch()

  // Which conversations have the readout in their header right now, so the
  // understudy under the composer never doubles it.
  const seats = new HeaderSeats(createSnapshotStore<readonly string[]>([]))

  /** Re-derive the project from the live lists, and only publish when it moved. */
  const publishProject = (): void => {
    const next = projectOf(
      sessions.list.getSnapshot(),
      workspaces.list.getSnapshot(),
      sessionId => chats.holds(sessionId),
    )
    const held = projectStore.getSnapshot()
    if (held.title === next.title && held.path === next.path) return
    projectStore.set(next)
  }
  ctx.effect(() => {
    const stops = [
      sessions.list.subscribe(publishProject),
      workspaces.list.subscribe(publishProject),
    ]
    publishProject()
    return () => { for (const stop of stops) stop() }
  }, 'omdsh-status: derived project')

  // The mode system, when one is composed. A RESTRICTED fiber rather than this
  // package's own `inject`: naming another plugin's service there leaves the
  // entry pending forever in a profile without it, which fails the boot audit
  // and takes the whole page down (rule 9 of the conventions).
  ctx.inject([SESSION_MODES], (mctx) => {
    const modes = mctx.get(SESSION_MODES) as unknown as IModeSegments | undefined
    if (modes === undefined) return
    mctx.effect(() => chats.follow(modes, publishProject), 'omdsh-status: no readout on a chat')
  })

  /**
   * The conversation the poll is FOR: the current one, and only while it names
   * a project.
   *
   * Derived from the published project rather than from the selection, so the
   * two never disagree — the readout draws nothing without a project, and
   * spending a `git status` every four seconds on a directory nothing is going
   * to draw is the waste this plugin already refuses for a background tab.
   * @returns the conversation to report on, or undefined for none.
   */
  const polledSession = (): string | undefined => {
    if (projectStore.getSnapshot().title === undefined) return undefined
    return sessions.list.getSnapshot().current
  }

  const feed = new StatusFeed({
    store: statusStore,
    currentSession: polledSession,
    onSessionChange: (listener) => {
      let last = polledSession()
      const check = (): void => {
        const next = polledSession()
        if (next === last) return
        last = next
        listener()
      }
      // Both sources: the selection moves on a navigation, and the project
      // moves when the workspace list lands — or when a mode plugin arrives
      // and the conversation on screen turns out to be a chat.
      const stops = [sessions.list.subscribe(check), projectStore.subscribe(check)]
      return () => { for (const stop of stops) stop() }
    },
    load: (sessionId, signal) => fetchGitStatus(sessionId, signal),
  })
  ctx.effect(() => feed.start(), 'omdsh-status: status poll')

  const injected = (): StatusInjected => ({
    hooks: { status: statusStore, project: projectStore, headerSeats: seats.store },
    claimHeaderSeat: sessionId => seats.claim(sessionId),
  })

  ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
    name: 'conversation.session.header.utilities',
    id: 'omdsh-status',
    order: UTILITIES_ORDER,
    locale: NS,
    inject: injected,
  }, HeaderStatus))

  // The understudy, for the conversations whose header the harness is not
  // drawing — a blank one, which is exactly when a person is deciding what to
  // do in this project. It stands down on its own the moment the header entry
  // above announces itself; see [seats](./seats.tsx).
  //
  // The row ABOVE the card rather than the band under it, which is where an
  // ambient readout would otherwise belong: `conversation.composer.dock` is
  // not rendered at all while a conversation is blank (it is the shipped stats
  // line's home, and there are no stats yet), and blank is the only state this
  // entry exists for. Above the card it lands under the hero's own workspace
  // chip, which is where a person is already looking.
  ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock',
    id: 'omdsh-status-understudy',
    order: DOCK_ORDER,
    locale: NS,
    inject: injected,
  }, DockStatus))
}
