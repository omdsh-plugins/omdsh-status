/**
 * The poll: when it runs, what it publishes, and what it throws away.
 *
 * The store is a Map-backed stand-in for the harness's `createSnapshotStore`.
 * That is not a shortcut — the feed takes the store as a dependency precisely
 * so its rules can be tested without the harness's browser bundle, which a
 * test runner cannot import.
 */

import { describe, expect, it, vi } from 'vitest'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-runtime/client'
import { INITIAL_STATUS_STATE, StatusFeed } from '../src/client/feed.ts'
import type { StatusState } from '../src/client/feed.ts'
import type { GitStatus } from '../src/shared.ts'

/** A snapshot store with the two members the feed uses. */
function store(): SnapshotStore<StatusState> {
  let snapshot: StatusState = INITIAL_STATUS_STATE
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => snapshot,
    set: (next: StatusState) => {
      snapshot = next
      for (const listener of listeners) listener()
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  } as unknown as SnapshotStore<StatusState>
}

/** A status whose branch identifies which answer it is. */
function status(branch: string | null): GitStatus {
  return { branch, ahead: 0, behind: 0, staged: 0, modified: 0, untracked: 0, conflicts: 0 }
}

describe('StatusFeed', () => {
  it('publishes the answer and leaves the pending state behind', async () => {
    const published = store()
    const feed = new StatusFeed({
      store: published,
      currentSession: () => 'a',
      onSessionChange: () => () => {},
      load: async () => status('main'),
    })
    expect(published.getSnapshot().pending).toBe(true)
    await feed.poll()
    expect(published.getSnapshot()).toEqual({ sessionId: 'a', git: status('main'), error: undefined, pending: false })
  })

  it('publishes null git for a directory outside any repository', async () => {
    const published = store()
    const feed = new StatusFeed({
      store: published,
      currentSession: () => 'a',
      onSessionChange: () => () => {},
      load: async () => null,
    })
    await feed.poll()
    expect(published.getSnapshot().git).toBeNull()
    expect(published.getSnapshot().pending).toBe(false)
  })

  it('resets while no conversation is current, and never asks the host', async () => {
    const published = store()
    const load = vi.fn(async () => status('main'))
    const feed = new StatusFeed({
      store: published,
      currentSession: () => 'a',
      onSessionChange: () => () => {},
      load,
    })
    await feed.poll()
    expect(published.getSnapshot().git).not.toBeUndefined()
    const quiet = new StatusFeed({
      store: published,
      currentSession: () => undefined,
      onSessionChange: () => () => {},
      load,
    })
    await quiet.poll()
    expect(published.getSnapshot()).toEqual(INITIAL_STATUS_STATE)
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('keeps the last good figures when a poll fails, and says why', async () => {
    // A blip should dim the readout's certainty, not blank out figures that
    // are still roughly true.
    const published = store()
    let fail = false
    const feed = new StatusFeed({
      store: published,
      currentSession: () => 'a',
      onSessionChange: () => () => {},
      load: async () => {
        if (fail) throw new Error('offline')
        return status('main')
      },
    })
    await feed.poll()
    fail = true
    await feed.poll()
    expect(published.getSnapshot().git).toEqual(status('main'))
    expect(published.getSnapshot().error).toBe('offline')
  })

  it('clears the error once a poll succeeds again', async () => {
    const published = store()
    let fail = true
    const feed = new StatusFeed({
      store: published,
      currentSession: () => 'a',
      onSessionChange: () => () => {},
      load: async () => {
        if (fail) throw new Error('offline')
        return status('main')
      },
    })
    await feed.poll()
    fail = false
    await feed.poll()
    expect(published.getSnapshot().error).toBeUndefined()
  })

  it('discards an answer for a conversation the page has since left', async () => {
    // Publishing it would put the previous project's counts under the new
    // project's name for a tick.
    const published = store()
    let current = 'a'
    let release: (value: GitStatus) => void = () => {}
    const feed = new StatusFeed({
      store: published,
      currentSession: () => current,
      onSessionChange: () => () => {},
      load: (id) => (id === 'a'
        ? new Promise<GitStatus>((resolve) => { release = resolve })
        : Promise.resolve(status('feat'))),
    })
    const slow = feed.poll()
    current = 'b'
    await feed.poll()
    release(status('main'))
    await slow
    expect(published.getSnapshot().git).toEqual(status('feat'))
  })

  it('blanks the counts the moment the conversation changes, before the new answer lands', async () => {
    const published = store()
    let current = 'a'
    const feed = new StatusFeed({
      store: published,
      currentSession: () => current,
      onSessionChange: () => () => {},
      load: (id) => (id === 'a' ? Promise.resolve(status('main')) : new Promise<GitStatus>(() => {})),
    })
    await feed.poll()
    expect(published.getSnapshot().git).toEqual(status('main'))
    // The previous conversation's counts must not sit under the next
    // project's name even while its own answer is in flight. The blank is
    // published synchronously by the poll; the poll itself is left pending
    // (its load never lands), which is exactly the state being asserted.
    current = 'b'
    const second = feed.poll()
    expect(published.getSnapshot().git).toBeUndefined()
    expect(published.getSnapshot().pending).toBe(true)
    void second.catch(() => {})
  })

  it('polls at once when the conversation changes', async () => {
    const load = vi.fn(async () => status('main'))
    let notify = (): void => {}
    const feed = new StatusFeed({
      store: store(),
      currentSession: () => 'a',
      onSessionChange: (listener) => { notify = listener; return () => {} },
      load,
      hidden: () => false,
    })
    const stop = feed.start()
    await Promise.resolve()
    const before = load.mock.calls.length
    notify()
    await Promise.resolve()
    expect(load.mock.calls.length).toBe(before + 1)
    stop()
  })

  it('polls nothing while the tab is in the background', async () => {
    const load = vi.fn(async () => status('main'))
    const feed = new StatusFeed({
      store: store(),
      currentSession: () => 'a',
      onSessionChange: () => () => {},
      load,
      hidden: () => true,
    })
    const stop = feed.start()
    await Promise.resolve()
    expect(load).not.toHaveBeenCalled()
    stop()
  })

  it('stops polling and abandons the in-flight request when disposed', async () => {
    const load = vi.fn(async () => status('main'))
    const feed = new StatusFeed({
      store: store(),
      currentSession: () => 'a',
      onSessionChange: () => () => {},
      load,
      hidden: () => false,
    })
    feed.start()()
    const after = load.mock.calls.length
    await new Promise(resolve => setTimeout(resolve, 5))
    expect(load.mock.calls.length).toBe(after)
  })
})
