/**
 * The focus ring of the items of a Select open over its trigger, photographed in each engine, and
 * what stays where it was when the list, and not the popup, has the padding around the items.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import { framesLater } from '../support/frames.ts'
import { byTestId, stylesheet } from '../support/page.ts'
import { cutSides, cutsOf, type PaintedRing, paintedRing, SIDES } from '../support/ring-photo.ts'
import {
  boxOf,
  closeSelect,
  DIRECTIONS,
  isPopupInWindow,
  openSelect,
  press,
  type SelectScene,
  setCount,
  withoutOwnPadding,
} from '../support/select-scene.ts'
import { lengthOf } from '../support/w7-css.ts'
import { required } from '../support/w7-lists.ts'

const A_MINUTE = 60_000

afterEach(closeSelect)

const ARROWS = ['up', 'down'] as const
const ROOTS = [
  { dir: 'ltr', root: 16 },
  { dir: 'rtl', root: 16 },
  { dir: 'ltr', root: 10 },
  { dir: 'ltr', root: 32 },
] as const

const RINGED = ROOTS.flatMap((page) =>
  [3, 60].flatMap((count) => [false, true].map((hasArrows) => ({ ...page, count, hasArrows }))),
)

/**
Presses a key until the list has to scroll for the item it moves to, which is then at its edge.
 */
const pressToEdge = async (key: string): Promise<void> => {
  const list = required('list')
  const before = list.scrollTop
  for (let presses = 0; list.scrollTop === before; presses += 1) {
    if (presses === 60) throw new Error(`${key} never scrolled the list`)
    await press(key)
  }
}

/**
 * The rings of a middle item, of the item a key stops at along each edge of a list that scrolls,
 * and of the first and the last item.
 */
const ringsOf = async (scene: SelectScene, sheet: string): Promise<PaintedRing[]> => {
  const isLong = scene.count === 60
  await openSelect({ ...scene, chosen: isLong ? 30 : 1 }, sheet)
  expect(required('popup').dataset.side).toBe('none')
  const rings = [await paintedRing()]
  const edges = isLong ? ['ArrowDown', 'ArrowUp'] : []
  for (const key of edges) {
    await pressToEdge(key)
    rings.push(await paintedRing())
  }
  for (const key of ['Home', 'End']) {
    await press(key)
    rings.push(await paintedRing())
  }
  return rings
}

describe('AC-base-ui-bridge-62: 1. the focus ring of every item of a Select open over its trigger', () => {
  it.each(RINGED)(
    'shows whole, with $count items, arrows: $hasArrows, $dir, at a $root px root',
    async (scene) => {
      const rings = await ringsOf(scene, stylesheet)

      expect(rings.at(-2)?.item).toBe('item-0')
      expect(rings.at(-1)?.item).toBe(`item-${String(scene.count - 1)}`)
      expect(cutsOf(rings)).toEqual([])
    },
    A_MINUTE,
  )

  it.each(RINGED)(
    'is cut without the six rules, with $count items, arrows: $hasArrows, $dir, at a $root px root (control)',
    async (scene) => {
      const rings = await ringsOf(scene, withoutOwnPadding())
      const cut = rings.map((ring) => cutSides(ring))

      for (const sides of cut) expect(sides).toEqual(expect.arrayContaining(['left', 'right']))
      expect(cut.at(-2)).toContain('top')
      expect(cut.at(-1)).toContain('bottom')
    },
    A_MINUTE,
  )
})

/**
What a reading of the page found, by name: a length or a place in px, or anything else as text.
 */
type Reading = ReadonlyMap<string, number | string>

const placeOf = (name: string, element: Element): [string, number][] => {
  const { height, left, top, width } = element.getBoundingClientRect()
  return Object.entries({ height, left, top, width }).map(([side, at]) => [`${name} ${side}`, at])
}

/**
The points of an arrow's box that the pointer reaches it at, a row of them per px of its height.
 */
const pointsOf = (arrow: HTMLElement): string => {
  const { bottom, left, top, width } = arrow.getBoundingClientRect()
  const rows = Array.from({ length: Math.floor(bottom - top) }, (_, row) => top + row + 0.5)
  const columns = Array.from({ length: 13 }, (_, index) => left + 1.5 + ((width - 3) / 12) * index)
  return rows
    .map((y) =>
      columns.map((x) => (document.elementFromPoint(x, y) === arrow ? '1' : '0')).join(''),
    )
    .join(' ')
}

/**
An item this near the popup's edge can be under an arrow, or outside what its list shows.
 */
const NEAR_EDGE = 30

const itemsOnShow = (): HTMLElement[] => {
  const popup = boxOf('popup')
  return [...document.querySelectorAll<HTMLElement>('[role="option"]')].filter((item) => {
    const { bottom, top } = item.getBoundingClientRect()
    return bottom > popup.top + NEAR_EDGE && top < popup.bottom - NEAR_EDGE
  })
}

const layoutOf = (chosen: number): Reading => {
  const [text, value] = [boxOf(`text-${String(chosen)}`), boxOf('value')]
  const shown = ARROWS.map((direction) => byTestId(direction)).filter(
    (arrow) => arrow !== undefined,
  )
  return new Map<string, number | string>([
    ['side', required('popup').dataset.side ?? ''],
    ['text above', text.top - value.top],
    ['text beside', text.left - value.left],
    ...placeOf('popup', required('popup')),
    ...itemsOnShow().flatMap((item) => placeOf(item.dataset.testid ?? '', item)),
    ...shown.flatMap((arrow) => placeOf(arrow.dataset.testid ?? '', arrow)),
    ...shown.map((arrow): [string, string] => [
      `${arrow.dataset.testid ?? ''} points`,
      pointsOf(arrow),
    ]),
  ])
}

const itemInFocus = (after: string): [string, number | string][] => {
  const item = document.activeElement as HTMLElement
  return [[`${after} stops at`, item.dataset.testid ?? ''], ...placeOf(after, item)]
}

/**
Everything a person sees or points at, when the Select opens and after each key.
 */
const readingOf = async (scene: SelectScene, sheet: string): Promise<Reading> => {
  const isLong = scene.count === 60
  const chosen = isLong ? 30 : 1
  await openSelect({ ...scene, chosen }, sheet)
  const reading = new Map(layoutOf(chosen))
  const keys = [
    ['ArrowDown', isLong ? 24 : 1],
    ['ArrowUp', isLong ? 28 : 1],
    ['Home', 1],
    ['End', 1],
  ] as const
  for (const [key, times] of keys) {
    await press(key, times)
    for (const [name, value] of itemInFocus(key)) reading.set(name, value)
  }
  return reading
}

const isAlike = (one?: number | string, other?: number | string): boolean =>
  typeof one === 'number' && typeof other === 'number'
    ? Math.abs(one - other) <= 0.5
    : one === other

const differences = (one: Reading, other: Reading): string[] =>
  [...new Set([...one.keys(), ...other.keys()])]
    .filter((name) => !isAlike(one.get(name), other.get(name)))
    .map((name) => `${name}: ${String(one.get(name))}, not ${String(other.get(name))}`)

const PLACES = [
  { count: 60, top: 340 },
  { count: 60, top: 50 },
  { count: 60, top: 610 },
  { count: 3, top: 340 },
].flatMap((place) =>
  DIRECTIONS.flatMap((dir) => [false, true].map((hasArrows) => ({ ...place, dir, hasArrows }))),
)

describe('AC-base-ui-bridge-62: 3. nothing else moves', () => {
  it.each(PLACES)(
    'keeps every box, point and stop, with $count items, the trigger at $top px, arrows: $hasArrows, $dir',
    async (scene) => {
      const before = await readingOf(scene, withoutOwnPadding())
      const after = await readingOf(scene, stylesheet)
      const [popup, list] = [required('popup'), required('list')]

      expect(before.get('side')).toBe('none')
      expect(before.has('item-1 left') || before.has('item-30 left')).toBe(true)
      expect(before.has('down points')).toBe(scene.hasArrows && scene.count === 60)
      expect(differences(after, before)).toEqual([])
      expect(popup.scrollWidth - popup.clientWidth).toBe(0)
      expect(list.scrollWidth - list.clientWidth).toBe(0)
    },
    A_MINUTE,
  )

  it.each(ARROWS)('scrolls under a pointer that rests on the %s arrow', async (direction) => {
    await openSelect({ chosen: 30 })
    const arrow = required(direction)
    const before = required('list').scrollTop
    await userEvent.hover(arrow, { position: { x: 20, y: 8 } })
    await userEvent.hover(arrow, { position: { x: 24, y: 10 } })
    await framesLater(25)
    const { bottom, top } = arrow.getBoundingClientRect()
    const clear = [...document.querySelectorAll('[role="option"]')].map((item) => {
      const box = item.getBoundingClientRect()
      return direction === 'up' ? box.top - bottom : top - box.bottom
    })
    const nearest = clear.toSorted((one, other) => Math.abs(one) - Math.abs(other))[0]!

    expect((required('list').scrollTop - before) * (direction === 'up' ? -1 : 1)).toBeGreaterThan(0)
    expect(nearest).toBeGreaterThanOrEqual(-lengthOf('var(--nave-border-width-sm)') - 0.02)
  })
})

describe('AC-base-ui-bridge-62: 6. items that change while the popup is open', () => {
  it.each(
    [
      { from: 2, to: 60 },
      { from: 60, to: 3 },
    ].flatMap((change) => [false, true].map((hasArrows) => ({ ...change, hasArrows }))),
  )(
    'keep their rings whole, and the popup in the window, from $from to $to, arrows: $hasArrows',
    async ({ from, hasArrows, to }) => {
      await openSelect({ chosen: 1, count: from, hasArrows })
      await setCount(to)
      expect(isPopupInWindow()).toBe(true)

      await press('Home')
      const first = await paintedRing()
      await press('End')
      const last = await paintedRing()

      expect([first.item, last.item]).toEqual(['item-0', `item-${String(to - 1)}`])
      expect(cutsOf([first, last])).toEqual([])
    },
    A_MINUTE,
  )
})

it('AC-base-ui-bridge-62: 1. a reading with focus on no item is an error, and so is one of an item with no ring (control)', async () => {
  await openSelect({ count: 3 }, `${stylesheet}\n[role="option"] { outline-width: 1px !important }`)
  await expect(paintedRing()).rejects.toThrow('the item in focus has no ring')

  required('trigger').focus()
  ;(document.activeElement as HTMLElement).blur()
  await expect(paintedRing()).rejects.toThrow('focus is on no item')
  expect(SIDES).toHaveLength(4)
})
