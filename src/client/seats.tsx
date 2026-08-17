/**
 * The two entries that can draw the readout, and the rule that keeps exactly
 * one of them drawing it.
 *
 * There is only ONE place the readout is ever seen: the conversation header's
 * utility row, left of the Session log export button. But the harness clears
 * that whole header while a conversation is still blank — and a blank
 * conversation in a project is exactly when the branch is worth knowing: the
 * reader is about to say what to do, and nothing on screen says which branch it
 * will be done on. So a second entry stands on the row's own pixels from the
 * frame's floating layer: same corner, same padding, same height, so the
 * readout does not move when the header comes and goes.
 *
 * Which one shows is not derived from "is the conversation blank". That is the
 * harness's own rule for hiding its chrome, and a copy of it here would drift
 * into two readouts or none. The header entry ANNOUNCES itself while it is on
 * screen ([header-seat](./header-seat.ts)) and the stand-in stands down
 * whenever an announcement stands for its conversation — which stays true
 * however the harness changes its mind about when a header is drawn.
 *
 * The claim is a LAYOUT effect: it has to land before the browser paints, or
 * the frame in which the header returns would show both at once.
 * @module @omdsh-plugins/omdsh-status/src/client/seats
 */

import { useLayoutEffect } from 'react'
import type { HeaderStatusProps, OverlayStatusProps } from './contract.ts'
import { HEADER_ROW_HEIGHT, STRIP_ATTRIBUTE, useHeaderAnchor } from './header-anchor.ts'
import { StatusReadout } from './StatusReadout.tsx'
import css from './StatusReadout.module.css'

/**
 * The readout in the session header's utilities row, just left of the Session
 * log export button.
 * @param props - composed slot props (contract.ts).
 * @returns the readout, or nothing while no conversation names a project.
 */
export function HeaderStatus({ sessionId, useStatus, useProject, claimHeaderSeat, t }: HeaderStatusProps) {
  const project = useProject(current => current)
  const state = useStatus(current => current)

  useLayoutEffect(() => {
    // Only a seat that DRAWS something is a seat worth holding: with no project
    // this entry renders nothing, and the stand-in would render nothing either,
    // so claiming here would just be a claim nobody reads.
    if (project.title === undefined) return undefined
    return claimHeaderSeat(sessionId)
  }, [project.title, sessionId, claimHeaderSeat])

  return <StatusReadout project={project} state={state} t={t} />
}

/**
 * The same readout holding the utility row's place, for the conversations whose
 * header is not drawing one.
 *
 * A floating strip, not a second row: it takes the corner the utility row
 * occupies, inset by the header's own measured padding and at the same height,
 * so the readout lands on the pixels it will keep once the header returns.
 * Where exactly that is depends on what else already holds the corner — see
 * [header-anchor](./header-anchor.ts).
 * @param props - composed slot props (contract.ts).
 * @returns the readout over the row's place, or nothing whenever the header has it.
 */
export function OverlayStatus({ useSessions, useStatus, useProject, useHeaderSeats, t }: OverlayStatusProps) {
  const sessionId = useSessions(state => state.current)
  const seated = useHeaderSeats(seats => sessionId !== undefined && seats.includes(sessionId))
  const project = useProject(current => current)
  const state = useStatus(current => current)
  // The seat report is also the re-measure signal: the centre column keeps its
  // exact geometry when Code mode takes it, so no resize says the corner
  // changed — but this does, at exactly that moment.
  const placement = useHeaderAnchor(`${String(sessionId)}:${String(seated)}`)

  // No conversation is the workspace picker, where there is nothing to report
  // on; no placement is a column this readout has no row to stand in for.
  if (sessionId === undefined || seated || placement === undefined) return null
  // The strip is furniture the corner's other occupants measure, so it must not
  // exist while it would draw nothing: an entry rendering null contributes no
  // child at all, which is the honest answer to "is anything holding this".
  if (project.title === undefined) return null

  return (
    // The attribute is how the corner measurement excludes this strip from the
    // furniture it places itself against — without it the readout would shuffle
    // left by its own width on every re-measure.
    <div
      className={css.strip}
      style={{ top: placement.top, right: placement.right, height: HEADER_ROW_HEIGHT }}
      {...{ [STRIP_ATTRIBUTE]: '' }}
    >
      <StatusReadout project={project} state={state} t={t} />
    </div>
  )
}
