/**
 * The two places the readout can be drawn, and the rule that keeps exactly one
 * of them drawing it.
 *
 * The header is home. But the harness clears the whole session header while a
 * conversation is still blank — and a blank conversation in a project is
 * exactly when the branch is worth knowing: the reader is about to say what to
 * do, and nothing on screen says which branch it will be done on. So the
 * understudy takes the band under the composer card, which ui-conversation
 * declares as the seat for an ambient readout about the conversation.
 *
 * Which one shows is not derived from "is the conversation blank". That is the
 * harness's own rule for hiding its chrome, and a copy of it here would drift
 * into two readouts or none. The header entry ANNOUNCES itself while it is on
 * screen ([header-seat](./header-seat.ts)) and the understudy stands down
 * whenever an announcement stands for its conversation — which stays true
 * however the harness changes its mind about when a header is drawn.
 *
 * The claim is a LAYOUT effect: it has to land before the browser paints, or
 * the frame in which the header returns would show both at once.
 * @module @omdsh-plugins/omdsh-status/src/client/seats
 */

import { useLayoutEffect } from 'react'
import type { DockStatusProps, HeaderStatusProps } from './contract.ts'
import { StatusReadout } from './StatusReadout.tsx'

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
    // this entry renders nothing, and the understudy would render nothing
    // either, so claiming here would just be a claim nobody reads.
    if (project.title === undefined) return undefined
    return claimHeaderSeat(sessionId)
  }, [project.title, sessionId, claimHeaderSeat])

  return <StatusReadout project={project} state={state} t={t} seat="header" />
}

/**
 * The understudy in the band under the composer card, for the conversations
 * whose header is not drawing the readout.
 * @param props - composed slot props (contract.ts).
 * @returns the readout, or nothing while the header has it.
 */
export function DockStatus({ sessionId, useStatus, useProject, useHeaderSeats, t }: DockStatusProps) {
  const seated = useHeaderSeats(seats => seats.includes(sessionId))
  const project = useProject(current => current)
  const state = useStatus(current => current)
  if (seated) return null
  return <StatusReadout project={project} state={state} t={t} seat="dock" />
}
