/**
 * The arrow and the cross in the parts an app leaves empty, as an engine lays them out, paints them
 * and names them.
 */
/* eslint-disable unicorn/max-nested-calls -- a scene is a tree, written as the nested calls it renders */
import type { ReactNode } from 'react'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { cdp, userEvent } from 'vitest/browser'

import { Autocomplete } from '../../dist/autocomplete/index.js'
import { Combobox } from '../../dist/combobox/index.js'
import { NavigationMenu } from '../../dist/navigation-menu/index.js'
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
import { emulateForcedColors, px, SCHEMES, useScheme } from './support/w7-css.ts'

type Parts = Readonly<Record<string, unknown>>
type Props = Readonly<Record<string, unknown>>

const DIRECTIONS = ['ltr', 'rtl'] as const
const FRUIT = ['Apple', 'Banana']

const mark = (extra: Props = {}): Props => ({ 'data-testid': 'mark', ...extra })
const control = { 'data-testid': 'control', style: { inlineSize: '11rem' } }

const select = (extra?: Props): ReactNode =>
  h(
    Select.Root,
    { defaultValue: 'Apple' },
    h(
      Select.Trigger,
      { 'aria-label': 'Fruit', ...control },
      h(Select.Value),
      h(Select.Icon, mark(extra)),
    ),
  )

const field =
  (parts: Parts, ...children: ReactNode[]) =>
  (): ReactNode =>
    h(
      parts.Root,
      { defaultValue: 'Apple', items: FRUIT },
      h(parts.InputGroup, control, h(parts.Input, { 'aria-label': 'Fruit' }), ...children),
    )

const arrowOf =
  (parts: Parts) =>
  (extra?: Props): ReactNode =>
    field(parts, h(parts.Trigger, { 'aria-label': 'Open' }, h(parts.Icon, mark(extra))))()

const clearOf =
  (parts: Parts) =>
  (extra?: Props): ReactNode =>
    field(parts, h(parts.Clear, mark(extra)))()

const chip = (extra?: Props): ReactNode =>
  h(
    Combobox.Root,
    { defaultValue: ['Apple'], items: FRUIT, multiple: true },
    h(
      Combobox.InputGroup,
      {},
      h(
        Combobox.Chips,
        {},
        h(
          Combobox.Chip,
          { 'data-testid': 'control' },
          'Apple',
          h(Combobox.ChipRemove, { 'aria-label': 'Remove Apple', ...mark(extra) }),
        ),
      ),
    ),
  )

const menu = (extra?: Props): ReactNode =>
  h(
    NavigationMenu.Root,
    {},
    h(
      NavigationMenu.List,
      {},
      h(
        NavigationMenu.Item,
        { value: 'guides' },
        h(
          NavigationMenu.Trigger,
          { 'data-testid': 'control' },
          'Guides',
          h(NavigationMenu.Icon, mark(extra)),
        ),
        h(NavigationMenu.Content, {}, 'Start'),
      ),
    ),
    h(
      NavigationMenu.Portal,
      {},
      h(NavigationMenu.Positioner, {}, h(NavigationMenu.Popup, {}, h(NavigationMenu.Viewport))),
    ),
  )

const ARROWS = [
  { name: 'Select.Icon', scene: select },
  { name: 'Combobox.Icon', scene: arrowOf(Combobox) },
  { name: 'Autocomplete.Icon', scene: arrowOf(Autocomplete) },
  { name: 'NavigationMenu.Icon', scene: menu },
] as const

const CROSSES = [
  { name: 'Combobox.Clear', scene: clearOf(Combobox) },
  { name: 'Autocomplete.Clear', scene: clearOf(Autocomplete) },
  { name: 'Combobox.ChipRemove', scene: chip },
] as const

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

const markIn = (): HTMLElement => byTestId('mark')!

const drawnIn = (pseudo: '::after' | '::before'): CSSStyleDeclaration =>
  getComputedStyle(markIn(), pseudo)

/**
The colours of the lines the mark is made of.
 */
const linesOf = (isCross: boolean): string[] =>
  isCross
    ? [drawnIn('::before').borderTopColor, drawnIn('::after').borderTopColor]
    : [drawnIn('::before').borderRightColor, drawnIn('::before').borderBottomColor]

beforeEach(() => {
  document.documentElement.dir = 'ltr'
})

afterEach(async () => {
  clean()
  document.documentElement.removeAttribute('dir')
  await emulateForcedColors('none')
})

const ALL = [
  ...ARROWS.map((entry) => ({ ...entry, isCross: false })),
  ...CROSSES.map((entry) => ({ ...entry, isCross: true })),
]

describe.each(ALL)('AC-base-ui-bridge-60: an empty $name', ({ isCross, name, scene }) => {
  it.each(SCHEMES)("is drawn in the text's colour in a %s page", async (scheme) => {
    undo.push(useScheme(scheme))
    await open(scene())
    const { color } = getComputedStyle(markIn())

    expect(markIn().textContent).toBe('')
    expect(drawnIn('::before').content).toMatch(/^"x?"$/)
    expect(linesOf(isCross)).toEqual([color, color])
    expect(px(drawnIn('::before').inlineSize)).toBeGreaterThan(0)
  })

  it('stays a line, in the forced colour of the text', async () => {
    await open(scene())
    await emulateForcedColors('active')
    const { color } = getComputedStyle(markIn())
    const { backgroundColor } = drawnIn('::before')

    expect(linesOf(isCross)).toEqual([color, color])
    expect(backgroundColor).toMatch(/^rgba\(.*, 0\)$/)
  })

  it('gives way to what the app puts in it, and can be hidden', async () => {
    await open(scene({ children: h('svg', { height: 16, width: 16 }) }))

    expect([drawnIn('::before').content, drawnIn('::after').content]).toEqual(['none', 'none'])

    clean()
    await open(scene({ className: 'blank' }))
    undo.push(
      useSheets('@layer components.consumer { .blank::before, .blank::after { display: none } }'),
    )

    expect(drawnIn('::before').display, name).toBe('none')
  })
})

/**
The sheet with each mark drawn on two elements in the part, where a test can read their boxes, turned
as they are, in place of the part's own `::before` and `::after`, whose boxes no script can read.
 */
const onElements = (css: string): string =>
  css
    .replaceAll('&:empty::before', '& > i:first-child')
    .replaceAll('&:empty::after', '& > i + i')
    .replaceAll('&:empty{', '&:has(> i){')

const LINES = { children: [h('i', { key: 'before' }), h('i', { key: 'after' })] }

const textStart = (box: HTMLElement): number => {
  const input = box.querySelector('input')
  if (input !== null && !box.contains(document.querySelector('[class*="chip"]'))) {
    const { left, right } = input.getBoundingClientRect()
    const padding = px(getComputedStyle(input).paddingInlineStart)
    const edge = box.getBoundingClientRect()
    return (
      (document.documentElement.dir === 'rtl' ? edge.right - right : left - edge.left) + padding
    )
  }
  const range = document.createRange()
  range.selectNodeContents(document.createTreeWalker(box, NodeFilter.SHOW_TEXT).nextNode() ?? box)
  const [text, edge] = [range.getBoundingClientRect(), box.getBoundingClientRect()]
  return document.documentElement.dir === 'rtl' ? edge.right - text.right : text.left - edge.left
}

/**
How far the drawn mark ends from the edge of its control.
 */
const markEnd = (box: HTMLElement): number => {
  const edge = box.getBoundingClientRect()
  const boxes = [...markIn().querySelectorAll('i')]
    .map((line) => line.getBoundingClientRect())
    .filter(({ width }) => width > 0)
  return document.documentElement.dir === 'rtl'
    ? Math.min(...boxes.map(({ left }) => left)) - edge.left
    : edge.right - Math.max(...boxes.map(({ right }) => right))
}

const gaps = async (scene: ReactNode, sheet = stylesheet): Promise<number[]> => {
  await open(scene, onElements(sheet))
  const box = byTestId('control')!
  return [textStart(box), markEnd(box)]
}

describe.each(ALL)('AC-base-ui-bridge-60: the space after the mark of $name', ({ scene }) => {
  // A letter does not fill its own box, so its ink starts up to a pixel after the text does.
  it.each(DIRECTIONS)('is the space before the text: %s', async (direction) => {
    document.documentElement.dir = direction
    const [before = Number.NaN, after = Number.NaN] = await gaps(scene(LINES))

    expect(after - before, `${before} before, ${after} after`).toBeGreaterThanOrEqual(-0.05)
    expect(after - before, `${before} before, ${after} after`).toBeLessThanOrEqual(1.1)
  })
})

it('AC-base-ui-bridge-60: is not, without the margins that move the arrow of a field (control)', async () => {
  const sheet = stylesheet.replace(/margin-inline: calc\([^;]*0\.5625rem\) 0\.125rem;/, '')

  expect(sheet).not.toBe(stylesheet)

  const [before = Number.NaN, after = Number.NaN] = await gaps(arrowOf(Combobox)(LINES), sheet)

  expect(Math.abs(after - before)).toBeGreaterThan(1.1)
})

describe('AC-base-ui-bridge-60: the arrow of the Navigation Menu', () => {
  it('is drawn on an icon that turns while its item is open', async () => {
    await open(menu())

    expect(getComputedStyle(markIn()).rotate).toBe('none')

    await userEvent.click(byTestId('control')!)
    await settled(() => (byTestId('control')!.ariaExpanded === 'true' ? markIn() : undefined))

    expect(getComputedStyle(markIn()).rotate).toBe('180deg')
    expect(drawnIn('::before').rotate).toBe('45deg')
  })
})

interface AxNode {
  readonly name?: { readonly value?: string }
  readonly role?: { readonly value?: string }
}
interface FrameTree {
  readonly childFrames?: readonly FrameTree[]
  readonly frame: { readonly id: string }
}

const framesOf = ({ childFrames = [], frame }: FrameTree): string[] => [
  frame.id,
  ...childFrames.flatMap((child) => framesOf(child)),
]

/**
The names of the page's buttons, as the browser hands them to a screen reader.
 */
const buttonNames = async (): Promise<string[]> => {
  const session = cdp() as unknown as {
    send: (method: string, params?: Props) => Promise<unknown>
  }
  const { frameTree } = (await session.send('Page.getFrameTree')) as { frameTree: FrameTree }
  const names: string[] = []
  for (const frameId of framesOf(frameTree)) {
    const { nodes } = (await session.send('Accessibility.getFullAXTree', { frameId })) as {
      nodes: AxNode[]
    }
    const buttons = nodes.filter(({ role }) => role?.value === 'button')
    names.push(...buttons.map(({ name }) => name?.value ?? ''))
  }
  return names
}

describe.each([
  { name: 'Combobox.Clear', parts: Combobox },
  { name: 'Autocomplete.Clear', parts: Autocomplete },
])('AC-base-ui-bridge-60: the name of an empty $name', ({ parts }) => {
  it('is the x it has without Nave', async () => {
    await open(clearOf(parts)())

    expect(await buttonNames()).toContain('x')
  })

  it('is the label the app gives it, and nothing more', async () => {
    await open(clearOf(parts)({ 'aria-label': 'Clear the fruit' }))
    const names = await buttonNames()

    expect(names).toContain('Clear the fruit')
    expect(names).not.toContain('x')
  })

  // The second is a name in a page of its own, but not in the flex container an InputGroup is.
  it.each(['""', '"" / "x"'])('is lost when the cross holds %s (control)', async (content) => {
    const sheet = stylesheet.replace(
      'content: "x"; overflow: hidden;',
      () => `content: ${content};`,
    )

    expect(sheet).not.toBe(stylesheet)

    await open(clearOf(parts)(), sheet)

    expect(await buttonNames()).toEqual([''])
  })
})

it('AC-base-ui-bridge-60: keeps the button that removes a chip at 24px or more', async () => {
  await open(chip())
  const { height, width } = markIn().getBoundingClientRect()

  expect(Math.min(height, width)).toBeGreaterThanOrEqual(24)
})
