/**
 * Where the arrow and the cross of an empty part land in the layouts Base UI's anatomy allows, and
 * the box of a Select's scroll arrows, as an engine lays them out.
 */
/* eslint-disable unicorn/max-nested-calls -- a scene is a tree, written as the nested calls it renders */
import type { ReactNode } from 'react'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { Autocomplete } from '../../dist/autocomplete/index.js'
import { Combobox } from '../../dist/combobox/index.js'
import { Select } from '../../dist/select/index.js'
import {
  byTestId,
  el as h,
  mount,
  type Page,
  settled,
  stylesheet,
  tokens,
  useSheets,
} from './support/page.ts'
import { px } from './support/w7-css.ts'

type Parts = Readonly<Record<string, unknown>>
type Props = Readonly<Record<string, unknown>>

const DIRECTIONS = ['ltr', 'rtl'] as const
const FRUIT = ['Apple', 'Banana']

const mark = (extra: Props = {}): Props => ({ 'data-testid': 'mark', ...extra })
const control = { 'data-testid': 'control', style: { inlineSize: '11rem' } }

/**
The two lines of a mark as elements in the part, whose boxes a test can read.
 */
const LINES = { children: [h('i', { key: 'before' }), h('i', { key: 'after' })] }

/**
The sheet with each mark drawn on those elements in place of the part's `::before` and `::after`.
 */
const onElements = (css: string): string =>
  css
    .replaceAll(':empty::before', ' > i:first-child')
    .replaceAll(':empty::after', ' > i + i')
    .replaceAll('&:empty{', '&:has(> i){')

const undo: (() => void)[] = []

const clean = (): void => {
  for (const step of undo.toReversed()) step()
  undo.length = 0
}

const open = async (scene: ReactNode, sheet = stylesheet): Promise<void> => {
  const page: Page = mount(scene)
  undo.push(page.dispose, useSheets(tokens, sheet))
  await settled(() => byTestId('mark'))
}

beforeEach(() => {
  document.documentElement.dir = 'ltr'
})

afterEach(() => {
  clean()
  document.documentElement.removeAttribute('dir')
})

const markIn = (): HTMLElement => byTestId('mark')!

const isRightToLeft = (): boolean => document.documentElement.dir === 'rtl'

/**
The box around the lines the mark is drawn with.
 */
const drawn = (): { bottom: number; left: number; right: number; top: number } => {
  const boxes = [...markIn().querySelectorAll('i')]
    .map((line) => line.getBoundingClientRect())
    .filter(({ width }) => width > 0)
  return {
    bottom: Math.max(...boxes.map(({ bottom }) => bottom)),
    left: Math.min(...boxes.map(({ left }) => left)),
    right: Math.max(...boxes.map(({ right }) => right)),
    top: Math.min(...boxes.map(({ top }) => top)),
  }
}

/**
How far the mark is from each inline edge of the field, and from the middle of its height.
 */
const placeOf = async (
  scene: ReactNode,
): Promise<{ end: number; offCentre: number; start: number }> => {
  clean()
  await open(scene, onElements(stylesheet))
  const field = byTestId('control')!.getBoundingClientRect()
  const { bottom, left, right, top } = drawn()
  const [fromLeft, fromRight] = [left - field.left, field.right - right]
  return {
    end: isRightToLeft() ? fromLeft : fromRight,
    offCentre: (top + bottom) / 2 - (field.top + field.bottom) / 2,
    start: isRightToLeft() ? fromRight : fromLeft,
  }
}

const field = (parts: Parts, ...children: ReactNode[]): ReactNode =>
  h(parts.Root, { defaultValue: 'Apple', items: FRUIT }, h(parts.InputGroup, control, ...children))

const multiple = (...children: ReactNode[]): ReactNode =>
  h(
    Combobox.Root,
    { defaultValue: ['Apple'], items: FRUIT, multiple: true },
    h(Combobox.InputGroup, control, ...children),
  )

const input = (parts: Parts): ReactNode => h(parts.Input, { 'aria-label': 'Fruit', key: 'input' })
const chipsInput = (): ReactNode => h(Combobox.Chips, { key: 'chips' }, input(Combobox))

const trigger = (parts: Parts, extra: Props = mark(LINES)): ReactNode =>
  h(parts.Trigger, { 'aria-label': 'Open', key: 'trigger' }, h(parts.Icon, extra))
const clear = (parts: Parts, extra: Props = mark(LINES)): ReactNode =>
  h(parts.Clear, { 'aria-label': 'Clear', key: 'clear', ...extra })

describe.each(DIRECTIONS)('AC-base-ui-bridge-60: the arrow and the cross, %s', (direction) => {
  beforeEach(() => {
    document.documentElement.dir = direction
  })

  it.each([
    ['Combobox', Combobox],
    ['Autocomplete', Autocomplete],
  ] as const)(
    "draws %s's Icon that sits in the InputGroup where a Trigger would draw it",
    async (_, parts) => {
      const inTrigger = await placeOf(field(parts, input(parts), trigger(parts)))
      const inGroup = await placeOf(field(parts, input(parts), h(parts.Icon, mark(LINES))))
      const read = `${JSON.stringify(inGroup)} in the group, ${JSON.stringify(inTrigger)} in a trigger`

      expect(Math.abs(inGroup.end - inTrigger.end), read).toBeLessThanOrEqual(1.1)
      expect(Math.abs(inGroup.offCentre - inTrigger.offCentre), read).toBeLessThanOrEqual(0.5)
    },
  )

  it.each([
    ['the input', (button: ReactNode) => field(Combobox, button, input(Combobox))],
    ['the input in Chips', (button: ReactNode) => multiple(button, chipsInput())],
  ] as const)(
    'keeps the same distance from the edge with its trigger before %s',
    async (_, scene) => {
      const atEnd = await placeOf(field(Combobox, input(Combobox), trigger(Combobox)))
      const before = await placeOf(scene(trigger(Combobox)))

      expect(
        Math.abs(before.start - atEnd.end),
        `${before.start} and ${atEnd.end}`,
      ).toBeLessThanOrEqual(1.1)
    },
  )

  it.each([
    ['the input', (button: ReactNode) => field(Combobox, button, input(Combobox))],
    ['the input in Chips', (button: ReactNode) => multiple(button, chipsInput())],
  ] as const)(
    'keeps the same distance from the edge with its clear button before %s',
    async (_, scene) => {
      const atEnd = await placeOf(field(Combobox, input(Combobox), clear(Combobox)))
      const before = await placeOf(scene(clear(Combobox)))

      expect(
        Math.abs(before.start - atEnd.end),
        `${before.start} and ${atEnd.end}`,
      ).toBeLessThanOrEqual(1.1)
    },
  )

  it('leaves no extra room before the arrow of a trigger that opens a popup with the input', async () => {
    const gap = async (scene: ReactNode): Promise<number> => {
      clean()
      await open(scene, onElements(stylesheet))
      const range = document.createRange()
      const text = document.createTreeWalker(byTestId('control')!, NodeFilter.SHOW_TEXT).nextNode()!
      range.selectNodeContents(text)
      const words = range.getBoundingClientRect()
      return isRightToLeft() ? words.left - drawn().right : drawn().left - words.right
    }
    const plain = { 'aria-label': 'Fruit', 'data-testid': 'control' }
    const select = await gap(
      h(
        Select.Root,
        { defaultValue: 'Apple' },
        h(Select.Trigger, plain, h(Select.Value), h(Select.Icon, mark(LINES))),
      ),
    )
    const dialog = await gap(
      h(
        Combobox.Root,
        { defaultValue: 'Apple', items: FRUIT },
        h(Combobox.Trigger, plain, h(Combobox.Value), h(Combobox.Icon, mark(LINES))),
      ),
    )

    expect(byTestId('control')!.getAttribute('aria-haspopup')).toBe('dialog')
    expect(Math.abs(dialog - select), `${dialog} and ${select}`).toBeLessThanOrEqual(0.5)
  })
})

const lengthOf = (value: string): number => {
  const probe = document.createElement('div')
  probe.style.cssText = `position: fixed; visibility: hidden; width: ${value}`
  document.body.append(probe)
  const length = px(getComputedStyle(probe).width)
  probe.remove()
  return length
}

const inset = (markWidth: string): number =>
  lengthOf(
    `calc(var(--nave-size-control-sm) - 2 * (var(--nave-spacing-control-md) - var(--nave-border-width-mark) + var(--nave-border-width-sm)) - ${markWidth})`,
  )

const margins = (pseudo: 'i + i' | 'i:first-child'): number[] => {
  const style = getComputedStyle(markIn().querySelector(pseudo)!)
  return [px(style.marginInlineStart), px(style.marginInlineEnd)]
}

describe('AC-base-ui-bridge-60: a field that starts with its input', () => {
  it.each(DIRECTIONS)('keeps the margins of its arrow and of its cross: %s', async (direction) => {
    document.documentElement.dir = direction
    const parts = [input(Combobox), clear(Combobox, { 'data-testid': 'cross', ...LINES })]
    await open(field(Combobox, ...parts, trigger(Combobox)), onElements(stylesheet))

    expect(margins('i:first-child')).toEqual([inset('0.5625rem'), 2])

    const cross = byTestId('cross')!
    const [first, second] = [...cross.querySelectorAll('i')].map((line) => getComputedStyle(line))

    expect(px(first!.marginInlineStart)).toBe(inset('0.6875rem'))
    expect(px(first!.marginInlineEnd)).toBe(-12)
    expect(px(second!.marginInlineEnd)).toBe(-1)
  })

  it.each([
    ['in the InputGroup', (icon: ReactNode) => field(Combobox, input(Combobox), icon)],
    [
      'in a Trigger before the input',
      (icon: ReactNode) =>
        field(Combobox, h(Combobox.Trigger, { 'aria-label': 'Open' }, icon), input(Combobox)),
    ],
  ] as const)("does not move an app's own icon in an Icon %s", async (_, scene) => {
    const own = h('b', { style: { blockSize: 8, display: 'block', inlineSize: 8 } })
    await open(scene(h(Combobox.Icon, mark({ children: own }))))
    const icon = markIn().getBoundingClientRect()
    const child = markIn().querySelector('b')!
    const box = child.getBoundingClientRect()

    expect([box.top - icon.top, box.left - icon.left]).toEqual([0, 0])
    expect(getComputedStyle(child).margin).toBe('0px')
  })
})

/**
The inline margins of the mark's own pseudo-element, under the sheet as it ships.
 */
const drawnMargins = async (scene: ReactNode, pseudo = '::before'): Promise<number[]> => {
  clean()
  await open(scene)
  const style = getComputedStyle(markIn(), pseudo)
  return [px(style.marginInlineStart), px(style.marginInlineEnd)]
}

// The rows above read elements standing in for the pseudo-elements; this reads the real ones.
describe.each(DIRECTIONS)('AC-base-ui-bridge-60: the rules of each layout win, %s', (direction) => {
  beforeEach(() => {
    document.documentElement.dir = direction
  })

  it('on the pseudo-elements themselves', async () => {
    const before = (part: ReactNode): ReactNode => field(Combobox, part, input(Combobox))
    const group = await drawnMargins(field(Combobox, input(Combobox), h(Combobox.Icon, mark())))
    const dialog = await drawnMargins(
      h(
        Combobox.Root,
        { items: FRUIT },
        h(Combobox.Trigger, { 'aria-label': 'Fruit' }, h(Combobox.Icon, mark())),
      ),
    )
    const moved = await drawnMargins(before(trigger(Combobox, mark())))
    const cross = await drawnMargins(before(clear(Combobox, mark())))
    const [, afterEnd] = await drawnMargins(before(clear(Combobox, mark())), '::after')
    const padding = lengthOf(
      'calc(var(--nave-spacing-control-md) - var(--nave-border-width-mark) + var(--nave-border-width-sm))',
    )

    expect(group).toEqual([2, padding + 2])
    expect(dialog).toEqual([2, 2])
    expect(moved).toEqual([2, inset('0.5625rem')])
    expect(cross).toEqual([-1, -12])
    expect(afterEnd).toBe(inset('0.6875rem') - 1)
  })
})

// With no `Select.List`, as Nave places the arrows itself beside one.
const arrows = (extra: Props = {}, popup: Props = {}): ReactNode =>
  h(
    Select.Root,
    { defaultOpen: true, defaultValue: 'a' },
    h(Select.Trigger, { 'aria-label': 'Fruit' }, h(Select.Value)),
    h(
      Select.Portal,
      {},
      h(
        Select.Positioner,
        { alignItemWithTrigger: false },
        h(
          Select.Popup,
          popup,
          h(Select.ScrollUpArrow, { 'data-testid': 'mark', keepMounted: true, ...extra }),
          h(Select.Item, { value: 'a' }, h(Select.ItemText, {}, 'A')),
          h(Select.ScrollDownArrow, { 'data-testid': 'down', keepMounted: true, ...extra }),
        ),
      ),
    ),
  )

const SCROLL_ARROWS = [
  { id: 'mark', name: 'ScrollUpArrow', rotate: '225deg', translate: '0px 2px' },
  { id: 'down', name: 'ScrollDownArrow', rotate: '45deg', translate: '0px -2px' },
] as const

describe.each(SCROLL_ARROWS)('AC-base-ui-bridge-60: Select.$name', ({ id, rotate, translate }) => {
  it('is 24 by 24 when the app gives it no size', async () => {
    await open(arrows())
    const { height, width } = byTestId(id)!.getBoundingClientRect()

    expect([width, height]).toEqual([24, 24])
  })

  it('is as wide as the popup when the app stretches it across', async () => {
    await open(arrows({ className: 'wide' }, { style: { inlineSize: 200 } }))
    undo.push(useSheets('@layer components.consumer { .wide { inset-inline: 0; top: 0 } }'))
    const arrow = byTestId(id)!

    expect(arrow.offsetParent!.clientWidth).toBeGreaterThanOrEqual(200)
    expect(arrow.getBoundingClientRect().width).toBe(arrow.offsetParent!.clientWidth)
  })

  it('draws its arrow in the middle of its box when left empty', async () => {
    await open(arrows())
    const element = byTestId(id)!
    const box = getComputedStyle(element)
    const line = getComputedStyle(element, '::before')

    expect([box.display, box.alignItems, box.justifyContent]).toEqual(['flex', 'center', 'center'])
    expect([line.rotate, line.translate]).toEqual([rotate, translate])
  })

  it('is a plain block with no arrow when the app fills it', async () => {
    await open(arrows({ children: 'more' }))
    const element = byTestId(id)!

    expect(getComputedStyle(element).display).toBe('block')
    expect(getComputedStyle(element, '::before').content).toBe('none')
  })
})

it('AC-base-ui-bridge-60: a ChipRemove the app fills keeps its own end margin', async () => {
  await open(
    h(
      Combobox.Root,
      { defaultValue: ['Apple'], items: FRUIT, multiple: true },
      h(
        Combobox.Chips,
        {},
        h(
          Combobox.Chip,
          {},
          'Apple',
          h(Combobox.ChipRemove, { 'aria-label': 'Remove Apple', 'data-testid': 'mark' }, 'x'),
        ),
      ),
    ),
  )

  expect(getComputedStyle(markIn()).marginInlineEnd).toBe('0px')
})

const picker = (): ReactNode =>
  h(
    Select.Root,
    { defaultValue: 'kg', key: 'unit' },
    h(Select.Trigger, { 'aria-label': 'Unit' }, h(Select.Value)),
  )

describe('AC-base-ui-bridge-60: a combobox that is not the input of the field', () => {
  it('leaves the arrow of a dialog trigger as it is beside another picker in an app group', async () => {
    const margins = await drawnMargins(
      h(
        'div',
        { role: 'group' },
        h(
          Combobox.Root,
          { items: FRUIT },
          h(Combobox.Trigger, { 'aria-label': 'Fruit' }, h(Combobox.Icon, mark())),
        ),
        picker(),
      ),
    )

    expect(margins).toEqual([2, 2])
  })

  it.each([
    ['arrow', trigger],
    ['cross', clear],
  ] as const)(
    'keeps the %s of a button after the input when a Select follows in the field',
    async (_, button) => {
      const alone = await drawnMargins(field(Combobox, input(Combobox), button(Combobox, mark())))
      const followed = await drawnMargins(
        field(Combobox, input(Combobox), button(Combobox, mark()), picker()),
      )

      expect(followed).toEqual(alone)
    },
  )
})
