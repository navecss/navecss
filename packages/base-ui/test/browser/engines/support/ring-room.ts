/**
 * The places the stylesheet keeps room for the focus ring, in a page: an element per place, and
 * the px it computes to.
 */
import type { RoomRow } from '../../../support/ring-forms.ts'

import { ROOM_ROWS, roomParts } from '../../../support/ring-forms.ts'
import { classed, lengthOf, read, type Scene } from './scene.ts'

const BLOCK = ['top', 'bottom'] as const
const INLINE = ['left', 'right'] as const

const boxSides = (name: string): string[] => [...BLOCK, ...INLINE].map((side) => `${name}-${side}`)

/**
The longhands an engine computes for each property of the table.
 */
const LONGHANDS: Readonly<Record<string, readonly string[]>> = {
  gap: ['row-gap', 'column-gap'],
  'margin-block': BLOCK.map((side) => `margin-${side}`),
  'margin-block-start': ['margin-top'],
  padding: boxSides('padding'),
  'padding-block-end': ['padding-bottom'],
  'padding-inline': INLINE.map((side) => `padding-${side}`),
  'padding-inline-end': ['padding-right'],
  'scroll-padding': boxSides('scroll-padding'),
  'scroll-padding-block-end': ['scroll-padding-bottom'],
  'scroll-padding-inline-end': ['scroll-padding-right'],
}

const isGutter = ({ rule }: RoomRow): boolean => rule.startsWith('&[')

const keyOf = (row: RoomRow): string =>
  `${row.name}${isGutter(row) ? row.rule.slice(2, -1).replace('data-', '-') : ''}`

/**
 * One element per class and state in the table. The first child is a focusable one, which is what
 * a panel gives its margin to.
 */
export const roomScene = (): string =>
  [...new Map(ROOM_ROWS.map((row) => [keyOf(row), row]))]
    .map(
      ([key, row]) =>
        `<div data-room="${key}" ${classed(row.name)} ${isGutter(row) ? row.rule.slice(2, -1) : ''}><button>x</button></div>`,
    )
    .join('')

/**
 * The room each longhand of a row leaves, the scrollbar's own strip taken off.
 */
export const roomsOf = (
  scene: Scene,
  row: RoomRow,
): { readonly at: string; readonly room: number }[] => {
  const holder = scene.find(`[data-room="${keyOf(row)}"]`)
  const element = row.rule.includes(':first-child') ? holder.firstElementChild! : holder
  const strip = isGutter(row) ? lengthOf('var(--nave-size-control-xs)') : 0
  return LONGHANDS[row.property]!.map((property) => ({
    at: `${row.name} ${row.rule} ${property}`.replaceAll(/\s+/g, ' '),
    room: read(element, property) - strip,
  }))
}

/**
The least a row may leave at a root size: its floor in px, or the same in rem.
 */
export const floorOf = (row: RoomRow, root: number): number => {
  const { floor } = roomParts(row.room)
  return Math.max(floor, (floor / 16) * root)
}

/**
The gaps between or around focusable parts: the rows that are not a container's own padding.
 */
export const GAP_ROWS: readonly RoomRow[] = ROOM_ROWS.filter(
  ({ property }) => property === 'gap' || property === 'margin-block',
)
