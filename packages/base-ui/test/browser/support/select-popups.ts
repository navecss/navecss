/**
 * The popups of a Select that hold something beside its `Select.List`, the CSS the README gives for
 * its list, and a walk through its items that reads the focus ring where each one stops.
 */
import type { ReactNode } from 'react'

import readme from '../../../README.md?raw'
import { byTestId, el as h } from './page.ts'
import { type PaintedRing, paintedRing } from './ring-photo.ts'
import { press, type SelectScene } from './select-scene.ts'

const PLAIN = { border: 0, boxSizing: 'border-box', display: 'block', padding: 0 }

export const headerOf = (height: number): ReactNode =>
  h(
    'div',
    { 'data-testid': 'header', key: 'header', style: { ...PLAIN, blockSize: height } },
    'Header',
  )

const buttonOf = (id: string, height: number): ReactNode =>
  h('button', { 'data-testid': id, key: id, style: { ...PLAIN, blockSize: height } }, 'Clear')

/**
What the app puts beside the list, by name.
 */
export const BESIDE_THE_LIST = {
  'a footer': { after: buttonOf('footer', 32) },
  'a header': { before: headerOf(32) },
  'a header and a footer': { after: buttonOf('footer', 32), before: headerOf(32) },
  'a header button': { before: buttonOf('header', 24) },
} as const satisfies Readonly<Record<string, SelectScene>>

export const inConsumer = (css: string): string => `@layer components.consumer { ${css} }`

const found = (pattern: RegExp): string => {
  const [, text] = pattern.exec(readme) ?? []
  if (text === undefined) throw new Error(`the README has no ${String(pattern)}`)
  return text
}

/**
The two declarations the README gives a list beside its trigger to make it scroll, as it writes them.
 */
export const scrollingList = (): string => {
  const [overflow, height] = [
    found(/`(overflow-y: auto)` and `max-height: [^`]+` on the `Select\.List`/),
    found(/`overflow-y: auto` and `(max-height: [^`]+)` on the `Select\.List`/),
  ]
  return inConsumer(`.list { ${overflow}; ${height} }`)
}

/**
The class the README gives a list that Nave makes no room in, as it writes it.
 */
export const listClass = (): string => found(/### Select\n[\s\S]*?```css\n([\s\S]*?)```/)

/**
How much of the list the README says is cut off while an arrow shows, in rem: at its start in a
popup with only the list and the arrows, and with something else in it, and at the end of the first.
 */
export const cutLengths = (): Readonly<Record<'alone' | 'end' | 'withMore', string>> => ({
  alone: found(/about the first ([\d.]+)rem in a popup with only the list and the arrows in it/),
  end: found(/about the last ([\d.]+)rem of the list while the down arrow shows/),
  withMore: found(/and about ([\d.]+)rem in a popup with something else in it/),
})

/**
An item a key stopped at, with its box, the arrows that showed there and its ring where it was read.
 */
export interface Stop {
  readonly box: DOMRect
  readonly item: string
  readonly ring: PaintedRing | undefined
  readonly shown: Readonly<Partial<Record<'down' | 'up', DOMRect>>>
}

const shownArrows = (): Stop['shown'] =>
  Object.fromEntries(
    ['up', 'down'].flatMap((direction) => {
      const arrow = byTestId(direction)
      return arrow?.dataset.visible === undefined
        ? []
        : [[direction, arrow.getBoundingClientRect()] as const]
    }),
  )

/**
 * Presses each key as often as it says, and reads every place an item stops at. What cuts a ring off
 * is where the item is, so an item that stops where one did before, with the same arrows over the
 * list, is not photographed again. Home and End always are.
 */
export const walk = async (keys: readonly (readonly [string, number])[]): Promise<Stop[]> => {
  const places = new Set<string>()
  const stops: Stop[] = []
  for (const [key, times] of keys) {
    for (let count = 0; count < times; count += 1) {
      await press(key)
      const item = document.activeElement as HTMLElement
      const box = item.getBoundingClientRect()
      const shown = shownArrows()
      const place = [box.top.toFixed(2), ...Object.keys(shown)].join(' ')
      const isRead = times > 1 && places.has(place)
      places.add(place)
      stops.push({
        box,
        item: item.dataset.testid ?? '',
        shown,
        ring: isRead ? undefined : await paintedRing(),
      })
    }
  }
  return stops
}

export const ringsOf = (stops: readonly Stop[]): PaintedRing[] =>
  stops.flatMap(({ ring }) => ring ?? [])
