/**
 * The one route this plugin serves: `GET /omdsh-status/status?session=<id>`.
 *
 * One route rather than two, because the badge draws one fact: the git state
 * of the conversation's working directory. The project name beside it is the
 * browser's own business — it already holds the workspace list — so no path
 * crosses the wire in either direction; the browser names a conversation and
 * the host answers with counts.
 * @module @omdsh-plugins/omdsh-status/src/routes
 */

import type { IncomingMessage, ServerResponse } from 'node:http'
import type { GitStatus } from './shared.ts'
import { STATUS_PATH } from './shared.ts'
import { StatusError, writeError, writeJson } from './wire.ts'

/** What the handler needs per request. */
export interface RouteDeps {
  /**
   * The git state of one conversation's working directory.
   * @param sessionId - the conversation on screen.
   * @param signal - abandons the read with the request.
   * @returns the counts, or null when the directory is not in a repository.
   */
  status: (sessionId: string, signal?: AbortSignal) => Promise<GitStatus | null>
}

/**
 * Serve one request under this plugin's prefix.
 * @param req - the node request; the caller has already passed the trust fence.
 * @param res - the response to write.
 * @param deps - see {@link RouteDeps}.
 */
export async function handleRequest(
  req: IncomingMessage,
  res: ServerResponse,
  deps: RouteDeps,
): Promise<void> {
  try {
    const url = new URL(req.url ?? '/', 'http://status.invalid')
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      throw new StatusError('bad-request', `method ${req.method ?? '(none)'} is not served here`, 405)
    }
    if (url.pathname !== STATUS_PATH) {
      throw new StatusError('bad-request', `no route at ${url.pathname}`, 404)
    }
    // The conversation is REQUIRED: the badge only ever polls while one is on
    // screen, and a directory read with nothing to name would be a guessing
    // game.
    const session = url.searchParams.get('session')
    if (session === null || session === '') {
      throw new StatusError('no-session', 'the conversation to report on is required', 400)
    }
    const git = await deps.status(session)
    writeJson(res, { value: { git } })
  } catch (error: unknown) {
    writeError(res, error)
  }
}
