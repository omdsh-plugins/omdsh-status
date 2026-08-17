/**
 * Project and git status at a glance, host half: one route, one `git status`
 * per directory every couple of seconds.
 *
 * The browser half already knows the project name — it holds the live
 * workspace list — so the only fact this half exists to add is what no
 * browser can read for itself: the working directory's git state. The route
 * takes a conversation id, resolves its working directory through the same
 * session state the harness keeps, and answers with the handful of counts the
 * badge draws. No path list, no diff, no branch graph ever reaches the
 * browser, and the whole route sits behind the same trust fence as `/api`.
 *
 * Two caches keep the poll cheap: per-directory git results are shared for a
 * couple of seconds across every open page, and the cold-session listing is
 * held long enough that background tabs do not re-walk the session directory.
 * @module @omdsh-plugins/omdsh-status
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { runGitStatus } from './git.ts'
import type { GitStatus } from './shared.ts'
import { ROUTE_PREFIX } from './shared.ts'
import { handleRequest } from './routes.ts'
import { isTrustedRequest } from './trust-fence.ts'
import { TtlCache } from './ttl-cache.ts'

export { GIT_TIMEOUT_MS, gitStatusArgs, gitStatusOf, parseBranchHeader, parsePorcelainBranch, runGitStatus, tallyGitLine } from './git.ts'
export type { BranchHeader, GitChildProcess, GitRunnerOptions, GitTally } from './git.ts'
export { handleRequest } from './routes.ts'
export type { RouteDeps } from './routes.ts'
export { ROUTE_PREFIX, STATUS_PATH, changeCount, isClean } from './shared.ts'
export type { GitStatus, StatusErrorBody, StatusErrorCode, StatusValue } from './shared.ts'
export { isLoopbackHostname, isTrustedRequest } from './trust-fence.ts'
export type { TrustRequest } from './trust-fence.ts'
export { TtlCache } from './ttl-cache.ts'
export { StatusError, writeError, writeJson } from './wire.ts'

/** Cordis plugin name. */
export const name = 'omdsh-status'

/**
 * Services required before anything mounts.
 *
 * All three are harness services, composed by the base and web-app bundles the
 * profile already carries — a composition without them fails at assembly, the
 * same way a harness row would.
 */
export const inject = ['webServer', 'webRuntime', 'sessions']

/**
 * The live-session face this plugin reads, structurally. A mirror rather than
 * an import: the concrete type lives in `@deepseek-ai/dsh-session`, and a
 * plugin compiled outside the harness typechecks its browser and host halves
 * as one program — stating the three fields this reads keeps that merge out
 * of the equation.
 */
interface SessionLike {
  id: string
  header: { cwd?: string }
}

/** The session store's live listing, as this plugin reads it. */
interface SessionStoreLike {
  list(): readonly SessionLike[]
}

/** One persisted session header, as the cold listing yields it. */
interface PersistedHeader {
  id: string
  cwd?: string
}

/** The cold-session listing, read lazily and only when a session is not live. */
interface SessionPersistenceLike {
  list(signal?: AbortSignal): Promise<readonly PersistedHeader[]>
}

/**
 * The web runtime's bind-derived trust values, as this plugin reads them. A
 * structural mirror rather than an import: the concrete type lives in the
 * `@deepseek-ai/dsh-web-app` BUNDLE package, and a feature plugin depending on
 * a bundle is backwards. Drift is contained to these two lines.
 */
interface WebRuntimeTrust {
  /** LAN literals sampled at bind, followed by explicit `--trusted-host` authorities. */
  trustedHosts: readonly string[]
}

/** How long one directory's git answer is shared across pages. */
const GIT_TTL_MS = 2_000

/** How long the cold-session listing is held before it is walked again. */
const LISTING_TTL_MS = 5_000

/**
 * Mount the host half.
 * @param ctx - host context carrying the webserver and session store.
 */
export function apply(ctx: Context): void {
  // Resolved by name rather than off the ambient Context: a plugin compiled
  // outside the harness monorepo merges the browser and host `Context`
  // declarations into ONE program, so `ctx.sessions` is whichever the
  // compiler saw first. At runtime cordis publishes exactly one service per
  // name, and in this process it is the host one.
  const sessions = ctx.get('sessions') as unknown as SessionStoreLike
  const webRuntime = ctx.get('webRuntime') as unknown as WebRuntimeTrust

  /** One git answer per directory, shared across pages for a couple of seconds. */
  const gitCache = new Map<string, TtlCache<GitStatus | null>>()

  /** The cold-session listing, held so background tabs do not re-walk the directory. */
  const coldListing = new TtlCache<readonly PersistedHeader[]>(() => LISTING_TTL_MS)

  /**
   * The git state of one directory, loaded at most once per
   * {@link GIT_TTL_MS} however many pages are asking.
   * @param cwd - the directory to report on.
   * @returns the counts, or null when the directory is not in a repository.
   */
  const readGit = (cwd: string): Promise<GitStatus | null> => {
    const held = gitCache.get(cwd) ?? new TtlCache<GitStatus | null>(() => GIT_TTL_MS)
    if (!gitCache.has(cwd)) gitCache.set(cwd, held)
    return held.read(async () => {
      try {
        return await runGitStatus(cwd)
      } catch {
        // A spawner-level surprise is "no git today", not an error to surface:
        // the badge draws the project name alone.
        return null
      }
    })
  }

  /**
   * The working directory of one conversation, live session first and the
   * persisted listing as the fallback for a conversation a second page has
   * open without having loaded here.
   * @param sessionId - the conversation being asked about.
   * @param signal - abandons the listing with the request.
   * @returns the directory, or undefined when nothing knows the conversation.
   */
  const resolveCwd = async (sessionId: string, signal?: AbortSignal): Promise<string | undefined> => {
    const live = sessions.list().find(item => item.id === sessionId)
    if (live !== undefined) return live.header.cwd
    const persistence = ctx.get('sessionPersistence') as unknown as SessionPersistenceLike | undefined
    if (persistence === undefined || typeof persistence.list !== 'function') return undefined
    const cold = await coldListing.read(() => persistence.list(signal))
    return cold.find(item => item.id === sessionId)?.cwd
  }

  /** The route's port: conversation id in, git counts out. */
  const status = async (sessionId: string, signal?: AbortSignal): Promise<GitStatus | null> => {
    const cwd = await resolveCwd(sessionId, signal)
    if (cwd === undefined || cwd === '') return null
    return readGit(cwd)
  }

  /** Whether this request's Host and browser markers are ours. */
  const trusted = (req: IncomingMessage): boolean => isTrustedRequest(req, webRuntime.trustedHosts)

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: ROUTE_PREFIX,
    handler: async (req: IncomingMessage, res: ServerResponse) => {
      if (!trusted(req)) {
        res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' })
        res.end('forbidden')
        return
      }
      await handleRequest(req, res, { status })
    },
  }), 'omdsh-status: status route')
}
