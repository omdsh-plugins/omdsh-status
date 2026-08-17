/**
 * The runner, against a REAL git.
 *
 * Every other spec here feeds the parser lines git would have written, which
 * is faster and sharper about edge cases — and blind to the one question a
 * parser spec cannot ask: does the command this plugin runs mean anything to
 * git. It did not. `--no-optional-locks` is an option of `git`, not of `git
 * status`, so the released argv exited 129 in every repository, the runner
 * read the non-zero exit as "no git here", and the readout drew the project
 * name alone everywhere — the failure mode of a directory outside a
 * repository, which is exactly what it looked like.
 *
 * So this spec spawns git in a throwaway repository. It is the only proof that
 * the argv is one git accepts, and it costs a few milliseconds.
 */

import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { gitStatusArgs, runGitStatus } from '../src/git.ts'

/** Where the throwaway repository lives for the length of this file. */
let root = ''

/**
 * Run git in a directory and wait for it.
 * @param cwd - where to run.
 * @param args - the arguments, `git` itself excluded.
 * @returns the exit code, or null when git never started.
 */
async function git(cwd: string, ...args: string[]): Promise<number | null> {
  return await new Promise<number | null>((resolve) => {
    const child = spawn('git', ['-C', cwd, ...args], { stdio: 'ignore' })
    child.on('error', () => { resolve(null) })
    child.on('close', code => { resolve(code) })
  })
}

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'omdsh-status-'))
  // `-b` rather than the deployment's default branch name, so the assertions
  // below can name the branch they expect.
  await git(root, 'init', '-b', 'main')
})

afterAll(async () => {
  if (root !== '') await rm(root, { recursive: true, force: true })
})

describe('gitStatusArgs', () => {
  it('puts git\'s own options before the subcommand', () => {
    const args = gitStatusArgs('/some/where')
    expect(args.indexOf('--no-optional-locks')).toBeLessThan(args.indexOf('status'))
    expect(args.indexOf('-C')).toBeLessThan(args.indexOf('status'))
    expect(args.slice(args.indexOf('status'))).toEqual(['status', '--porcelain=v1', '--branch'])
  })
})

describe('runGitStatus, against git itself', () => {
  it('reads a real repository rather than reporting no git', async () => {
    const status = await runGitStatus(root)
    // The regression in one line: a rejected option exits non-zero, and this
    // answered null in a repository that plainly exists.
    expect(status).not.toBeNull()
    expect(status?.branch).toBe('main')
  })

  it('counts what a real working tree holds', async () => {
    await writeFile(join(root, 'tracked.txt'), 'one\n')
    await git(root, 'add', 'tracked.txt')
    await writeFile(join(root, 'loose.txt'), 'two\n')
    const status = await runGitStatus(root)
    expect(status).toMatchObject({ staged: 1, untracked: 1, modified: 0, conflicts: 0 })
  })

  it('answers no git for a directory outside any repository', async () => {
    const outside = await mkdtemp(join(tmpdir(), 'omdsh-status-bare-'))
    try {
      expect(await runGitStatus(outside)).toBeNull()
    } finally {
      await rm(outside, { recursive: true, force: true })
    }
  })
})
