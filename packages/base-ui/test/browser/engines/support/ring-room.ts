/**
 * The places the stylesheet keeps room for the focus ring, in a page: an element per place, and
 * the px it computes to.
 */
import type { RoomRow } from '../../../support/ring-forms.ts'

import { PADDED_ITEM, PADDED_LIST, ROOM_ROWS, roomParts } from '../../../support/ring-forms.ts'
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
 * The popups of a Select whose list has a padding: over its trigger and beside it with nothing else
 * in them, and over it with a header. The key of each adds to the class's own.
 */
export const SELECT_POPUPS = [
  { header: '', key: '', side: 'none' },
  { header: '', key: ' beside', side: 'bottom' },
  { header: '<div>x</div>', key: ' with a header', side: 'none' },
] as const

/**
 * Those popups with both scroll arrows showing, around the list they lie over, which holds an item.
 */
const selectPopups = (): string =>
  SELECT_POPUPS.map(
    ({ header, key, side }) =>
      `<div data-room="select-popup${key}" role="presentation" data-side="${side}" ${classed('select-popup')}>${header}${['up', 'down'].map((direction) => `<div data-room="scroll-arrow" ${classed('scroll-arrow')} data-direction="${direction}" data-visible></div>`).join('')}<div role="listbox"><div role="option">x</div></div></div>`,
  ).join('')

/**
 * One element per class and state in the table. The first child is a focusable one, which is what
 * a panel gives its margin to. The scroll arrows are in the popup they belong to.
 */
export const roomScene = (): string =>
  [...new Map(ROOM_ROWS.map((row) => [keyOf(row), row]))]
    .filter(([, { name }]) => name !== 'scroll-arrow')
    .map(([key, row]) =>
      row.name === 'select-popup'
        ? selectPopups()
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
The elements a row is read on, by their keys: one, or each popup whose list has the padding.
 */
const keysOf = (row: RoomRow): string[] =>
  [PADDED_ITEM, PADDED_LIST].includes(row.rule)
    ? SELECT_POPUPS.map(({ key }) => `${row.name}${key}`)
    : [keyOf(row)]

/**
 * The room each longhand of a row leaves, the strip of the scrollbar or the scroll arrow taken off.
 */
export const roomsOf = (
  scene: Scene,
  row: RoomRow,
): { readonly at: string; readonly room: number }[] => {
  const strip = row.strip === undefined ? 0 : lengthOf(row.strip)
  return keysOf(row).flatMap((key) => {
    const element = targetOf(scene.find(`[data-room="${key}"]`), row)
    return LONGHANDS[row.property]!.map((property) => ({
      at: `${key} ${row.rule} ${property}`.replaceAll(/\s+/g, ' '),
      room: read(element, property) - strip,
    }))
  })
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
