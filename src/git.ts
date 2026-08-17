/**
 * Reading one directory's git state: `git status` run once, parsed into the
 * handful of counts the badge draws.
 *
 * The parse half is pure and platform-free on purpose — it is the part worth
 * testing, and it tests from a bare clone without a repository on disk. The
 * run half is the only place this package touches `node:child_process`, and
 * everything it can turn into "no git" does: the directory is not in a
 * repository, git is not installed, or the command outlives its timeout. The
 * badge then shows the project name alone, which is the honest state.
 *
 * The command is `git --no-optional-locks -C <cwd> status --porcelain=v1
 * --branch`: v1's one-line-per-entry format is what the tally walks,
 * `--branch` puts the checked-out branch and its divergence on the `##` header
 * line, and `--no-optional-locks` keeps a poller from ever blocking on — or
 * stealing — a lock a real git operation is holding.
 * @module @omdsh-plugins/omdsh-status/src/git
 */

import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import type { GitStatus } from './shared.ts'

/** How long one `git status` may run before the poll gives up on it. */
export const GIT_TIMEOUT_MS = 4_000

/**
 * The running tally while the porcelain output streams in: the branch header
 * line once, then one count per entry line. Counting on the fly keeps memory
 * flat whatever the repository's size — the paths themselves are never kept.
 */
export interface GitTally {
  /** The first line (the `## ` branch header), once it has arrived. */
  header: string | undefined
  staged: number
  modified: number
  untracked: number
  conflicts: number
}

/** A fresh tally. */
export const EMPTY_TALLY: GitTally = {
  header: undefined,
  staged: 0,
  modified: 0,
  untracked: 0,
  conflicts: 0,
}

/** Character codes the tally reads (v1's two status columns). */
const SPACE = 32
const QUESTION = 63
const U = 85
const A = 65
const D = 68

/**
 * Fold one porcelain line into the tally.
 *
 * The first line is the `## ` branch header; every line after is `XY <path>`
 * with the index state in X and the working-tree state in Y. An entry that is
 * both staged and modified (`MM`) counts once in each column — that is two
 * true statements about the same file, and the badge shows both. An unmerged
 * entry counts once as a conflict and nothing else: "unmerged" supersedes
 * whatever the columns say about it.
 * @param tally - the running tally, updated in place.
 * @param line - one line of porcelain v1 output, without its newline.
 */
export function tallyGitLine(tally: GitTally, line: string): void {
  if (line === '') return
  if (tally.header === undefined) {
    tally.header = line
    return
  }
  if (line.length < 2) return
  const x = line.charCodeAt(0)
  const y = line.charCodeAt(1)
  if (x === QUESTION && y === QUESTION) {
    tally.untracked += 1
    return
  }
  const unmerged = x === U || y === U || (x === A && y === A) || (x === D && y === D)
  if (unmerged) {
    tally.conflicts += 1
    return
  }
  if (x !== SPACE && x !== QUESTION) tally.staged += 1
  if (y !== SPACE && y !== QUESTION) tally.modified += 1
}

/**
 * What the `## ` header line says: the branch, and how far it has diverged
 * from its upstream.
 *
 * The line is one of `## <branch>`, `## <branch>...<upstream>`,
 * `## <branch>...<upstream> [ahead N, behind M]` (either half may be
 * absent), `## HEAD (no branch)` on a detached HEAD, or `## No commits yet
 * on <branch>` before the first commit.
 */
export interface BranchHeader {
  branch: string | null
  ahead: number
  behind: number
}

/**
 * Parse the branch header line.
 * @param line - the first porcelain line, or undefined when output was empty.
 * @returns the branch and its divergence; an absent line answers no branch.
 */
export function parseBranchHeader(line: string | undefined): BranchHeader {
  if (line === undefined) return { branch: null, ahead: 0, behind: 0 }
  // The divergence clause is either `[ahead N]`, `[behind M]`, or the pair
  // `[ahead N, behind M]` in one bracket — and "ahead"/"behind" followed by a
  // number cannot appear anywhere else, because branch and upstream names
  // may not contain spaces.
  const ahead = Number(/ahead (\d+)/.exec(line)?.[1] ?? 0)
  const behind = Number(/behind (\d+)/.exec(line)?.[1] ?? 0)
  if (line === '## HEAD (no branch)') return { branch: null, ahead, behind }
  const head = line.startsWith('## ') ? line.slice(3) : line
  const upstreamAt = head.indexOf('...')
  let branch = upstreamAt >= 0 ? head.slice(0, upstreamAt) : (head.split(' [')[0] ?? head)
  if (branch.startsWith('No commits yet on ')) branch = branch.slice('No commits yet on '.length)
  return { branch: branch === '' ? null : branch, ahead, behind }
}

/**
 * Assemble the final status from a finished tally.
 * @param tally - the walked output.
 * @returns the status, or null when the output carried no branch line at all.
 */
export function gitStatusOf(tally: GitTally): GitStatus | null {
  if (tally.header === undefined) return null
  return {
    ...parseBranchHeader(tally.header),
    staged: tally.staged,
    modified: tally.modified,
    untracked: tally.untracked,
    conflicts: tally.conflicts,
  }
}

/**
 * Parse one complete `git status --porcelain=v1 --branch` output.
 * @param output - the whole stdout of the command.
 * @returns the status, or null when the output carried no branch line.
 */
export function parsePorcelainBranch(output: string): GitStatus | null {
  const tally = { ...EMPTY_TALLY }
  for (const line of output.split('\n')) tallyGitLine(tally, line)
  return gitStatusOf(tally)
}

/**
 * The argv one status read runs, for one directory.
 *
 * The ORDER is the whole content of this function: `--no-optional-locks` and
 * `-C` are options of `git` itself, not of `git status`, so they belong BEFORE
 * the subcommand. Behind it, `git status --no-optional-locks` exits 129 with
 * "unknown option" in every repository — and {@link runGitStatus} reads a
 * non-zero exit as "no git here", so the wrong order does not fail loudly. It
 * makes every project on the machine look like a directory outside a
 * repository, which is the one shape of failure this readout is designed to
 * render silently.
 * @param cwd - the directory to report on.
 * @returns the arguments, subcommand-level options last.
 */
export function gitStatusArgs(cwd: string): string[] {
  return ['--no-optional-locks', '-C', cwd, 'status', '--porcelain=v1', '--branch']
}

/** What {@link runGitStatus} lets a spec substitute: the spawner and the timeout. */
export interface GitRunnerOptions {
  /** How long the command may run before it is killed; defaults to {@link GIT_TIMEOUT_MS}. */
  timeoutMs?: number
  /** The spawn function, injected so specs can drive a fake process. */
  spawn?: typeof spawn
}

/** The events a fake spawned process must answer to (structural subset of ChildProcess). */
export interface GitChildProcess {
  stdout: { on(event: 'data', listener: (chunk: Buffer) => void): unknown }
  stderr: { on(event: 'data', listener: (chunk: Buffer) => void): unknown }
  on(event: 'error', listener: (error: Error) => void): unknown
  on(event: 'close', listener: (code: number | null) => void): unknown
  kill(): unknown
}

/**
 * Run one status read in one directory (see {@link gitStatusArgs}).
 * @param cwd - the directory to report on.
 * @param options - see {@link GitRunnerOptions}.
 * @returns the parsed status, or null for every state that is "no git here":
 * not a repository, no git installed, or a timeout.
 */
export async function runGitStatus(cwd: string, options: GitRunnerOptions = {}): Promise<GitStatus | null> {
  const timeoutMs = options.timeoutMs ?? GIT_TIMEOUT_MS
  const spawnFn = options.spawn ?? spawn
  const args = gitStatusArgs(cwd)
  return await new Promise<GitStatus | null>((resolve) => {
    let child: ChildProcess | GitChildProcess
    try {
      child = spawnFn('git', args, { stdio: ['ignore', 'pipe', 'pipe'] }) as GitChildProcess
    } catch {
      resolve(null)
      return
    }
    const tally = { ...EMPTY_TALLY }
    let pending = ''
    let settled = false
    const finish = (value: GitStatus | null): void => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(value)
    }
    child.stdout.on('data', (chunk: Buffer) => {
      pending += chunk.toString('utf8')
      const lines = pending.split('\n')
      pending = lines.pop() ?? ''
      for (const line of lines) tallyGitLine(tally, line)
    })
    // stderr is deliberately unread: it carries the human reasons ("not a git
    // repository", "dubious ownership") the badge has no room for, and the
    // exit code already says them all.
    child.stderr.on('data', () => {})
    child.on('error', () => { finish(null) })
    child.on('close', (code: number | null) => {
      if (pending !== '') tallyGitLine(tally, pending)
      finish(code === 0 ? gitStatusOf(tally) : null)
    })
    const timer = setTimeout(() => { child.kill() }, timeoutMs)
  })
}
