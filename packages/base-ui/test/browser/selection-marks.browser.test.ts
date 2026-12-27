/**
 * The marks of selected and checked items as an engine lays them out: one column before the text in
 * the Select, the Combobox and the menus, with the text of every item lined up.
 */
/* eslint-disable unicorn/max-nested-calls -- a scene is a tree, written as the nested calls it renders */
import type { ReactNode } from 'react'

import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import { Autocomplete } from '../../dist/autocomplete/index.js'
import { Combobox } from '../../dist/combobox/index.js'
import { ContextMenu } from '../../dist/context-menu/index.js'
import { Menu } from '../../dist/menu/index.js'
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

describe('the marks of selected items in a browser', () => {
  let removeSheets: (() => void) | undefined
  let page: Page | undefined

  beforeEach(() => {
    removeSheets = useSheets(tokens, stylesheet)
  })

  afterEach(() => {
    page?.dispose()
    page = undefined
    document.documentElement.removeAttribute('dir')
    removeSheets?.()
  })

  const open = async (name: string, scene: () => ReactNode): Promise<void> => {
    page = mount(h('div', { style: { padding: 48 } }, scene()))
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

  it('leaves the text where it is when an item is checked', async () => {
    await open('Menu', menu(Menu, ...mixed(Menu)))
    const item = byTestId('bare')!
    const before = textStarts(MIXED)
    await userEvent.click(item)
    await settled(() => item.querySelector('svg') ?? undefined)

    expect(textStarts(MIXED)).toEqual(before)
  })
})
