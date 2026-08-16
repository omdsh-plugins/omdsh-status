/**
 * The route, over fake node objects: what it answers, and what it refuses.
 */

import { describe, expect, it } from 'vitest'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { handleRequest } from '../src/routes.ts'
import { STATUS_PATH } from '../src/shared.ts'
import type { GitStatus } from '../src/shared.ts'

/** A status whose branch identifies which answer it is. */
function status(branch: string | null): GitStatus {
  return { branch, ahead: 0, behind: 0, staged: 0, modified: 0, untracked: 0, conflicts: 0 }
}

/** A response object that records what was written to it. */
function recorder() {
  const written = { status: 0, headers: {} as Record<string, string>, body: '' }
  const res = {
    writeHead(statusCode: number, headers: Record<string, string>) {
      written.status = statusCode
      written.headers = headers
      return res
    },
    end(body?: string) { written.body = body ?? '' },
  } as unknown as ServerResponse
  return { res, written }
}

/** A GET for one url. */
function get(url: string, method = 'GET'): IncomingMessage {
  return { url, method } as unknown as IncomingMessage
}

describe('handleRequest', () => {
  it('answers the git status as JSON that is never cached', async () => {
    const { res, written } = recorder()
    await handleRequest(get(`${STATUS_PATH}?session=a`), res, { status: async () => status('main') })
    expect(written.status).toBe(200)
    expect(written.headers['cache-control']).toBe('no-store')
    const body = JSON.parse(written.body) as { value: { git: GitStatus | null } }
    expect(body.value.git?.branch).toBe('main')
  })

  it('answers null for a directory outside any repository', async () => {
    const { res, written } = recorder()
    await handleRequest(get(`${STATUS_PATH}?session=a`), res, { status: async () => null })
    expect(written.status).toBe(200)
    expect((JSON.parse(written.body) as { value: { git: unknown } }).value.git).toBeNull()
  })

  it('refuses a request with no conversation', async () => {
    const { res, written } = recorder()
    await handleRequest(get(STATUS_PATH), res, { status: async () => status('main') })
    expect(written.status).toBe(400)
    expect((JSON.parse(written.body) as { error: { code: string } }).error.code).toBe('no-session')
  })

  it('reads an empty session parameter as no conversation', async () => {
    const { res, written } = recorder()
    await handleRequest(get(`${STATUS_PATH}?session=`), res, { status: async () => status('main') })
    expect(written.status).toBe(400)
  })

  it('refuses an unknown path under its own prefix', async () => {
    const { res, written } = recorder()
    await handleRequest(get('/omdsh-status/anything'), res, { status: async () => status('main') })
    expect(written.status).toBe(404)
    expect((JSON.parse(written.body) as { error: { code: string } }).error.code).toBe('bad-request')
  })

  it('refuses a method it does not serve', async () => {
    const { res, written } = recorder()
    await handleRequest(get(STATUS_PATH, 'POST'), res, { status: async () => status('main') })
    expect(written.status).toBe(405)
  })

  it('answers an internal fault without leaking its text', async () => {
    const { res, written } = recorder()
    const broken = { status: async (): Promise<GitStatus | null> => { throw new Error('a stack trace nobody outside should read') } }
    await handleRequest(get(`${STATUS_PATH}?session=a`), res, broken)
    expect(written.status).toBe(500)
    expect(written.body).not.toMatch(/stack trace/)
  })

  it('hands the conversation id through to the port', async () => {
    const seen: string[] = []
    await handleRequest(get(`${STATUS_PATH}?session=b`), recorder().res, {
      status: async (sessionId) => { seen.push(sessionId); return status('main') },
    })
    expect(seen).toEqual(['b'])
  })
})
