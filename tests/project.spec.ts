/**
 * The project derivation: which title and path the readout names for the
 * conversation on screen.
 */

import { describe, expect, it } from 'vitest'
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import { NO_PROJECT, basenameOf, projectOf } from '../src/client/project.ts'

/** A workspace list carrying one workspace, cast through the real face. */
function workspaces(items: readonly object[]): WorkspaceSnapshot {
  return { items } as unknown as WorkspaceSnapshot
}

/** A session list with one current conversation, cast through the real face. */
function sessions(current: string | undefined, byId: Record<string, { cwd?: string }>): SessionListState {
  return { current, byId } as unknown as SessionListState
}

describe('basenameOf', () => {
  it('takes the last segment on both platforms', () => {
    expect(basenameOf('/Users/me/projects/alpha')).toBe('alpha')
    expect(basenameOf('C:\\work\\alpha')).toBe('alpha')
  })

  it('ignores trailing separators', () => {
    expect(basenameOf('/Users/me/projects/alpha/')).toBe('alpha')
  })

  it('answers empty for a separator-only path', () => {
    expect(basenameOf('/')).toBe('')
  })
})

describe('projectOf', () => {
  it('names the workspace the current conversation lives in', () => {
    const state = projectOf(
      sessions('s1', {}),
      workspaces([{ workspaceId: 'w1', path: '/Users/me/projects/alpha', title: 'Alpha', sessionIds: ['s1'] }]),
    )
    expect(state).toEqual({ title: 'Alpha', path: '/Users/me/projects/alpha' })
  })

  it('falls back to the path basename when the workspace title is empty', () => {
    const state = projectOf(
      sessions('s1', {}),
      workspaces([{ workspaceId: 'w1', path: '/Users/me/projects/alpha', title: '', sessionIds: ['s1'] }]),
    )
    expect(state.title).toBe('alpha')
  })

  it('names no project while no conversation is current', () => {
    const state = projectOf(
      sessions(undefined, {}),
      workspaces([{ workspaceId: 'w1', path: '/a', title: 'A', sessionIds: ['s1'] }]),
    )
    expect(state).toEqual(NO_PROJECT)
  })

  it('falls back to the conversation cwd when no workspace accounts for it', () => {
    const state = projectOf(
      sessions('s1', { s1: { cwd: '/solo/project' } }),
      workspaces([{ workspaceId: 'w1', path: '/other', title: 'Other', sessionIds: ['s2'] }]),
    )
    expect(state).toEqual({ title: 'project', path: '/solo/project' })
  })

  it('names no project for a conversation with no cwd and no workspace', () => {
    const state = projectOf(sessions('s1', { s1: {} }), workspaces([]))
    expect(state).toEqual(NO_PROJECT)
  })

  it('names no project for a chat, workspace and all', () => {
    // A chat HAS a workspace — the managed one under the harness's own home —
    // and that is exactly what must not be drawn as a project.
    const state = projectOf(
      sessions('s1', { s1: { cwd: '/Users/me/.dsh/chat' } }),
      workspaces([{ workspaceId: 'w1', path: '/Users/me/.dsh/chat', title: 'Chat', sessionIds: ['s1'] }]),
      id => id === 's1',
    )
    expect(state).toEqual(NO_PROJECT)
  })

  it('names the project of a conversation the mode system does not call a chat', () => {
    const state = projectOf(
      sessions('s1', {}),
      workspaces([{ workspaceId: 'w1', path: '/Users/me/projects/alpha', title: 'Alpha', sessionIds: ['s1'] }]),
      () => false,
    )
    expect(state).toEqual({ title: 'Alpha', path: '/Users/me/projects/alpha' })
  })
})
