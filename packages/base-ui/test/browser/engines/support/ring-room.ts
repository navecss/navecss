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
  'block-size': ['height'],
  gap: ['row-gap', 'column-gap'],
  'margin-block': BLOCK.map((side) => `margin-${side}`),
  'margin-block-start': ['margin-top'],
  padding: boxSides('padding'),
  'padding-block-end': ['padding-bottom'],
  'padding-inline': INLINE.map((side) => `padding-${side}`),
  'padding-inline-end': ['padding-right'],
  'scroll-margin-block': BLOCK.map((side) => `scroll-margin-${side}`),
  'scroll-padding': boxSides('scroll-padding'),
  'scroll-padding-block-end': ['scroll-padding-bottom'],
  'scroll-padding-block-start': ['scroll-padding-top'],
  'scroll-padding-inline-end': ['scroll-padding-right'],
}

const isGutter = ({ rule }: RoomRow): boolean => rule.startsWith('&[data-has-')

const keyOf = (row: RoomRow): string =>
  `${row.name}${isGutter(row) ? row.rule.slice(2, -1).replace('data-', '-') : ''}`

/**
 * A Select's popup over its trigger with both of its scroll arrows showing, around the list they lie
 * over, which holds an item.
 */
const selectPopup = (key: string): string =>
  `<div data-room="${key}" role="presentation" data-side="none" ${classed('select-popup')}>${['up', 'down'].map((direction) => `<div data-room="scroll-arrow" ${classed('scroll-arrow')} data-direction="${direction}" data-visible></div>`).join('')}<div role="listbox"><div role="option">x</div></div></div>`

/**
 * One element per class and state in the table. The first child is a focusable one, which is what
 * a panel gives its margin to. The scroll arrows are in the popup they belong to.
 */
export const roomScene = (): string =>
  [...new Map(ROOM_ROWS.map((row) => [keyOf(row), row]))]
    .filter(([, { name }]) => name !== 'scroll-arrow')
    .map(([key, row]) =>
      row.name === 'select-popup'
        ? selectPopup(key)
        : `<div data-room="${key}" ${classed(row.name)} ${isGutter(row) ? row.rule.slice(2, -1) : ''}><button>x</button></div>`,
    )
    .join('')

/**
The element a row's declaration lands on: the class's own, its first child, its list or an item.
 */
const targetOf = (holder: Element, { rule }: RoomRow): Element => {
  if (rule.includes(':first-child')) return holder.firstElementChild!
  const [part] = /\[role="(?:listbox|option)"\]$/.exec(rule) ?? []
  return part === undefined ? holder : holder.querySelector(part)!
}

/**
 * The room each longhand of a row leaves, the strip of the scrollbar or the scroll arrow taken off.
 */
export const roomsOf = (
  scene: Scene,
  row: RoomRow,
): { readonly at: string; readonly room: number }[] => {
  const holder = scene.find(`[data-room="${keyOf(row)}"]`)
  const element = targetOf(holder, row)
  const strip = row.strip === undefined ? 0 : lengthOf(row.strip)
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
