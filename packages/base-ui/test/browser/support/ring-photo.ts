/**
 * The focus ring of an item as the engine painted it: a photograph of the page with the ring
 * against one without it, read along each side of the item in focus.
 */
import { framesLater } from './frames.ts'
import { useSheets } from './page.ts'
import { distance, type Photo, photograph } from './photo.ts'
import { px } from './w7-css.ts'

export const SIDES = ['top', 'bottom', 'left', 'right'] as const

export type Side = (typeof SIDES)[number]

export interface PaintedRing {
  readonly item: string
  /**
  The thinnest the ring is anywhere along each side, in px.
   */
  readonly painted: Readonly<Record<Side, number>>
  readonly width: number
}

const NO_RING = '[role="option"] { outline-style: none !important }'

/**
How far a pixel's colour moves, its three channels summed, where the ring was painted over it.
 */
const PAINTED = 200

/**
 * The item in focus, which has to be one, with a ring to read: a reading of nothing would find
 * nothing cut.
 */
const itemInFocus = (): { item: HTMLElement; offset: number; width: number } => {
  const item = document.activeElement
  if (!(item instanceof HTMLElement) || item.getAttribute('role') !== 'option') {
    throw new Error('focus is on no item')
  }
  const { outlineOffset, outlineStyle, outlineWidth } = getComputedStyle(item)
  const width = px(outlineWidth)
  if (outlineStyle === 'none' || width < 2) throw new Error('the item in focus has no ring')
  return { item, offset: px(outlineOffset), width }
}

const withoutRing = async (): Promise<Photo> => {
  const restore = useSheets(NO_RING)
  await framesLater(1)
  const photo = await photograph(document.documentElement)
  restore()
  await framesLater(1)
  return photo
}

export const paintedRing = async (): Promise<PaintedRing> => {
  const { item, offset, width } = itemInFocus()
  const ringed = await photograph(document.documentElement)
  const plain = await withoutRing()
  const scale = ringed.width / window.innerWidth
  const isPainted = (x: number, y: number): boolean => {
    const [column, row] = [Math.round(x * scale), Math.round(y * scale)]
    return distance(ringed.colourAt(column, row), plain.colourAt(column, row)) > PAINTED
  }
  const box = item.getBoundingClientRect()
  const [left, top] = [Math.round(box.left), Math.round(box.top)]
  const [right, bottom] = [Math.round(box.right) - 1, Math.round(box.bottom) - 1]
  /**
  The fewest painted pixels on a line across the side, out from the item, at any pixel along it.
   */
  const thinnest = (
    from: number,
    to: number,
    isPaintedAt: (along: number, out: number) => boolean,
  ): number => {
    const across = Array.from({ length: width + offset + 2 }, (_, out) => out)
    const along = Array.from({ length: to - from + 1 }, (_, index) => from + index)
    return Math.min(...along.map((place) => across.filter((out) => isPaintedAt(place, out)).length))
  }
  return {
    item: item.dataset.testid ?? '',
    painted: {
      bottom: thinnest(left, right, (x, out) => isPainted(x, bottom + out)),
      left: thinnest(top, bottom, (y, out) => isPainted(left - out, y)),
      right: thinnest(top, bottom, (y, out) => isPainted(right + out, y)),
      top: thinnest(left, right, (x, out) => isPainted(x, top - out)),
    },
    width,
  }
}

export const cutSides = ({ painted, width }: PaintedRing): Side[] =>
  SIDES.filter((side) => painted[side] < width)

/**
The items whose ring is cut and where, one line each.
 */
export const cutsOf = (rings: readonly PaintedRing[]): string[] =>
  rings.flatMap((ring) => {
    const cut = cutSides(ring).map((side) => `${side} ${String(ring.painted[side])}px`)
    return cut.length === 0 ? [] : [`${ring.item}: ${cut.join(', ')} of ${String(ring.width)}px`]
  })
