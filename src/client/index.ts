/**
 * Project and git status at a glance, browser half. One entry into a slot the
 * harness already declares, over one poll:
 *
 * - `conversation.session.header.utilities` (ui-conversation) — the readout in
 *   the conversation header, just left of the harness's own Session log
 *   export button: the current project's name, and beside it the git branch
 *   with the counts of what has changed. The slot renders in the header's
 *   trailing cluster; an `order` below the harness's default keeps the readout
 *   left of the log button rather than right of it.
 *
 * Nothing here is a harness change: the slot is a published seat, the
 * registration goes through `slots.inject()` (which waits for the declaration,
 * withdraws with it, and re-registers if it returns), and removing this
 * plugin's row removes the readout and the poll behind it.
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
import { NO_PROJECT, projectOf } from './project.ts'
import type { ProjectState } from './project.ts'
import { StatusReadout } from './StatusReadout.tsx'

export type { StatusState } from './feed.ts'
export { INITIAL_STATUS_STATE, POLL_INTERVAL_MS, StatusFeed } from './feed.ts'
export type { StatusFeedDeps } from './feed.ts'
export { StatusRequestError, fetchGitStatus } from './api.ts'
export type { StatusInjected, HeaderStatusProps } from './contract.ts'
export { basenameOf, NO_PROJECT, projectOf } from './project.ts'
export type { ProjectState } from './project.ts'
export { StatusReadout } from './StatusReadout.tsx'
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

  /** Re-derive the project from the live lists, and only publish when it moved. */
  const publishProject = (): void => {
    const next = projectOf(sessions.list.getSnapshot(), workspaces.list.getSnapshot())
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

  const feed = new StatusFeed({
    store: statusStore,
    currentSession: () => sessions.list.getSnapshot().current,
    onSessionChange: (listener) => {
      let last = sessions.list.getSnapshot().current
      return sessions.list.subscribe(() => {
        const next = sessions.list.getSnapshot().current
        if (next === last) return
        last = next
        listener()
      })
    },
    load: (sessionId, signal) => fetchGitStatus(sessionId, signal),
  })
  ctx.effect(() => feed.start(), 'omdsh-status: status poll')

  ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
    name: 'conversation.session.header.utilities',
    id: 'omdsh-status',
    order: UTILITIES_ORDER,
    locale: NS,
    inject: (): StatusInjected => ({
      hooks: { status: statusStore, project: projectStore },
    }),
  }, StatusReadout))
}
