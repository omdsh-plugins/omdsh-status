/**
 * The porcelain parser: what `git status --porcelain=v1 --branch` output
 * means, and what the tally does with it.
 *
 * No repository is involved — the spec feeds the exact lines git writes and
 * checks the counts, which is both faster than spawning git in tests and
 * precise about the edge cases (detached HEAD, no commits, unmerged entries).
 */

import { describe, expect, it } from 'vitest'
import { EMPTY_TALLY, parseBranchHeader, parsePorcelainBranch, tallyGitLine } from '../src/git.ts'

describe('parseBranchHeader', () => {
  it('reads a plain branch line', () => {
    expect(parseBranchHeader('## main')).toEqual({ branch: 'main', ahead: 0, behind: 0 })
  })

  it('reads an upstream with no divergence', () => {
    expect(parseBranchHeader('## main...origin/main')).toEqual({ branch: 'main', ahead: 0, behind: 0 })
  })

  it('reads ahead and behind, in either order and alone', () => {
    expect(parseBranchHeader('## main...origin/main [ahead 2, behind 1]')).toEqual({ branch: 'main', ahead: 2, behind: 1 })
    expect(parseBranchHeader('## main...origin/main [ahead 2]')).toEqual({ branch: 'main', ahead: 2, behind: 0 })
    expect(parseBranchHeader('## main...origin/main [behind 3]')).toEqual({ branch: 'main', ahead: 0, behind: 3 })
    expect(parseBranchHeader('## feat/x [ahead 1]')).toEqual({ branch: 'feat/x', ahead: 1, behind: 0 })
  })

  it('answers no branch on a detached HEAD', () => {
    expect(parseBranchHeader('## HEAD (no branch)')).toEqual({ branch: null, ahead: 0, behind: 0 })
  })

  it('reads the branch of a repository without commits', () => {
    expect(parseBranchHeader('## No commits yet on main')).toEqual({ branch: 'main', ahead: 0, behind: 0 })
  })

  it('answers no branch when the output carried no header', () => {
    expect(parseBranchHeader(undefined)).toEqual({ branch: null, ahead: 0, behind: 0 })
  })
})

describe('tallyGitLine', () => {
  it('takes the first line as the branch header', () => {
    const tally = { ...EMPTY_TALLY }
    tallyGitLine(tally, '## main')
    expect(tally.header).toBe('## main')
    expect(tally.staged + tally.modified + tally.untracked + tally.conflicts).toBe(0)
  })

  it('counts one staged, one unstaged, and one both', () => {
    const tally = { ...EMPTY_TALLY }
    tallyGitLine(tally, '## main')
    tallyGitLine(tally, 'M  staged.txt')
    tallyGitLine(tally, ' M unstaged.txt')
    tallyGitLine(tally, 'MM both.txt')
    expect(tally.staged).toBe(2)
    expect(tally.modified).toBe(2)
  })

  it('counts untracked entries', () => {
    const tally = { ...EMPTY_TALLY }
    tallyGitLine(tally, '## main')
    tallyGitLine(tally, '?? new.txt')
    expect(tally.untracked).toBe(1)
    expect(tally.staged + tally.modified).toBe(0)
  })

  it('counts an unmerged entry once as a conflict, whatever its columns', () => {
    const tally = { ...EMPTY_TALLY }
    tallyGitLine(tally, '## main')
    tallyGitLine(tally, 'UU both.txt')
    tallyGitLine(tally, 'AA added.txt')
    tallyGitLine(tally, 'DD deleted.txt')
    expect(tally.conflicts).toBe(3)
    expect(tally.staged + tally.modified).toBe(0)
  })

  it('ignores blank lines and lines too short to be entries', () => {
    const tally = { ...EMPTY_TALLY }
    tallyGitLine(tally, '## main')
    tallyGitLine(tally, '')
    tallyGitLine(tally, '?')
    expect(tally.staged + tally.modified + tally.untracked + tally.conflicts).toBe(0)
  })
})

describe('parsePorcelainBranch', () => {
  it('parses a busy repository end to end', () => {
    const output = [
      '## main...origin/main [ahead 2, behind 1]',
      'M  staged.txt',
      ' M modified.txt',
      'MM both.txt',
      '?? new.txt',
      ' D deleted.txt',
      'UU conflict.txt',
      'R  renamed.txt',
    ].join('\n')
    expect(parsePorcelainBranch(output)).toEqual({
      branch: 'main',
      ahead: 2,
      behind: 1,
      staged: 3,
      modified: 3,
      untracked: 1,
      conflicts: 1,
    })
  })

  it('parses a clean repository', () => {
    expect(parsePorcelainBranch('## main')).toEqual({
      branch: 'main',
      ahead: 0,
      behind: 0,
      staged: 0,
      modified: 0,
      untracked: 0,
      conflicts: 0,
    })
  })

  it('parses a detached HEAD with changes', () => {
    const output = '## HEAD (no branch)\n M x.txt'
    expect(parsePorcelainBranch(output)).toMatchObject({ branch: null, modified: 1 })
  })

  it('answers null for output with no branch line', () => {
    expect(parsePorcelainBranch('')).toBeNull()
    expect(parsePorcelainBranch('\n')).toBeNull()
  })
})
