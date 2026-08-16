/**
 * What the host route answers with. One error class carrying a machine code
 * and an HTTP status, and the writers the route ends in — so the route body
 * reads as its own logic and never as response plumbing.
 * @module @omdsh-plugins/omdsh-status/src/wire
 */

import type { ServerResponse } from 'node:http'
import type { StatusErrorCode } from './shared.ts'

/** A failure the route can answer with verbatim. */
export class StatusError extends Error {
  /**
   * @param code - machine-routable kind.
   * @param message - human text; safe to show in the badge's tooltip.
   * @param status - HTTP status to answer with.
   */
  constructor(
    readonly code: StatusErrorCode,
    message: string,
    readonly status = 400,
  ) {
    super(message)
    this.name = 'StatusError'
  }
}

/**
 * Answer with one JSON value.
 * @param res - the response being written.
 * @param value - JSON-serializable payload.
 * @param status - HTTP status (default 200).
 */
export function writeJson(res: ServerResponse, value: unknown, status = 200): void {
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': String(Buffer.byteLength(body)),
    // Every answer is derived from live repository state; a cached one would
    // show changes that have since been made.
    'cache-control': 'no-store',
  })
  res.end(body)
}

/**
 * Answer with a failure. A {@link StatusError} keeps its code and status;
 * anything else is an internal fault and says so without leaking its text.
 * @param res - the response being written.
 * @param error - the thrown value.
 */
export function writeError(res: ServerResponse, error: unknown): void {
  if (error instanceof StatusError) {
    writeJson(res, { error: { code: error.code, message: error.message } }, error.status)
    return
  }
  writeJson(res, { error: { code: 'internal', message: 'status request failed' } }, 500)
}
