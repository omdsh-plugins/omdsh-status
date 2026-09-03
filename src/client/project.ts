/**
 * Which project the badge names: the workspace the current conversation lives
 * in.
 *
 * The workspace IS the project — it is the directory the host registers, the
 * group the sidebar draws, and the row the New Session picker lands on — so
 * the title shown here is the workspace's own, which a person may have
 * renamed; the path is the directory, for the tooltip. A conversation outside
 * any workspace (none is selected, or the list has not landed yet) answers no
 * project, and the badge renders nothing rather than guessing.
 *
 * A CHAT answers no project either, for a different reason: it has a workspace
 * — the managed one under the harness's own home — and that workspace is not a
 * project anybody chose. See [modes](./modes.ts) for who decides that.
 *
 * Pure on purpose: the derivation is the part worth testing, and it tests
 * from a bare clone against hand-rolled snapshots.
 * @module @omdsh-plugins/omdsh-status/src/client/project
 */

import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session'
import type { WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'

/** What the badge draws on the left: the project's name, and its directory. */
export interface ProjectState {
  title: string | undefined
  path: string | undefined
}

/** The state of a page with no conversation, or a conversation in no workspace. */
export const NO_PROJECT: ProjectState = { title: undefined, path: undefined }

/**
 * The last non-empty segment of a path, both separators accepted.
 * @param path - an absolute or relative directory path.
 * @returns its basename, or '' for a separator-only path.
 */
export function basenameOf(path: string): string {
  return path.replace(/[/\\]+$/, '').split(/[/\\]/).pop() ?? ''
}

/**
 * Derive the current project from the live lists.
 * @param sessions - the session list (current selection, per-session cwd).
 * @param workspaces - the workspace list (title, path, member sessions).
 * @param chats - whether one conversation is a chat, as the composed mode
 * system answers; omitted (no mode system) nothing is one.
 * @returns the project, or {@link NO_PROJECT} when nothing names one.
 */
export function projectOf(
  sessions: SessionListState,
  workspaces: WorkspaceSnapshot,
  chats?: (sessionId: string) => boolean,
): ProjectState {
  const current = sessions.current
  if (current === undefined) return NO_PROJECT
  // Before the workspace lookup, not after: a chat HAS a workspace, and the
  // point is that having one does not make it a project.
  if (chats?.(current) === true) return NO_PROJECT
  const workspace = workspaces.items.find(item => item.sessionIds.includes(current))
  if (workspace !== undefined) {
    // The host seeds the title from the path basename at create and trims
    // renames, but an empty title is still drawn from the path — the title is
    // what the person calls the project, the basename what the directory is
    // called.
    return {
      title: workspace.title !== '' ? workspace.title : basenameOf(workspace.path),
      path: workspace.path,
    }
  }
  const cwd = sessions.byId[current as SessionId]?.cwd
  if (cwd === undefined || cwd === '') return NO_PROJECT
  return { title: basenameOf(cwd), path: cwd }
}
