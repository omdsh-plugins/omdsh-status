/**
 * Where the readout stands when the header's utility row is not on screen.
 *
 * The corner is shared with other plugins' stand-ins, and the rule that packs
 * them without a registry is the thing worth pinning: this readout is the row's
 * leftmost entry, so it measures the occupant that has already tucked itself
 * furthest IN and goes inboard of it, while the neighbour that measures this
 * same corner reads the occupant holding the outer end. Read the same end from
 * both and the two surfaces place themselves against each other — a bug no
 * screenshot taken a frame later would show.
 */
import { describe, expect, it } from 'vitest'
import type { Box } from '../src/client/header-anchor.ts'
import { FURNITURE_GAP, innerFurnitureLeft, placeStrip } from '../src/client/header-anchor.ts'

/**
 * The centre column of a wide frame with the harness sidebar open and a
 * details panel beyond the column's right edge. Its midpoint is 860, which is
 * where the centred mode switch straddles in a real frame.
 */
const column: Box = { left: 300, right: 1420, top: 60, width: 1120, height: 800 }

const padding = { top: 12, right: 28 }
const VIEWPORT = 1600

/**
 * A row-height box in the header band, given its right edge and width.
 * @param right - its right edge in viewport px.
 * @param width - its width in px.
 * @returns the box.
 */
function furniture(right: number, width: number): Box {
  return { left: right - width, right, top: column.top + 12, width, height: 32 }
}

describe('innerFurnitureLeft', () => {
  it('has nothing to report on an empty corner', () => {
    expect(innerFurnitureLeft(column, [])).toBeUndefined()
  })

  it('reports the only occupant of the corner', () => {
    const sidePanelSwitches = furniture(1392, 150)

    expect(innerFurnitureLeft(column, [sidePanelSwitches])).toBe(1242)
  })

  it('reports the occupant that has tucked itself furthest in', () => {
    // The real composition on a blank conversation: omdsh-sidepanel holds the
    // corner, omdsh-sidechat's icon has already tucked in beside it, and this
    // readout is the row's leftmost entry — so it belongs inboard of BOTH.
    const sidePanelSwitches = furniture(1392, 150)
    const sideChatIcon = furniture(1234, 32)

    expect(innerFurnitureLeft(column, [sidePanelSwitches, sideChatIcon])).toBe(1202)
  })

  it('ignores a panel parked in the corner', () => {
    // Tall, so not a control in a header row — a summoned box someone dragged
    // there is the obvious case, and it must not shove the readout.
    const panel = { left: 1080, right: 1392, top: column.top + 12, width: 312, height: 420 }

    expect(innerFurnitureLeft(column, [panel])).toBeUndefined()
  })

  it('ignores the centred mode switch, whose box begins left of the midpoint', () => {
    const modeSwitch = { left: 735, right: 985, top: column.top + 8, width: 250, height: 34 }

    expect(innerFurnitureLeft(column, [modeSwitch])).toBeUndefined()
  })

  it("ignores omdsh-usage's badge holding the column's leading corner", () => {
    // On a blank conversation that badge takes the LEFT corner, which is the
    // other side of the same row. Reading it would drag this readout to the
    // middle of the column.
    const usageBadge = { left: 320, right: 460, top: column.top + 12, width: 140, height: 32 }

    expect(innerFurnitureLeft(column, [usageBadge])).toBeUndefined()
  })

  it('ignores furniture belonging to the panels either side of the column', () => {
    const detailsPanelControl = furniture(1580, 90)

    expect(innerFurnitureLeft(column, [detailsPanelControl])).toBeUndefined()
  })

  it('ignores anything below the header band', () => {
    const composerControl = { left: 1280, right: 1392, top: column.top + 700, width: 112, height: 32 }

    expect(innerFurnitureLeft(column, [composerControl])).toBeUndefined()
  })

  it('ignores a surface that is registered but rendering nothing', () => {
    const collapsed = { left: 1392, right: 1392, top: column.top + 12, width: 0, height: 0 }

    expect(innerFurnitureLeft(column, [collapsed])).toBeUndefined()
  })
})

describe('placeStrip', () => {
  it("takes the header's own corner when nothing else holds it", () => {
    expect(placeStrip(column, [], padding, VIEWPORT)).toEqual({
      top: column.top + padding.top,
      right: VIEWPORT - column.right + padding.right,
    })
  })

  it('tucks inboard of the whole run of corner furniture', () => {
    const sidePanelSwitches = furniture(1392, 150)
    const sideChatIcon = furniture(1234, 32)
    const placed = placeStrip(column, [sidePanelSwitches, sideChatIcon], padding, VIEWPORT)

    expect(placed?.right).toBe(VIEWPORT - 1202 + FURNITURE_GAP)
  })

  it('never sits tighter to the edge than the header would', () => {
    // Furniture hugging the column's edge harder than the header's own padding
    // — a surface with no inset of its own, or one caught mid-transition. The
    // padding is the floor, not a suggestion: the readout holds the row's place.
    const hugging: Box = { left: 1405, right: 1413, top: column.top + 12, width: 8, height: 32 }
    const placed = placeStrip(column, [hugging], padding, VIEWPORT)

    expect(placed?.right).toBe(VIEWPORT - column.right + padding.right)
  })

  it('declines to place anything against a column mid-teardown', () => {
    const collapsing: Box = { ...column, width: 0, right: column.left }

    expect(placeStrip(collapsing, [], padding, VIEWPORT)).toBeUndefined()
  })
})
