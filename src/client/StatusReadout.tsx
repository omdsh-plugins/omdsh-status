/**
 * The readout itself: the project's name, and beside it the branch with the
 * counts of what has changed.
 *
 * The visual only — which seat it is drawn in, and whether that seat should be
 * drawing it at all, is [seats](./seats.tsx)'s business. One component for both
 * because they are the same readout in two places, and a second copy would be
 * two things to keep looking alike.
 *
 * It is a READOUT, not a control — nothing here is pressable, nothing opens a
 * panel. So it is styled as quiet text at the header row's own weight rather
 * than as another button in a row that already has one, and everything it
 * cannot say in a few characters it says in the tooltip: the full directory,
 * each count in words, and a refresh failure when one happened.
 *
 * The colour rule is deliberately small: only conflicts are tinted, and in
 * the palette's alarm colour. A badge whose every glyph meant something
 * different would need a legend the header has no room for.
 *
 * What it does NOT show is equally deliberate. While no conversation is
 * current the readout renders nothing — there is no project to name, and a
 * chat is the same answer for a different reason (see
 * [modes](./modes.ts)). While the first git answer is in flight the git half
 * is simply absent rather than three dashes flickering in. And a directory
 * outside any repository shows the project name alone: "no git" is the
 * tooltip's business, not the row's — except above the composer, where the
 * project name is already on screen and a readout with nothing to add draws
 * nothing at all.
 * @module @omdsh-plugins/omdsh-status/src/client/StatusReadout
 */

import clsx from 'clsx'
import { IconBranchOutline16, IconFolderOpenOutline16, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots'
import type { GitStatus } from '../shared.ts'
import { changeCount, isClean } from '../shared.ts'
import type { StatusState } from './feed.ts'
import type { ProjectState } from './project.ts'
import css from './StatusReadout.module.css'

/** Copy for this plugin's namespace. */
type T = TranslateNS<'omdsh-status'>

/**
 * What the readout draws, whichever seat is drawing it.
 *
 * The seat changes what is worth saying. In the header the readout is the only
 * thing naming the project, so it names it. Above the composer it stands on
 * the hero screen, one line under that screen's own workspace chip — so it says
 * the half the chip does not: the branch and the counts. Repeating the project
 * name a line below itself is noise, and a git-less directory has nothing to
 * add there at all.
 */
export interface StatusReadoutProps {
  /** The derived project. */
  project: ProjectState
  /** The newest poll's result. */
  state: StatusState
  /** Copy. */
  t: T
  /** Where it is being drawn. */
  seat?: 'header' | 'dock'
}

/** One change-count cell in the compact row: a glyph, a number, a tone. */
interface CountCell {
  prefix: string
  value: number
  tone: 'quiet' | 'alarm'
}

/**
 * The non-zero counts, in reading order: divergence first (the branch is
 * where it stands relative to upstream), then what the index holds, then
 * what the working tree holds, then what git does not know about, then what
 * is unmerged.
 * @param git - the status being drawn.
 * @returns only the cells with something to say.
 */
function countCells(git: GitStatus): CountCell[] {
  const cells: CountCell[] = []
  if (git.ahead > 0) cells.push({ prefix: '↑', value: git.ahead, tone: 'quiet' })
  if (git.behind > 0) cells.push({ prefix: '↓', value: git.behind, tone: 'quiet' })
  if (git.staged > 0) cells.push({ prefix: '+', value: git.staged, tone: 'quiet' })
  if (git.modified > 0) cells.push({ prefix: '~', value: git.modified, tone: 'quiet' })
  if (git.untracked > 0) cells.push({ prefix: '?', value: git.untracked, tone: 'quiet' })
  if (git.conflicts > 0) cells.push({ prefix: '!', value: git.conflicts, tone: 'alarm' })
  return cells
}

/**
 * What the tooltip says: the project and its directory, the branch and every
 * count in words, and why the figures are stale when a poll failed.
 * @param project - the derived project.
 * @param state - the newest poll's result.
 * @param t - copy.
 * @returns the bubble text, one flowing line.
 */
function hintOf(project: ProjectState, state: StatusState, t: T): string {
  const parts: string[] = []
  const titled = project.title ?? ''
  parts.push(project.path !== undefined && project.path !== '' ? `${titled} — ${project.path}` : titled)
  const { git, pending, error } = state
  if (pending && git === undefined) {
    parts.push(t('loading'))
  } else if (git === null) {
    parts.push(t('nogit'))
  } else if (git !== undefined) {
    const bits = [t('branch', { branch: git.branch ?? t('detached') })]
    if (git.ahead > 0) bits.push(t('ahead', { count: String(git.ahead) }))
    if (git.behind > 0) bits.push(t('behind', { count: String(git.behind) }))
    if (git.staged > 0) bits.push(t('staged', { count: String(git.staged) }))
    if (git.modified > 0) bits.push(t('modified', { count: String(git.modified) }))
    if (git.untracked > 0) bits.push(t('untracked', { count: String(git.untracked) }))
    if (git.conflicts > 0) bits.push(t('conflicts', { count: String(git.conflicts) }))
    if (isClean(git)) bits.push(t('clean'))
    parts.push(bits.join(' · '))
  }
  if (error !== undefined) parts.push(t('failed', { reason: error }))
  return parts.join(' · ')
}

/**
 * Render the readout.
 * @param props - see {@link StatusReadoutProps}.
 * @returns the readout, or nothing while no conversation names a project.
 */
export function StatusReadout({ project, state, t, seat = 'header' }: StatusReadoutProps) {
  if (project.title === undefined) return null

  const git = state.git
  const drawing = git !== undefined && git !== null ? git : undefined
  // Above the composer the project is already named a line up, so this seat
  // exists to add the git half — and adds nothing when there is none.
  const named = seat === 'header'
  if (!named && drawing === undefined) return null
  const stale = state.error !== undefined
  const cells = drawing === undefined ? [] : countCells(drawing)
  const label = drawing === undefined
    ? undefined
    : `${drawing.branch ?? t('detached')} ${cells.map(cell => `${cell.prefix}${cell.value}`).join(' ')}`.trim()

  return (
    <Tooltip label={() => hintOf(project, state, t)} side="bottom" delayMs={400}>
      <div
        className={clsx(css.root, seat === 'dock' && css.dock, stale && css.stale)}
        role="group"
        // Named in the label whichever seat this is: a reader who cannot see
        // the hero's workspace chip above it still needs to know which project
        // these counts are about.
        aria-label={label === undefined ? `${project.title}` : `${project.title}: ${label}`}
      >
        {named && (
          <span className={css.item}>
            <IconFolderOpenOutline16 size={14} className={css.glyph} />
            <span className={css.title}>{project.title}</span>
          </span>
        )}
        {drawing !== undefined && (
          <span className={css.item}>
            <IconBranchOutline16 size={14} className={css.glyph} />
            <span className={css.branch}>{drawing.branch ?? t('detached')}</span>
            {changeCount(drawing) > 0 && (
              <span className={css.counts}>
                {cells.map((cell, index) => (
                  <span
                    // The cells are rebuilt per render from the counts; the
                    // prefix is the stable identity of a cell.
                    key={`${cell.prefix}${index}`}
                    className={clsx(css.count, cell.tone === 'alarm' && css.alarm)}
                  >
                    {cell.prefix}{cell.value}
                  </span>
                ))}
              </span>
            )}
          </span>
        )}
      </div>
    </Tooltip>
  )
}
