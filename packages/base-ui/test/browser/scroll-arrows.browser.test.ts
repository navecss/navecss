/**
 * Where the scroll arrows of a Select are, with no CSS of the app's: over the edges of a popup whose
 * list is longer than it, open over its trigger.
 */
/* eslint-disable unicorn/max-nested-calls -- a scene is a tree, written as the nested calls it renders */
import type { ReactNode } from 'react'

import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import { Select } from '../../dist/select/index.js'
import { nextFrame } from './support/frames.ts'
import { byTestId, el as h, mount, settled, stylesheet, tokens, useSheets } from './support/page.ts'
import { emulateForcedColors, SCHEMES, useScheme } from './support/w7-css.ts'
import { required } from './support/w7-lists.ts'

type Props = Readonly<Record<string, unknown>>

const EDGES = [
  { direction: 'up', name: 'ScrollUpArrow' },
  { direction: 'down', name: 'ScrollDownArrow' },
] as const
const DIRECTIONS = ['ltr', 'rtl'] as const

interface Scene {
  readonly arrow?: Props
  readonly chosen?: number
  readonly count?: number
  readonly hasArrows?: boolean
  readonly hasList?: boolean
  readonly positioner?: Props
}

const itemsOf = (count: number): ReactNode[] =>
  Array.from({ length: count }, (_, index) =>
    h(
      Select.Item,
      { 'data-testid': `item-${String(index)}`, key: index, value: `Item ${String(index)}` },
      h(Select.ItemIndicator),
      h(Select.ItemText, { 'data-testid': `text-${String(index)}` }, `Item ${String(index)}`),
    ),
  )

const select = ({
  arrow = {},
  chosen = 30,
  count = 60,
  hasArrows = true,
  hasList = true,
  positioner = {},
}: Scene): ReactNode => {
  const items = itemsOf(count)
  return h(
    Select.Root,
    { defaultValue: `Item ${String(chosen)}` },
    h(
      Select.Trigger,
      {
        'aria-label': 'Item',
        'data-testid': 'trigger',
        style: { insetBlockStart: '50vh', insetInlineStart: '4rem', position: 'fixed' },
      },
      h(Select.Value, { 'data-testid': 'value' }),
      h(Select.Icon),
    ),
    h(
      Select.Portal,
      {},
      h(
        Select.Positioner,
        positioner,
        h(
          Select.Popup,
          { 'data-testid': 'popup' },
          hasArrows ? h(Select.ScrollUpArrow, { 'data-testid': 'up', ...arrow }) : undefined,
          hasList ? h(Select.List, { 'data-testid': 'list' }, ...items) : items,
          hasArrows ? h(Select.ScrollDownArrow, { 'data-testid': 'down', ...arrow }) : undefined,
        ),
      ),
    ),
  )
}

const undo: (() => void)[] = []

const open = async (scene: Scene, ...sheets: readonly string[]): Promise<void> => {
  const { dispose } = mount(select(scene))
  undo.push(dispose, useSheets(tokens, ...(sheets.length === 0 ? [stylesheet] : sheets)))
  await userEvent.click(required('trigger'))
  await settled(() => byTestId('popup'))
}

afterEach(async () => {
  for (const step of undo.toReversed()) step()
  undo.length = 0
  document.documentElement.removeAttribute('dir')
  await emulateForcedColors('none')
})

const boxOf = (id: string): DOMRect => required(id).getBoundingClientRect()

const at = (x: number, y: number): Element | null => document.elementFromPoint(x, y)

/**
How far the text of the chosen item is from the trigger's, middle to middle.
 */
const misalignment = (chosen = 30): number => {
  const text = boxOf(`text-${String(chosen)}`)
  const value = boxOf('value')
  return Math.abs(text.top + text.height / 2 - (value.top + value.height / 2))
}

/**
The stylesheet with one of its rules taken out.
 */
const without = (rule: RegExp): string => {
  const sheet = stylesheet.replace(rule, '')
  expect(sheet).not.toBe(stylesheet)
  return sheet
}

describe.each(DIRECTIONS)('the scroll arrows, %s', (dir) => {
  it.each(EDGES)('$name lies along its edge, inside the border', async ({ direction }) => {
    document.documentElement.dir = dir
    await open({})
    const arrow = boxOf(direction)
    const popup = boxOf('popup')
    const isUp = direction === 'up'

    expect(arrow.left - popup.left).toBeCloseTo(1, 1)
    expect(popup.right - arrow.right).toBeCloseTo(1, 1)
    expect(isUp ? arrow.top - popup.top : popup.bottom - arrow.bottom).toBeCloseTo(1, 1)
    expect(getComputedStyle(required(direction)).justifyContent).toBe('center')
    expect(getComputedStyle(required(direction)).alignItems).toBe('center')
  })

  it.each(EDGES)('$name is all there is to see and to point at', async ({ direction }) => {
    document.documentElement.dir = dir
    await open({})
    const { bottom, left, right, top } = boxOf(direction)
    const points = [left + 8, (left + right) / 2, right - 8].flatMap((x) =>
      [top + 1, (top + bottom) / 2, bottom - 1].map((y) => at(x, y)),
    )

    expect(new Set(points)).toEqual(new Set([required(direction)]))
  })
})

it('gives way to an item under the up arrow, without the clip of the list (control)', async () => {
  await open({}, without(/clip-path: inset\([^;]*\) 0 0\);/))
  const { bottom, left, right } = boxOf('up')

  expect(at((left + right) / 2, bottom - 4)).not.toBe(required('up'))
})

it.each(SCHEMES)("has the popup's background in a %s page", async (scheme) => {
  undo.push(useScheme(scheme))
  await open({})
  const { backgroundColor } = getComputedStyle(required('popup'))

  expect(backgroundColor).not.toMatch(/rgba\(.*, 0\)|transparent/)
  for (const { direction } of EDGES) {
    expect(getComputedStyle(required(direction)).backgroundColor).toBe(backgroundColor)
  }
})

it("keeps the popup's background in forced colours", async () => {
  await emulateForcedColors('active')
  await open({})
  const { backgroundColor } = getComputedStyle(required('popup'))

  for (const { direction } of EDGES) {
    expect(getComputedStyle(required(direction)).backgroundColor).toBe(backgroundColor)
  }
})

describe.each([true, false])(
  'a long Select over its trigger, with scroll arrows: %s',
  (hasArrows) => {
    it.each([5, 30, 55])("has item %i on the trigger's text", async (chosen) => {
      await open({ chosen, hasArrows })

      // Up to 1.5px is Base UI's own: it counts one of the popup's two borders, and rounds.
      expect(misalignment(chosen)).toBeLessThan(2)
    })
  },
)

it("is cut short of the trigger's text at the height below it (control)", async () => {
  await open({}, without(/max-block-size: 100%;/))

  expect(misalignment()).toBeGreaterThan(20)
})

it('covers neither the chosen item nor the trigger with an arrow', async () => {
  await open({})
  const item = boxOf('item-30')
  const trigger = boxOf('trigger')

  for (const box of [item, trigger]) {
    expect(boxOf('up').bottom).toBeLessThan(box.top)
    expect(boxOf('down').top).toBeGreaterThan(box.bottom)
  }
})

const KEYS = [
  ['ArrowDown', 'down'],
  ['ArrowUp', 'up'],
] as const

/**
How far under an arrow the items go that a key moves to, at most.
 */
const deepestUnder = async (
  key: string,
  direction: 'down' | 'up',
  ...sheets: readonly string[]
): Promise<number> => {
  await open({}, ...sheets)
  const depths: number[] = []
  for (let press = 0; press < 20; press += 1) {
    await userEvent.keyboard(`{${key}}`)
    await nextFrame()
    const { bottom, top } = document
      .querySelector('[role="option"][data-highlighted]')!
      .getBoundingClientRect()
    depths.push(direction === 'up' ? boxOf('up').bottom - top : bottom - boxOf('down').top)
  }
  return Math.max(...depths)
}

it.each(KEYS)(
  'keeps the item %s moves to clear of the %s arrow, its focus ring too',
  async (key, direction) => {
    // The ring is 2px wide and 2px off the item.
    expect(await deepestUnder(key, direction)).toBeLessThanOrEqual(-4)
  },
)

it.each(KEYS)(
  'lets %s move to an item under the %s arrow, without the scroll padding (control)',
  async (key, direction) => {
    const sheet = without(
      /scroll-padding-block-(?:start|end): calc\(max[^;]*--nave-size-icon-sm\)\);/g,
    )

    expect(await deepestUnder(key, direction, sheet)).toBeGreaterThan(8)
  },
)

it('scrolls the list while the pointer is on an arrow', async () => {
  await open({})
  const before = required('list').scrollTop
  await userEvent.hover(required('up'), { position: { x: 20, y: 8 } })
  await userEvent.hover(required('up'), { position: { x: 24, y: 10 } })
  for (let frame = 0; frame < 30; frame += 1) await nextFrame()

  expect(required('list').scrollTop).toBeLessThan(before)
})

describe('arrows the app keeps mounted', () => {
  it('are hidden while there is nothing to scroll to', async () => {
    await open({ arrow: { keepMounted: true }, chosen: 1, count: 3 })

    for (const { direction } of EDGES) {
      expect(required(direction).dataset.visible).toBeUndefined()
      expect(getComputedStyle(required(direction)).visibility).toBe('hidden')
    }
    expect(getComputedStyle(required('list')).clipPath).toBe('none')
  })

  it('show while there is', async () => {
    await open({ arrow: { keepMounted: true } })

    for (const { direction } of EDGES) {
      expect(getComputedStyle(required(direction)).visibility).toBe('visible')
    }
  })
})

describe('what stays as it was', () => {
  it('gives the arrows no place in a popup that scrolls itself, with no Select.List', async () => {
    await open({ hasList: false })

    for (const { direction } of EDGES) {
      const arrow = byTestId(direction)
      if (arrow === undefined) continue
      expect(arrow.getBoundingClientRect().width).toBeCloseTo(16, 0)
      expect(getComputedStyle(arrow).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    }
    expect(EDGES.some(({ direction }) => byTestId(direction) !== undefined)).toBe(true)
  })

  it('keeps a popup beside its trigger within the height left there', async () => {
    await open({ positioner: { alignItemWithTrigger: false } })
    const popup = required('popup')

    expect(popup.dataset.side).toMatch(/^(?:bottom|top)$/)
    expect(getComputedStyle(popup).maxHeight).toMatch(/px$/)
    expect(boxOf('popup').top).toBeGreaterThanOrEqual(0)
    expect(boxOf('popup').bottom).toBeLessThanOrEqual(window.innerHeight)
  })
})

describe("an app's own placement", () => {
  it('wins, whole, over the one of Nave', async () => {
    await open(
      { arrow: { className: 'app-arrow' } },
      stylesheet,
      `@layer components.consumer { .app-arrow {
        background-color: rgb(1, 2, 3); block-size: 1.5rem; inline-size: 3rem; left: 50%; translate: -50%;
        &[data-direction='up'] { top: 4px } &[data-direction='down'] { bottom: 4px } } }`,
    )
    const popup = boxOf('popup')

    for (const { direction } of EDGES) {
      const arrow = boxOf(direction)
      expect(arrow.width).toBeCloseTo(48, 1)
      expect(arrow.height).toBeCloseTo(24, 1)
      expect(arrow.left + arrow.width / 2).toBeCloseTo(popup.left + popup.width / 2, 0)
      expect(getComputedStyle(required(direction)).backgroundColor).toBe('rgb(1, 2, 3)')
    }
    expect(boxOf('up').top - popup.top).toBeCloseTo(4, 1)
    expect(popup.bottom - boxOf('down').bottom).toBeCloseTo(4, 1)
  })

  it('can show a kept arrow that has nothing to scroll to, and the items under the up arrow', async () => {
    const kept = { className: 'app-arrow', keepMounted: true }
    const sheet = `@layer components.consumer {
      .app-arrow { visibility: visible } [data-testid='list'] { clip-path: none } }`
    await open({ arrow: kept }, stylesheet, sheet)

    expect(getComputedStyle(required('list')).clipPath).toBe('none')

    await userEvent.keyboard('{Home}')
    await settled(() => (required('up').dataset.visible === undefined ? required('up') : undefined))

    expect(getComputedStyle(required('up')).visibility).toBe('visible')
  })

  it('keeps the popup to a height of its own', async () => {
    const sheet = `@layer components.consumer { [data-testid='popup'] { max-block-size: 200px } }`
    await open({}, stylesheet, sheet)

    expect(boxOf('popup').height).toBeLessThanOrEqual(200)
  })

  it('keeps an arrow it only centres whole and in the middle', async () => {
    await open(
      { arrow: { className: 'app-arrow' } },
      stylesheet,
      '@layer components.consumer { .app-arrow { left: 50%; translate: -50% } }',
    )
    const popup = boxOf('popup')

    for (const { direction } of EDGES) {
      const arrow = boxOf(direction)
      expect(arrow.left).toBeGreaterThanOrEqual(popup.left)
      expect(arrow.right).toBeLessThanOrEqual(popup.right)
    }
  })
})
