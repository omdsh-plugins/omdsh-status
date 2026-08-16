/**
 * The one call this plugin's browser half makes to its own host half.
 *
 * Same-origin, conversation-scoped, and it interprets nothing: a refusal comes
 * back as a thrown {@link StatusRequestError} carrying the host's own message,
 * which is the text the badge's tooltip shows.
 * @module @omdsh-plugins/omdsh-status/src/client/api
 */

import type { GitStatus, StatusErrorBody } from '../shared.ts'
import { STATUS_PATH } from '../shared.ts'

/** A refusal from this plugin's host half, with its own code and message. */
export class StatusRequestError extends Error {
  /**
   * @param code - the host's machine-routable kind.
   * @param message - the host's text; safe to show in the badge.
   */
  constructor(readonly code: string, message: string) {
    super(message)
    this.name = 'StatusRequestError'
  }
}

/**
 * Ask the host for the git state of one conversation's working directory.
 * @param sessionId - the conversation on screen.
 * @param signal - abandons a superseded poll.
 * @returns the counts, or null when the directory is not in a repository.
 * @throws {StatusRequestError} on any non-2xx answer.
 */
export async function fetchGitStatus(sessionId: string, signal?: AbortSignal): Promise<GitStatus | null> {
  const url = new URL(STATUS_PATH, window.location.origin)
  url.searchParams.set('session', sessionId)
  const response = await fetch(url, signal === undefined ? {} : { signal })
  const body: unknown = await response.json().catch(() => undefined)
  if (response.ok) return (body as { value: { git: GitStatus | null } }).value.git
  const error = (body as StatusErrorBody | undefined)?.error
  throw new StatusRequestError(error?.code ?? 'unknown', error?.message ?? `request failed (${String(response.status)})`)
}
