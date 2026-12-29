/**
 * The marks of selected and checked items as an engine lays them out: one column before the text in
 * the Select, the Combobox and the menus, with the text of every item lined up.
 */
/* eslint-disable unicorn/max-nested-calls -- a scene is a tree, written as the nested calls it renders */
import type { ReactNode } from 'react'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { page as browserPage, userEvent } from 'vitest/browser'

import { Autocomplete } from '../../dist/autocomplete/index.js'
import { Combobox } from '../../dist/combobox/index.js'
import { ContextMenu } from '../../dist/context-menu/index.js'
import { ListboxPreview as Listbox } from '../../dist/listbox/index.js'
import { Menu } from '../../dist/menu/index.js'
import { Select } from '../../dist/select/index.js'
import readme from '../../README.md?raw'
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
import { SCHEMES, useScheme } from './support/w7-css.ts'

const icon = (): ReactNode => h('svg', { height: 16, viewBox: '0 0 16 16', width: 16 })

type Parts = Readonly<Record<string, unknown>>

const popupOf = (parts: Parts, ...children: ReactNode[]): ReactNode =>
  h(
    parts.Portal,
    {},
    h(parts.Positioner, {}, h(parts.Popup, { 'data-testid': 'popup' }, ...children)),
  )

/**
Three items: one marked after its text, one marked before it, and one with no mark to show.
 */
const threeItems = (
  item: (id: string, ...children: ReactNode[]) => ReactNode,
  mark: ReactNode,
): ReactNode[] => [
  item('after', 'A long name', mark),
  item('before', mark, 'B'),
  item('bare', 'C', mark),
]

const select = (): ReactNode =>
  h(
    Select.Root,
    { defaultValue: ['after', 'before'], multiple: true },
    h(Select.Trigger, { 'data-testid': 'trigger' }, h(Select.Value)),
    popupOf(
      Select,
      h(
        Select.List,
        {},
        ...threeItems(
          (id, ...children) =>
            h(
              Select.Item,
              { 'data-testid': id, key: id, value: id },
              ...children.map((child) =>
                typeof child === 'string' ? h(Select.ItemText, { key: 'text' }, child) : child,
              ),
            ),
          h(Select.ItemIndicator, { key: 'mark' }, icon()),
        ),
      ),
    ),
  )

const combobox = (): ReactNode =>
  h(
    Combobox.Root,
    { defaultValue: ['after', 'before'], multiple: true },
    h(Combobox.Trigger, { 'data-testid': 'trigger' }, 'Open'),
    popupOf(
      Combobox,
      h(Combobox.Input, { 'aria-label': 'Fruit' }),
      h(
        Combobox.List,
        {},
        ...threeItems(
          (id, ...children) =>
            h(Combobox.Item, { 'data-testid': id, key: id, value: id }, ...children),
          h(Combobox.ItemIndicator, { key: 'mark' }, icon()),
        ),
      ),
    ),
  )

const plainItems = (parts: Parts): ReactNode[] => [
  h(parts.Item, { 'data-testid': 'item', key: 'item' }, 'Item'),
  h(parts.LinkItem, { 'data-testid': 'link', href: '#', key: 'link' }, 'Link'),
  h(
    parts.SubmenuRoot,
    { key: 'submenu' },
    h(parts.SubmenuTrigger, { 'data-testid': 'submenu' }, 'More'),
  ),
]

const checkboxItems = (parts: Parts): ReactNode[] =>
  threeItems(
    (id, ...children) =>
      h(
        parts.CheckboxItem,
        { 'data-testid': id, defaultChecked: id !== 'bare', key: id },
        ...children,
      ),
    h(parts.CheckboxItemIndicator, { key: 'mark' }, icon()),
  )

const radioItems = (parts: Parts): ReactNode =>
  h(
    parts.RadioGroup,
    { defaultValue: 'radio', key: 'radios' },
    ...['radio', 'radio-bare'].map((id) =>
      h(
        parts.RadioItem,
        { 'data-testid': id, key: id, value: id },
        id,
        h(parts.RadioItemIndicator, {}, icon()),
      ),
    ),
  )

/**
Checked and unchecked items of each kind, whose indicators hold nothing, kept mounted or not, and
a checked one of each kind whose indicator holds an icon. Every item and indicator takes the class
the README's CSS names.
 */
const markedItem = (
  parts: { readonly indicator: unknown; readonly item: unknown },
  id: string,
  { content, ...extra }: { readonly content?: ReactNode; readonly defaultChecked?: boolean } = {},
): ReactNode =>
  h(
    parts.item,
    { className: 'item', 'data-testid': id, key: id, value: id, ...extra },
    h(
      parts.indicator,
      {
        className: 'indicator',
        'data-testid': `mark-${id}`,
        keepMounted: id.endsWith('-kept'),
      },
      // An `undefined` child is not the same as none: it takes the place of the wrapper's default.
      ...(content === undefined ? [] : [content]),
    ),
    id,
  )

const CHECKBOXES = ['tick-on', 'tick-on-kept', 'tick-off', 'tick-off-kept'] as const

const RADIOS = [
  ['dot-on-kept', 'dot-off-kept'],
  ['dot-on', 'dot-off'],
] as const

const emptyMarks = (parts: Parts): ReactNode[] => {
  const checkbox = { indicator: parts.CheckboxItemIndicator, item: parts.CheckboxItem }
  const radio = { indicator: parts.RadioItemIndicator, item: parts.RadioItem }
  const group = (value: string, ...items: ReactNode[]): ReactNode =>
    h(parts.RadioGroup, { defaultValue: value, key: value }, ...items)
  return [
    ...CHECKBOXES.map((id) => markedItem(checkbox, id, { defaultChecked: id.includes('-on') })),
    markedItem(checkbox, 'tick-own', { content: icon(), defaultChecked: true }),
    ...RADIOS.map(([on, off]) => group(on, markedItem(radio, on), markedItem(radio, off))),
    group('dot-own', markedItem(radio, 'dot-own', { content: icon() })),
  ]
}

const DRAWN = ['tick-on', 'tick-on-kept', 'dot-on', 'dot-on-kept']
const BLANK = ['tick-off-kept', 'dot-off-kept', 'tick-own', 'dot-own']
const ABSENT = ['tick-off', 'dot-off']

const menu =
  (parts: Parts, ...items: ReactNode[]) =>
  (): ReactNode =>
    h(
      parts.Root,
      {},
      h(parts.Trigger, { 'data-testid': 'trigger' }, 'Open'),
      popupOf(parts, ...items),
    )

const mixed = (parts: Parts): ReactNode[] => [
  ...plainItems(parts),
  ...checkboxItems(parts),
  radioItems(parts),
]

const THREE = ['after', 'before', 'bare']
const PLAIN = ['item', 'link', 'submenu']
const MIXED = [...PLAIN, ...THREE, 'radio', 'radio-bare']

const lists = [
  { ids: THREE, name: 'Select', scene: select },
  { ids: THREE, name: 'Combobox', scene: combobox },
  { ids: MIXED, name: 'Menu', scene: menu(Menu, ...mixed(Menu)) },
  { ids: MIXED, name: 'Context Menu', scene: menu(ContextMenu, ...mixed(ContextMenu)) },
] as const

const textIn = (item: HTMLElement): Node => {
  const text = document.createTreeWalker(item, NodeFilter.SHOW_TEXT).nextNode()
  if (text === null) throw new Error('the item has no text')
  return text
}

const boxOf = (node: Node): DOMRect => {
  const range = document.createRange()
  range.selectNode(node)
  return range.getBoundingClientRect()
}

/**
How far a node starts from the edge of its item where the text begins.
 */
const startOf = (node: Node, item: HTMLElement): number => {
  const [box, edge] = [boxOf(node), item.getBoundingClientRect()]
  const isRightToLeft = getComputedStyle(item).direction === 'rtl'
  return Math.round(isRightToLeft ? edge.right - box.right : box.left - edge.left)
}

const paddingOf = (item: HTMLElement): number =>
  Math.round(Number(getComputedStyle(item).paddingInlineStart.replace('px', '')))

const textStarts = (ids: readonly string[]): number[] =>
  ids.map((id) => startOf(textIn(byTestId(id)!), byTestId(id)!))

/**
Selected and unselected items whose indicators hold nothing, kept mounted or not, and a selected one
whose indicator holds an icon, in each list that takes one or several values.
 */
const TICKS = [...CHECKBOXES, 'tick-own'] as const
const TICKED = TICKS.filter((id) => !id.includes('-off'))

const emptyTicks = (parts: Parts): ReactNode[] =>
  TICKS.map((id) =>
    markedItem(
      { indicator: parts.ItemIndicator, item: parts.Item },
      id,
      id === 'tick-own' ? { content: icon() } : {},
    ),
  )

const several = { defaultValue: TICKED, multiple: true }

const tickLists = [
  {
    name: 'Select',
    scene: () =>
      h(
        Select.Root,
        several,
        h(Select.Trigger, { 'data-testid': 'trigger' }, h(Select.Value)),
        popupOf(Select, h(Select.List, {}, ...emptyTicks(Select))),
      ),
  },
  {
    name: 'Combobox',
    scene: () =>
      h(
        Combobox.Root,
        several,
        h(Combobox.Trigger, { 'data-testid': 'trigger' }, 'Open'),
        popupOf(
          Combobox,
          h(Combobox.Input, { 'aria-label': 'Fruit' }),
          h(Combobox.List, {}, ...emptyTicks(Combobox)),
        ),
      ),
  },
  {
    name: 'Listbox',
    scene: () =>
      h(Listbox.Root, several, h(Listbox.List, { 'aria-label': 'Fruit' }, ...emptyTicks(Listbox))),
  },
] as const

/**
The CSS the README gives under "Selected items", as printed there.
 */
const readmeOptOut = (): string => {
  const css = /## Selected items[\s\S]*?```css\n([\s\S]*?)```/u.exec(readme)?.[1]
  if (css === undefined) throw new Error('the README has no CSS under "Selected items"')
  return css
}

/**
One item that is selected or checked, `on`, and one that is not, `off`, for each kind of list. Each
item's indicator is written after its text and takes what `indicator` gives it.
 */
type Indicator = (id: string) => Readonly<Record<string, unknown>>

const ON_OFF = ['on', 'off'] as const

const listItems = (
  parts: Parts,
  className: string,
  indicator: Indicator,
  text: (id: string) => ReactNode = (id) => id,
): ReactNode[] =>
  ON_OFF.map((id) =>
    h(
      parts.Item,
      { className, 'data-testid': id, key: id, value: id },
      text(id),
      h(parts.ItemIndicator, indicator(id), 'Selected'),
    ),
  )

const selectWith = (indicator: Indicator) => (): ReactNode =>
  h(
    Select.Root,
    { defaultValue: 'on' },
    h(Select.Trigger, { 'data-testid': 'trigger' }, h(Select.Value)),
    popupOf(
      Select,
      h(
        Select.List,
        {},
        ...listItems(Select, 'item', indicator, (id) => h(Select.ItemText, {}, id)),
      ),
    ),
  )

const comboboxWith = (indicator: Indicator) => (): ReactNode =>
  h(
    Combobox.Root,
    { defaultValue: 'on' },
    h(Combobox.Trigger, { 'data-testid': 'trigger' }, 'Open'),
    popupOf(
      Combobox,
      h(Combobox.Input, { 'aria-label': 'Fruit' }),
      h(Combobox.List, {}, ...listItems(Combobox, 'combobox-item', indicator)),
    ),
  )

const listboxWith = (indicator: Indicator) => (): ReactNode =>
  h(
    Listbox.Root,
    { defaultValue: 'on' },
    h(Listbox.List, { 'aria-label': 'Fruit' }, ...listItems(Listbox, 'item', indicator)),
  )

const menuWith = (parts: Parts, indicator: Indicator): (() => ReactNode) =>
  menu(
    parts,
    h(parts.Item, { className: 'item', 'data-testid': 'plain', key: 'plain' }, 'plain'),
    ...ON_OFF.map((id) =>
      h(
        parts.CheckboxItem,
        { className: 'item', 'data-testid': id, defaultChecked: id === 'on', key: id },
        id,
        h(parts.CheckboxItemIndicator, indicator(id), 'Selected'),
      ),
    ),
    h(
      parts.RadioGroup,
      { defaultValue: 'radio-on', key: 'radios' },
      ...ON_OFF.map((id) =>
        h(
          parts.RadioItem,
          { className: 'item', 'data-testid': `radio-${id}`, key: id, value: `radio-${id}` },
          `radio-${id}`,
          h(parts.RadioItemIndicator, indicator(`radio-${id}`), 'Selected'),
        ),
      ),
    ),
  )

const onOffLists = [
  { ids: ON_OFF, name: 'Select', scene: selectWith },
  { ids: ON_OFF, name: 'Combobox', scene: comboboxWith },
  { ids: ON_OFF, name: 'Listbox', scene: listboxWith },
  {
    ids: ['on', 'off', 'radio-on', 'radio-off'],
    name: 'Menu',
    scene: (indicator: Indicator) => menuWith(Menu, indicator),
  },
  {
    ids: ['on', 'off', 'radio-on', 'radio-off'],
    name: 'Context Menu',
    scene: (indicator: Indicator) => menuWith(ContextMenu, indicator),
  },
] as const

const markOf = (id: string): HTMLElement => byTestId(`mark-${id}`)!

const isSeen = (id: string): boolean => markOf(id).checkVisibility({ visibilityProperty: true })

/**
An item's background and the ring's colour, both of the consumer, and what the README says to give a
focused item so that a background after it does not cover its ring.
 */
const RING_SHEET = `@layer components.consumer {
  [data-testid="on"] { background: rgb(255, 0, 0) }
  [data-testid="plain"]:focus-visible { outline-color: rgb(0, 0, 255) }
}`

const RING_REMEDY = `@layer components.consumer {
  .lifted:focus-visible { position: relative; z-index: 1 }
}`

/**
How many rows of pixels hold the ring above and below an item, down its middle, in a photograph of
its popup.
 */
const ringRows = async (item: HTMLElement): Promise<{ above: number; below: number }> => {
  const popup = byTestId('popup')!
  const photograph = await browserPage.screenshot({ element: popup, save: false })
  const response = await fetch(`data:image/png;base64,${photograph}`)
  const bitmap = await createImageBitmap(await response.blob())
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
  const context = canvas.getContext('2d')!
  context.drawImage(bitmap, 0, 0)
  const [frame, box] = [popup.getBoundingClientRect(), item.getBoundingClientRect()]
  const scale = bitmap.width / frame.width
  const column = Math.round((box.left + box.width / 2 - frame.left) * scale)
  const count = (from: number, to: number): number => {
    const top = Math.round((from - frame.top) * scale)
    const height = Math.round((to - from) * scale)
    const { data } = context.getImageData(column, top, 1, height)
    return Array.from({ length: height }, (_, row) => data.slice(row * 4, row * 4 + 3)).filter(
      ([red, green, blue]) => blue! > 200 && red! < 60 && green! < 60,
    ).length
  }
  return { above: count(box.top - 8, box.top), below: count(box.bottom, box.bottom + 8) }
}

/**
What Nave draws in an item's indicator: the `content` of its `::before`, or that it has none.
 */
const drawnIn = (id: string): string => {
  const mark = byTestId(`mark-${id}`)
  return mark === undefined ? 'no indicator' : getComputedStyle(mark, '::before').content
}

const expectDrawnMarks = (drawn = DRAWN, blank = BLANK, absent = ABSENT): void => {
  for (const id of drawn) expect([drawnIn(id), isSeen(id)], id).toEqual(['""', true])
  for (const id of blank) expect(drawnIn(id), id).toBe('none')
  for (const id of absent) expect(drawnIn(id), id).toBe('no indicator')
}

describe('the marks of selected items in a browser', () => {
  let removeSheets: (() => void) | undefined
  let page: Page | undefined
  let restoreScheme: (() => void) | undefined

  beforeEach(() => {
    removeSheets = useSheets(tokens, stylesheet)
  })

  afterEach(() => {
    page?.dispose()
    page = undefined
    document.documentElement.removeAttribute('dir')
    restoreScheme?.()
    restoreScheme = undefined
    removeSheets?.()
  })

  const open = async (name: string, scene: () => ReactNode): Promise<void> => {
    page = mount(h('div', { style: { padding: 48 } }, scene()))
    if (name === 'Listbox') {
      await settled(() => page?.container.querySelector('[role="option"]') ?? undefined)
      return
    }
    const trigger = byTestId('trigger')!
    await userEvent.click(trigger, { button: name === 'Context Menu' ? 'right' : 'left' })
    await settled(() => byTestId('popup'))
  }

  describe.each(['ltr', 'rtl'])('in a page that reads %s', (dir) => {
    it.each(lists)(
      'lines up the marks before the text, and the text of every item: $name',
      async ({ ids, name, scene }) => {
        document.documentElement.dir = dir
        await open(name, scene)
        const items = ids.map((id) => byTestId(id)!)
        const texts = textStarts(ids)
        const marked = items.filter((item) => item.querySelector('svg') !== null)
        const marks = marked.map((item) => startOf(item.querySelector('svg')!, item))

        expect(marked).toHaveLength(ids === THREE ? 2 : 3)
        expect(new Set(texts).size, `text at ${texts.join(', ')}`).toBe(1)
        expect(new Set(marks), `marks at ${marks.join(', ')}`).toEqual(
          new Set([paddingOf(items[0]!)]),
        )
        expect(texts[0]! - marks[0]!).toBeGreaterThan(16)
        expect(new Set(items.map((item) => item.getBoundingClientRect().height)).size).toBe(1)
      },
    )
  })

  it.each([
    { ids: PLAIN, name: 'Menu', scene: menu(Menu, ...plainItems(Menu)) },
    { ids: PLAIN, name: 'Context Menu', scene: menu(ContextMenu, ...plainItems(ContextMenu)) },
  ])('keeps no room in a menu with plain items only: $name', async ({ ids, name, scene }) => {
    await open(name, scene)

    expect(new Set(textStarts(ids))).toEqual(new Set([paddingOf(byTestId('item')!)]))
  })

  it.each([
    { name: 'Menu', parts: Menu },
    { name: 'Context Menu', parts: ContextMenu },
  ])('keeps the room beside a radio group alone: $name', async ({ name, parts }) => {
    await open(name, menu(parts, ...plainItems(parts), radioItems(parts)))

    expect(new Set(textStarts([...PLAIN, 'radio', 'radio-bare'])).size).toBe(1)
  })

  it.each(onOffLists)(
    'hides a kept indicator on an item that is not selected: $name',
    async ({ ids, name, scene }) => {
      await open(
        name,
        scene((id) => ({ 'data-testid': `mark-${id}`, keepMounted: true })),
      )

      for (const id of ids) {
        expect(isSeen(id), id).toBe(!id.endsWith('off'))
      }
    },
  )

  it.each(onOffLists)(
    'keeps an indicator the consumer hides with `hidden` unseen: $name',
    async ({ ids, name, scene }) => {
      await open(
        name,
        scene((id) => ({
          'data-testid': `mark-${id}`,
          keepMounted: true,
          render: h('span', { hidden: id.endsWith('off') }),
        })),
      )

      const unmarked = ids.filter((item) => item.endsWith('off'))
      for (const id of unmarked) {
        expect(markOf(id).hidden, id).toBe(true)
        expect(isSeen(id), id).toBe(false)
      }
    },
  )

  it.each(onOffLists)(
    'gives an item back with the CSS the README prints, a wide indicator included: $name',
    async ({ ids, name, scene }) => {
      const removeOwn = useSheets(readmeOptOut())
      try {
        await open(
          name,
          scene((id) => ({ className: 'indicator', 'data-testid': `mark-${id}` })),
        )
        const items = name.endsWith('Menu') ? ['plain', ...ids] : ids

        for (const id of items) {
          expect(textStarts([id]), id).toEqual([paddingOf(byTestId(id)!)])
        }
        const marked = ids.filter((item) => !item.endsWith('off'))
        for (const id of marked) {
          const [mark, item] = [markOf(id), byTestId(id)!.getBoundingClientRect()]
          const box = mark.getBoundingClientRect()

          expect(box.left, id).toBeGreaterThanOrEqual(boxOf(textIn(byTestId(id)!)).right)
          expect(mark.scrollWidth, id).toBeLessThanOrEqual(Math.ceil(box.width))
          expect(box.width, id).toBeGreaterThan(16)
          expect(box.left, id).toBeGreaterThanOrEqual(item.left)
          expect(box.right, id).toBeLessThanOrEqual(item.right)
        }
      } finally {
        removeOwn()
      }
    },
  )

  it.each([
    { className: '', isWhole: false, name: 'as it is' },
    { className: 'lifted', isWhole: true, name: 'with the README remedy' },
  ])(
    'keeps the whole focus ring of an item above one with a background: $name',
    async ({ className, isWhole }) => {
      const removeOwn = useSheets(RING_SHEET, RING_REMEDY)
      try {
        await open(
          'Menu',
          menu(
            Menu,
            h(Menu.Item, { className, 'data-testid': 'plain', key: 'plain' }, 'Plain'),
            h(Menu.CheckboxItem, { 'data-testid': 'on', defaultChecked: true, key: 'on' }, 'On'),
          ),
        )
        await userEvent.keyboard('{ArrowDown}')
        const item = byTestId('plain')!
        await settled(() => (item.matches(':focus-visible') ? item : undefined))
        const { above, below } = await ringRows(item)

        expect(above).toBeGreaterThan(0)
        expect(below === above, `${above} rows above, ${below} below`).toBe(isWhole)
      } finally {
        removeOwn()
      }
    },
  )

  it.each([
    { keepMounted: false, name: 'Menu', parts: Menu },
    { keepMounted: true, name: 'Menu', parts: Menu },
    { keepMounted: false, name: 'Context Menu', parts: ContextMenu },
    { keepMounted: true, name: 'Context Menu', parts: ContextMenu },
  ])(
    'lets a mark that is leaving be seen until it has gone: $name, kept $keepMounted',
    async ({ keepMounted, name, parts }) => {
      const removeOwn = useSheets(
        `@layer components.consumer { .mark { transition: opacity 10s } .mark[data-ending-style] { opacity: 0 } }`,
      )
      try {
        await open(
          name,
          menu(
            parts,
            h(
              parts.CheckboxItem,
              { 'data-testid': 'on', defaultChecked: true, key: 'on' },
              h(parts.CheckboxItemIndicator, {
                className: 'mark',
                'data-testid': 'mark-on',
                keepMounted,
              }),
              'On',
            ),
          ),
        )
        await userEvent.click(byTestId('on')!)
        await settled(() =>
          markOf('on').dataset.endingStyle === undefined ? undefined : markOf('on'),
        )

        expect(isSeen('on')).toBe(true)
      } finally {
        removeOwn()
      }
    },
  )

  it.each([
    { keepMounted: false, name: 'Menu', parts: Menu },
    { keepMounted: true, name: 'Menu', parts: Menu },
    { keepMounted: false, name: 'Context Menu', parts: ContextMenu },
    { keepMounted: true, name: 'Context Menu', parts: ContextMenu },
  ])(
    'takes the tick it draws away at once on uncheck: $name, kept $keepMounted',
    async ({ keepMounted, name, parts }) => {
      const removeOwn = useSheets(
        `@layer components.consumer { .mark { transition: opacity 10s } .mark[data-ending-style] { opacity: 0 } }`,
      )
      try {
        await open(
          name,
          menu(
            parts,
            h(
              parts.CheckboxItem,
              { 'data-testid': 'on', defaultChecked: true, key: 'on' },
              h(parts.CheckboxItemIndicator, {
                className: 'mark',
                'data-testid': 'mark-on',
                keepMounted,
              }),
              'On',
            ),
          ),
        )
        expect(drawnIn('on')).toBe('""')
        await userEvent.click(byTestId('on')!)
        await settled(() =>
          markOf('on').dataset.endingStyle === undefined ? undefined : markOf('on'),
        )

        expect(drawnIn('on')).toBe('none')
      } finally {
        removeOwn()
      }
    },
  )

  it.each(tickLists)(
    "takes a list's own tick away at once on deselect, its indicator kept: $name",
    async ({ name, scene }) => {
      const removeOwn = useSheets(
        `@layer components.consumer { .indicator { transition: opacity 10s } .indicator[data-ending-style] { opacity: 0 } }`,
      )
      try {
        await open(name, scene)
        expect(drawnIn('tick-on-kept')).toBe('""')
        await userEvent.click(byTestId('tick-on-kept')!)
        const mark = markOf('tick-on-kept')
        await settled(() => (mark.dataset.endingStyle === undefined ? undefined : mark))

        expect(drawnIn('tick-on-kept')).toBe('none')
      } finally {
        removeOwn()
      }
    },
  )

  it('keeps no room in an Autocomplete, whose items have no indicator', async () => {
    await open('Autocomplete', () =>
      h(
        Autocomplete.Root,
        {},
        h(Autocomplete.Trigger, { 'data-testid': 'trigger' }, 'Open'),
        popupOf(
          Autocomplete,
          h(Autocomplete.Input, { 'aria-label': 'Fruit' }),
          h(
            Autocomplete.List,
            {},
            h(Autocomplete.Item, { 'data-testid': 'item', value: 'a' }, 'A'),
          ),
        ),
      ),
    )

    expect(textStarts(['item'])).toEqual([paddingOf(byTestId('item')!)])
  })

  it.each([
    { name: 'Select', pseudo: '::before', scene: select },
    { name: 'Combobox', pseudo: '::after', scene: combobox },
  ])('gives the room back to a class of the consumer: $name', async ({ name, pseudo, scene }) => {
    const removeOwn = useSheets(
      `@layer components.consumer { [role='option']${pseudo} { display: none } }`,
    )
    try {
      await open(name, scene)

      expect(new Set(textStarts(THREE))).toEqual(new Set([paddingOf(byTestId('bare')!)]))
    } finally {
      removeOwn()
    }
  })

  const MENUS = [
    { name: 'Menu', parts: Menu },
    { name: 'Context Menu', parts: ContextMenu },
  ] as const

  it.each(MENUS)(
    'draws a mark in the empty indicator of a checked item: $name',
    async ({ name, parts }) => {
      await open(name, menu(parts, ...emptyMarks(parts)))

      expectDrawnMarks()
      expect(new Set(textStarts([...DRAWN, ...BLANK, ...ABSENT])).size).toBe(1)

      await userEvent.click(byTestId('tick-off-kept')!)
      await settled(() =>
        drawnIn('tick-off-kept') === '""' ? byTestId('tick-off-kept') : undefined,
      )
    },
  )

  it.each(MENUS)(
    'still draws it, inside its item, with the CSS the README prints: $name',
    async ({ name, parts }) => {
      const removeOwn = useSheets(readmeOptOut())
      try {
        await open(name, menu(parts, ...emptyMarks(parts)))

        expectDrawnMarks()
        for (const id of DRAWN) {
          const mark = markOf(id).getBoundingClientRect()
          const item = byTestId(id)!.getBoundingClientRect()

          expect(Math.min(mark.width, mark.height), id).toBeGreaterThan(0)
          expect(mark.left, id).toBeGreaterThanOrEqual(item.left)
          expect(mark.right, id).toBeLessThanOrEqual(item.right)
          expect(mark.top, id).toBeGreaterThanOrEqual(item.top)
          expect(mark.bottom, id).toBeLessThanOrEqual(item.bottom)
        }
      } finally {
        removeOwn()
      }
    },
  )

  describe.each(SCHEMES)('AC-base-ui-bridge-58: in a %s page', (scheme) => {
    it.each(tickLists.flatMap((list) => ['ltr', 'rtl'].map((dir) => ({ ...list, dir }))))(
      "draws a tick in the empty indicator of a selected item, in the text's colour: $name, $dir",
      async ({ dir, name, scene }) => {
        document.documentElement.dir = dir
        restoreScheme = useScheme(scheme)
        await open(name, scene)

        expectDrawnMarks(['tick-on', 'tick-on-kept'], ['tick-off-kept', 'tick-own'], ['tick-off'])
        expect(new Set(textStarts(TICKS)).size).toBe(1)
        for (const id of ['tick-on', 'tick-on-kept']) {
          const item = byTestId(id)!
          const { borderBottomColor, borderRightColor } = getComputedStyle(markOf(id), '::before')
          const { color } = getComputedStyle(item)

          expect(markOf(id).textContent, id).toBe('')
          expect([borderBottomColor, borderRightColor], id).toEqual([color, color])
          expect(startOf(markOf(id), item), id).toBe(paddingOf(item))
        }

        await userEvent.click(byTestId('tick-off-kept')!)
        await settled(() =>
          drawnIn('tick-off-kept') === '""' ? byTestId('tick-off-kept') : undefined,
        )
      },
    )
  })

  it('leaves the text where it is when an item is checked', async () => {
    await open('Menu', menu(Menu, ...mixed(Menu)))
    const item = byTestId('bare')!
    const before = textStarts(MIXED)
    await userEvent.click(item)
    await settled(() => item.querySelector('svg') ?? undefined)

    expect(textStarts(MIXED)).toEqual(before)
  })
})
