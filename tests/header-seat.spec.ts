/**
 * The seat register: who is holding the header, counted rather than flagged.
 *
 * The counting is the whole point. React can mount the incoming header entry
 * before it unmounts the outgoing one, and it re-runs an effect it has already
 * cleaned up — a boolean would leave the understudy either doubled or missing
 * for a frame in both cases.
 */

import { describe, expect, it } from 'vitest'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-runtime/client'
import { HeaderSeats } from '../src/client/header-seat.ts'

/**
 * A snapshot store with the two members the register uses. Not a shortcut —
 * the register takes the store as a dependency precisely so its rules can be
 * tested without the harness's browser bundle, which a test runner cannot
 * import.
 * @returns the stand-in store.
 */
function store(): SnapshotStore<readonly string[]> {
  let snapshot: readonly string[] = []
  return {
    getSnapshot: () => snapshot,
    set: (next: readonly string[]) => { snapshot = next },
    subscribe: () => () => {},
  } as unknown as SnapshotStore<readonly string[]>
}

/**
 * A register over a fresh stand-in store.
 * @returns the register.
 */
function seats(): HeaderSeats {
  return new HeaderSeats(store())
}

describe('HeaderSeats', () => {
  it('starts with nobody seated', () => {
    expect(seats().store.getSnapshot()).toEqual([])
  })

  it('reports the conversation whose header entry mounted', () => {
    const register = seats()
    register.claim('a')
    expect(register.store.getSnapshot()).toEqual(['a'])
  })

  it('keeps the seat while a remount overlaps its own teardown', () => {
    // Mount the next before releasing the last: the understudy must not flash
    // in between.
    const register = seats()
    const first = register.claim('a')
    const second = register.claim('a')
    first()
    expect(register.store.getSnapshot()).toEqual(['a'])
    second()
    expect(register.store.getSnapshot()).toEqual([])
  })

  it('ignores a release that already ran', () => {
    const register = seats()
    const release = register.claim('a')
    register.claim('a')
    release()
    release()
    expect(register.store.getSnapshot()).toEqual(['a'])
  })

  it('holds seats per conversation', () => {
    const register = seats()
    register.claim('a')
    const releaseB = register.claim('b')
    expect([...register.store.getSnapshot()].sort()).toEqual(['a', 'b'])
    releaseB()
    expect(register.store.getSnapshot()).toEqual(['a'])
  })

  it('publishes a fresh array, so a held snapshot never changes underfoot', () => {
    const register = seats()
    register.claim('a')
    const held = register.store.getSnapshot()
    register.claim('b')
    expect(held).toEqual(['a'])
  })
})
