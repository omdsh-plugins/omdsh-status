/**
 * What the two halves of this plugin agree on over the wire, and the pure
 * arithmetic the badge draws from.
 *
 * This module is imported by BOTH halves, so it must stay platform-free: the
 * client bundle inlines it, and anything that imports node built-ins would
 * fail the bundle purity gate.
 * @module @omdsh-plugins/omdsh-status/src/shared
 */

/** The route prefix this plugin's host half serves under. */
export const ROUTE_PREFIX = '/omdsh-status'

/** The one route: `GET /omdsh-status/status?session=<id>`. */
export const STATUS_PATH = '/omdsh-status/status'

/**
 * The git state of one working directory, as the badge draws it.
 *
 * Only counts, never paths or diffs: the host reads the repository and the
 * browser receives exactly what the badge needs to draw. A path list would
 * cross the fence for no display purpose.
 */
export interface GitStatus {
  /** The checked-out branch, or null on a detached HEAD. */
  branch: string | null
  /** Commits the branch is ahead of its upstream. */
  ahead: number
  /** Commits the branch is behind its upstream. */
  behind: number
  /** Entries with changes staged in the index. */
  staged: number
  /** Entries changed in the working tree but not staged (deletions included). */
  modified: number
  /** Untracked entries. */
  untracked: number
  /** Unmerged entries (conflicts). */
  conflicts: number
}

/**
 * Whether the working tree is clean: no staged, unstaged, untracked, or
 * unmerged entries.
 * @param git - the status being asked about.
 * @returns true when the repository has nothing to commit.
 */
export function isClean(git: GitStatus): boolean {
  return git.staged + git.modified + git.untracked + git.conflicts === 0
}

/**
 * The number of working-tree entries with something to say, one way or
 * another.
 * @param git - the status being asked about.
 * @returns staged + unstaged + untracked + unmerged entries.
 */
export function changeCount(git: GitStatus): number {
  return git.staged + git.modified + git.untracked + git.conflicts
}

/** A successful answer: the git state, or null when the directory is not in a repository. */
export interface StatusValue {
  git: GitStatus | null
}

/** A refusal the host can answer with, and the client can route on. */
export type StatusErrorCode = 'bad-request' | 'no-session' | 'internal'

/** The wire shape of a refusal. */
export interface StatusErrorBody {
  error: {
    code: string
    message: string
  }
}
