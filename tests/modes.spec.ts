/**
 * The chat gate: which conversations this readout has nothing to say about,
 * and what it answers with no mode system composed at all.
 */

import { describe, expect, it, vi } from 'vitest'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-runtime/client'
import { CHAT_SEGMENT, ChatWatch } from '../src/client/modes.ts'
import type { IModeSegments, ModeSegmentLike } from '../src/client/modes.ts'

/** A stand-in registry: one classification, and a store that can publish. */
function registry(owners: Record<string, string>): IModeSegments & { publish: () => void } {
  const listeners = new Set<() => void>()
  const segments: readonly ModeSegmentLike[] = [{ id: CHAT_SEGMENT }, { id: 'work' }]
  return {
    modeOf: (sessionId: string) => {
      const id = owners[sessionId]
      return id === undefined ? undefined : { id }
    },
    store: {
      getSnapshot: () => segments,
      subscribe: (listener: () => void) => {
        listeners.add(listener)
        return () => listeners.delete(listener)
      },
    } as unknown as ObservableSnapshot<readonly ModeSegmentLike[]>,
    publish: () => { for (const listener of listeners) listener() },
  }
}

describe('ChatWatch', () => {
  it('holds nothing while no mode system is composed', () => {
    const watch = new ChatWatch()
    expect(watch.holds('s1')).toBe(false)
  })

  it('holds a chat conversation and nothing else', () => {
    const watch = new ChatWatch()
    watch.follow(registry({ s1: CHAT_SEGMENT, s2: 'work', s3: 'code' }), () => {})
    expect(watch.holds('s1')).toBe(true)
    expect(watch.holds('s2')).toBe(false)
    expect(watch.holds('s3')).toBe(false)
    // A conversation no segment claims is not a chat either.
    expect(watch.holds('s4')).toBe(false)
  })

  it('reports the classification may have moved, on follow and on publish', () => {
    const changed = vi.fn()
    const modes = registry({ s1: CHAT_SEGMENT })
    const release = new ChatWatch().follow(modes, changed)
    expect(changed).toHaveBeenCalledTimes(1)
    modes.publish()
    expect(changed).toHaveBeenCalledTimes(2)
    release()
    expect(changed).toHaveBeenCalledTimes(3)
  })

  it('hands the answer back when the mode system unloads', () => {
    const watch = new ChatWatch()
    const release = watch.follow(registry({ s1: CHAT_SEGMENT }), () => {})
    expect(watch.holds('s1')).toBe(true)
    release()
    expect(watch.holds('s1')).toBe(false)
  })

  it('stops listening once released', () => {
    const changed = vi.fn()
    const modes = registry({})
    new ChatWatch().follow(modes, changed).call(undefined)
    changed.mockClear()
    modes.publish()
    expect(changed).not.toHaveBeenCalled()
  })

  it('declines the conversation when a contributor classifier throws', () => {
    const watch = new ChatWatch()
    const modes = registry({})
    watch.follow({
      ...modes,
      modeOf: () => { throw new Error('a broken mode') },
    }, () => {})
    expect(watch.holds('s1')).toBe(false)
  })
})
