/**
 * Where the scroll arrows of a Select are, with no CSS of the app's: over the edges of a popup whose
 * list is longer than it, open over its trigger.
 */
/* eslint-disable unicorn/max-nested-calls -- a scene is a tree, written as the nested calls it renders */
import { type ReactNode, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import { Select } from '../../dist/select/index.js'
import { nextFrame } from './support/frames.ts'
import { byTestId, el as h, mount, settled, stylesheet, tokens, useSheets } from './support/page.ts'
import { emulateForcedColors, SCHEMES, useScheme } from './support/w7-css.ts'
import { required } from './support/w7-lists.ts'

type Props = Readonly<Record<string, unknown>>

const EDGES = [
  { direction: 'up', name: 'ScrollUpArrow', part: Select.ScrollUpArrow },
  { direction: 'down', name: 'ScrollDownArrow', part: Select.ScrollDownArrow },
] as const
const DIRECTIONS = ['ltr', 'rtl'] as const

interface Scene {
  readonly arrow?: Props
  /**
  Where the arrows are: in the popup, or beside it as children of the positioner.
   */
  readonly arrows?: 'beside' | 'in'
  readonly chosen?: number
  readonly count?: number
  readonly hasArrows?: boolean
  readonly hasIcons?: boolean
  readonly hasList?: boolean
  /**
  Whether an element of the app's stands between the popup and its `Select.List`.
   */
  readonly isListWrapped?: boolean
  readonly popup?: Props
  readonly positioner?: Props
  readonly top?: string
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

const scrollArrow = (part: (typeof EDGES)[number], props: Props, hasIcons: boolean): ReactNode => {
  const icon = h('span', {
    'data-testid': `icon-${part.direction}`,
    style: { blockSize: '8px', display: 'block', inlineSize: '8px' },
  })
  return h(part.part, { 'data-testid': part.direction, ...props }, ...(hasIcons ? [icon] : []))
}

const listed = (items: ReactNode[], hasList: boolean, isListWrapped: boolean): ReactNode[] => {
  if (!hasList) return items
  if (!isListWrapped) return [h(Select.List, { 'data-testid': 'list' }, ...items)]
  // A height of its own, so that the list still scrolls and the arrows show.
  const style = { maxBlockSize: '200px', overflowY: 'auto' }
  return [h('div', {}, h(Select.List, { 'data-testid': 'list', style }, ...items))]
}

const DEFAULTS: Required<Scene> = {
  arrow: {},
  arrows: 'in',
  chosen: 30,
  count: 60,
  hasArrows: true,
  hasIcons: false,
  hasList: true,
  isListWrapped: false,
  popup: {},
  positioner: {},
  top: '50vh',
}

const select = (scene: Scene): ReactNode => {
  const { arrow, arrows, chosen, count, hasArrows, hasIcons, hasList, isListWrapped, ...rest } = {
    ...DEFAULTS,
    ...scene,
  }
  const { popup, positioner, top } = rest
  const [up, down] = EDGES.map((part) =>
    hasArrows ? scrollArrow(part, arrow, hasIcons) : undefined,
  )
  const content = listed(itemsOf(count), hasList, isListWrapped)
  const isBeside = arrows === 'beside'
  return h(
    Select.Root,
    { defaultValue: `Item ${String(chosen)}` },
    h(
      Select.Trigger,
      {
        'aria-label': 'Item',
        'data-testid': 'trigger',
        style: { insetBlockStart: top, insetInlineStart: '4rem', position: 'fixed' },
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
        isBeside ? up : undefined,
        h(
          Select.Popup,
          { 'data-testid': 'popup', ...popup },
          isBeside ? undefined : up,
          ...content,
          isBeside ? undefined : down,
        ),
        isBeside ? down : undefined,
      ),
    ),
  )
}

const undo: (() => void)[] = []

const items: { setCount?: (count: number) => void } = {}

const CountedSelect = ({ scene }: { readonly scene: Scene }): ReactNode => {
  const [count, setCount] = useState(scene.count ?? 60)
  useEffect(() => {
    items.setCount = setCount
  }, [])
  return select({ ...scene, count })
}

const open = async (scene: Scene, ...sheets: readonly string[]): Promise<void> => {
  const { dispose } = mount(h(CountedSelect, { scene }))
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

const frames = async (count: number): Promise<void> => {
  for (let frame = 0; frame < count; frame += 1) await nextFrame()
}

/**
How far the text of the chosen item is below the trigger's, middle to middle.
 */
const dropOfChosen = (chosen = 30): number => {
  const text = boxOf(`text-${String(chosen)}`)
  const value = boxOf('value')
  return text.top + text.height / 2 - (value.top + value.height / 2)
}

const misalignment = (chosen = 30): number => Math.abs(dropOfChosen(chosen))

/**
The stylesheet with one of its rules taken out.
 */
const without = (rule: RegExp): string => {
  const sheet = stylesheet.replace(rule, '')
  expect(sheet).not.toBe(stylesheet)
  return sheet
}

describe.each(DIRECTIONS)('AC-base-ui-bridge-61: the scroll arrows, %s', (dir) => {
  it.each(EDGES)('$name lies along its edge, inside the border', async ({ direction }) => {
    document.documentElement.dir = dir
    await open({})
    const arrow = boxOf(direction)
    const popup = boxOf('popup')
    const isUp = direction === 'up'

    expect(arrow.left - popup.left).toBeCloseTo(2, 1)
    expect(popup.right - arrow.right).toBeCloseTo(2, 1)
    expect(isUp ? arrow.top - popup.top : popup.bottom - arrow.bottom).toBeCloseTo(2, 1)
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

it.each(EDGES)('$name is 24px high', async ({ direction }) => {
  await open({})

  expect(boxOf(direction).height).toBeCloseTo(24, 1)
})

it.each(EDGES)('$name the app fills with a small icon is 24px high', async ({ direction }) => {
  await open({ hasIcons: true })

  expect(boxOf(direction).height).toBeCloseTo(24, 1)
})

it.each(EDGES)('$name keeps its height under a padding of the app', async ({ direction }) => {
  const sheet = `@layer components.consumer { [data-testid='${direction}'] { padding: 4px } }`
  await open({}, stylesheet, sheet)

  expect(boxOf(direction).height).toBeCloseTo(24, 1)
})

it('gives way to an item under the up arrow, without the clip of the list (control)', async () => {
  await open({}, without(/clip-path: inset\([^;]*\);/g))
  const { bottom, left, right } = boxOf('up')

  expect(at((left + right) / 2, bottom - 4)).not.toBe(required('up'))
})

/**
What is at the up arrow's lower edge, in the middle of it.
 */
const atLowerEdgeOfUp = (): Element | null => {
  const { bottom, left, right } = boxOf('up')
  return at((left + right) / 2, bottom - 0.5)
}

it('is the up arrow down to its lower edge', async () => {
  await open({})

  expect(atLowerEdgeOfUp()).toBe(required('up'))
})

it("gives way at the arrow's lower edge, without the border's width in the clip (control)", async () => {
  const sheet = stylesheet.replaceAll('1.125rem + var(--nave-border-width-sm)) 0 ', '1.125rem) 0 ')
  expect(sheet).not.toBe(stylesheet)
  await open({}, sheet)

  expect(atLowerEdgeOfUp()).not.toBe(required('up'))
})

const radiusOf = (style: CSSStyleDeclaration, block: string, inline: string): string =>
  style.getPropertyValue(`border-${block}-${inline}-radius`.toLowerCase())

it.each(EDGES)('rounds $name as the popup on its own side only', async ({ direction }) => {
  await open({})
  const popup = getComputedStyle(required('popup'))
  const arrow = getComputedStyle(required(direction))
  const [own, other] = direction === 'up' ? ['Start', 'End'] : ['End', 'Start']

  expect(radiusOf(popup, own, 'start')).not.toBe('0px')
  for (const inline of ['start', 'end']) {
    expect(radiusOf(arrow, own, inline)).toBe(radiusOf(popup, own, inline))
    expect(radiusOf(arrow, other, inline)).toBe('0px')
  }
})

it.each(EDGES)('centres what the app puts in $name', async ({ direction }) => {
  await open({ hasIcons: true })
  const arrow = boxOf(direction)
  const icon = boxOf(`icon-${direction}`)

  expect(icon.left + icon.width / 2).toBeCloseTo(arrow.left + arrow.width / 2, 0)
  expect(icon.top + icon.height / 2).toBeCloseTo(arrow.top + arrow.height / 2, 0)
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

// With the trigger this close to the top of the window, the up arrow would lie over the chosen item
// on the trigger's text. The list's scroll padding keeps the item clear of the arrow instead, so it
// opens a little lower than the trigger's text. That is expected, not a fault.
it('AC-base-ui-bridge-61: opens the chosen item lower than the trigger, clear of the up arrow, near the window top', async () => {
  await open({ top: '24px' })

  expect(dropOfChosen()).toBeGreaterThan(2)
  expect(dropOfChosen()).toBeLessThan(13)
  expect(boxOf('item-30').top).toBeGreaterThanOrEqual(boxOf('up').bottom)
})

it('AC-base-ui-bridge-61: opens the chosen item on the trigger in the middle of the window', async () => {
  await open({})

  expect(misalignment()).toBeLessThan(2)
})

const CHANGES = [
  { from: 2, popup: {}, to: 60 },
  { from: 60, popup: {}, to: 61 },
  { from: 2, popup: { style: { lineHeight: '100%', minHeight: '100%' } }, to: 60 },
] as const

it.each(CHANGES)(
  'AC-base-ui-bridge-61: keeps the popup in the window when $from items become $to while it is open, $popup',
  async ({ from, popup, to }) => {
    await open({ chosen: 1, count: from, popup })
    flushSync(() => items.setCount?.(to))
    await frames(30)
    const list = required('list')
    expect(list.querySelectorAll('[role="option"]')).toHaveLength(to)
    const { bottom, top } = boxOf('popup')

    expect(top).toBeGreaterThanOrEqual(0)
    expect(bottom).toBeLessThanOrEqual(window.innerHeight)
    // Until it is opened again the popup is what scrolls, and the last item is still reached.
    required('popup').scrollTop = required('popup').scrollHeight
    expect(boxOf(`item-${String(to - 1)}`).bottom).toBeLessThanOrEqual(boxOf('popup').bottom)
  },
)

it('keeps both arrows inside a popup the app gives a height', async () => {
  const sheet = `@layer components.consumer { [data-testid='popup'] { max-block-size: 200px } }`
  await open({}, stylesheet, sheet)
  const popup = boxOf('popup')

  for (const { direction } of EDGES) {
    expect(boxOf(direction).top).toBeGreaterThanOrEqual(popup.top)
    expect(boxOf(direction).bottom).toBeLessThanOrEqual(popup.bottom)
  }
})

const endPadding = (): string => getComputedStyle(required('list')).scrollPaddingBlockEnd

it('has no scroll padding at the end of the list once the down arrow has nothing to show', async () => {
  await open({ arrow: { keepMounted: true } })
  expect(endPadding()).not.toBe('auto')

  await userEvent.keyboard('{End}')
  await settled(() =>
    required('down').dataset.visible === undefined ? required('down') : undefined,
  )

  expect(endPadding()).toBe('auto')
})

it("is cut short of the trigger's text at the height below it (control)", async () => {
  await open({}, without(/max-block-size: 100%;/))

  expect(misalignment()).toBeGreaterThan(20)
})

it('AC-base-ui-bridge-61: covers neither the chosen item nor the trigger with an arrow', async () => {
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
  'AC-base-ui-bridge-61: keeps the item %s moves to clear of the %s arrow, its focus ring too',
  async (key, direction) => {
    // The ring is 2px wide and 2px off the item.
    expect(await deepestUnder(key, direction)).toBeLessThanOrEqual(-4)
  },
)

it.each(KEYS)(
  'lets %s move to an item under the %s arrow, without the scroll padding (control)',
  async (key, direction) => {
    const sheet = without(/scroll-padding-block-(?:start|end): calc\(max[^;]*1\.125rem\);/g)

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

  it('stay visible while they leave under a fade of the app', async () => {
    const sheet = `@layer components.consumer {
      .app-arrow { transition: opacity 60s; &[data-ending-style] { opacity: 0 } } }`
    await open({ arrow: { className: 'app-arrow', keepMounted: true } }, stylesheet, sheet)

    await userEvent.keyboard('{End}')
    await settled(() =>
      required('down').dataset.endingStyle === undefined ? undefined : required('down'),
    )

    expect(required('down').dataset.visible).toBeUndefined()
    expect(getComputedStyle(required('down')).visibility).toBe('visible')
  })

  it('show while there is', async () => {
    await open({ arrow: { keepMounted: true } })

    for (const { direction } of EDGES) {
      expect(getComputedStyle(required(direction)).visibility).toBe('visible')
    }
  })
})

describe('AC-base-ui-bridge-61: what stays as it was', () => {
  it('gives the arrows no place in a popup that scrolls itself, with no Select.List', async () => {
    await open({ hasList: false })

    for (const { direction } of EDGES) {
      const arrow = byTestId(direction)
      if (arrow === undefined) continue
      expect(arrow.getBoundingClientRect().width).toBeCloseTo(24, 0)
      expect(getComputedStyle(arrow).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    }
    expect(EDGES.some(({ direction }) => byTestId(direction) !== undefined)).toBe(true)
  })

  it.each([true, false])(
    'gives arrows beside the popup no place, with a Select.List: %s',
    async (hasList) => {
      await open({ arrow: { keepMounted: true }, arrows: 'beside', hasList })

      for (const { direction } of EDGES) {
        const arrow = required(direction)
        expect(arrow.parentElement).toBe(required('popup').parentElement)
        expect(arrow.getBoundingClientRect().width).toBeCloseTo(24, 0)
        expect(arrow.getBoundingClientRect().height).toBeCloseTo(24, 0)
        expect(getComputedStyle(arrow).backgroundColor).toBe('rgba(0, 0, 0, 0)')
      }
    },
  )

  it('neither clips nor pads a list that is not a child of the popup', async () => {
    await open({ arrow: { keepMounted: true }, isListWrapped: true })
    const list = getComputedStyle(required('list'))

    expect(required('list').parentElement).not.toBe(required('popup'))
    expect(EDGES.map(({ direction }) => required(direction).dataset.visible)).toEqual(['', ''])
    expect(list.clipPath).toBe('none')
    expect(list.padding).toBe('0px')
    expect(list.scrollPaddingBlockStart).toBe('auto')
    expect(list.scrollPaddingBlockEnd).toBe('auto')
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

describe("AC-base-ui-bridge-61: an app's own placement", () => {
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
    // Counted from inside the popup's border, which is 1px wide.
    expect(boxOf('up').top - popup.top).toBeCloseTo(5, 1)
    expect(popup.bottom - boxOf('down').bottom).toBeCloseTo(5, 1)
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
