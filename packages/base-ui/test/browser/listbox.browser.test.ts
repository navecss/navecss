/**
 * The Listbox's states as an engine paints them: the list's box, the highlight and the focus ring of
 * an item, the ring on the list itself, the disabled look, and both orientations.
 */
/* eslint-disable unicorn/max-nested-calls -- a scene is a tree, written as the nested calls it renders */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'

import { Field } from '../../dist/field/index.js'
import { Input } from '../../dist/input/index.js'
import { ListboxPreview as Listbox } from '../../dist/listbox/index.js'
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

const FRUIT = ['apple', 'banana', 'cherry', 'damson', 'elderberry', 'fig'] as const

const found = async (id: string): Promise<HTMLElement> =>
  (await settled(() => byTestId(id))) as HTMLElement

const boxOf = async (id: string): Promise<DOMRect> => {
  const element = await found(id)
  return element.getBoundingClientRect()
}

const styleOf = (element: Element, names: readonly string[]): Record<string, string> => {
  const style = getComputedStyle(element)
  return Object.fromEntries(names.map((name) => [name, style.getPropertyValue(name)]))
}

const isRinged = (element: Element): boolean => {
  const { outlineStyle, outlineWidth } = getComputedStyle(element)
  return outlineStyle === 'solid' && Number(outlineWidth.replace('px', '')) >= 2
}

describe('the Listbox in a browser', () => {
  let removeSheets: (() => void) | undefined
  let page: Page | undefined

  beforeEach(() => {
    removeSheets = useSheets(tokens, stylesheet)
  })

  afterEach(() => {
    page?.dispose()
    page = undefined
    removeSheets?.()
  })

  const show = async (
    root: Readonly<Record<string, unknown>> = {},
    list: Readonly<Record<string, unknown>> = {},
    fruit: readonly string[] = FRUIT,
  ): Promise<HTMLElement> => {
    page?.dispose()
    page = mount(
      h(
        Listbox.Root,
        { defaultValue: 'apple', ...root },
        h(Listbox.Label, { 'data-testid': 'label' }, 'Fruit'),
        h(
          Listbox.List,
          { 'data-testid': 'list', ...list },
          ...fruit.map((value) =>
            h(
              Listbox.Item,
              { 'data-testid': value, disabled: value === 'cherry', key: value, value },
              value,
            ),
          ),
        ),
      ),
    )
    return found('list')
  }

  it('has the same border and corners as the Input', async () => {
    const names = ['border-top-color', 'border-top-width', 'border-top-left-radius', 'font-size']
    const list = styleOf(await show(), names)
    page?.dispose()
    page = mount(h(Input, { 'aria-label': 'Fruit', 'data-testid': 'input' }))
    expect(list).toEqual(styleOf(await found('input'), names))
  })

  it('reaches the selected item with Tab, fills it and shows a focus ring on it', async () => {
    await show()
    const item = await found('apple')
    const rest = getComputedStyle(item).backgroundColor
    expect(isRinged(item)).toBe(false)
    await userEvent.tab()
    expect(document.activeElement).toBe(item)
    expect(isRinged(item)).toBe(true)
    expect(getComputedStyle(item).backgroundColor).not.toBe(rest)
    await userEvent.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(await found('banana'))
    expect(isRinged(await found('banana'))).toBe(true)
    expect(isRinged(item)).toBe(false)
    expect(getComputedStyle(item).backgroundColor).toBe(rest)
  })

  it('keeps the whole ring of the focused item inside a list that scrolls', async () => {
    const list = await show({}, { style: { blockSize: 96 } })
    expect(list.scrollHeight).toBeGreaterThan(list.clientHeight)
    await userEvent.tab()
    for (const key of ['', '{End}', '{ArrowUp}', '{Home}']) {
      if (key !== '') await userEvent.keyboard(key)
      const item = document.activeElement as HTMLElement
      const { outlineOffset, outlineWidth } = getComputedStyle(item)
      const reach = Number(outlineOffset.replace('px', '')) + Number(outlineWidth.replace('px', ''))
      const [ring, box] = [item.getBoundingClientRect(), list.getBoundingClientRect()]
      const top = box.top + list.clientTop
      expect(ring.top - reach, `top after ${key}`).toBeGreaterThanOrEqual(top - 0.5)
      expect(ring.bottom + reach, `bottom after ${key}`).toBeLessThanOrEqual(
        top + list.clientHeight + 0.5,
      )
    }
  })

  it('shows the ring on an item when the label is clicked', async () => {
    const list = await show()
    await userEvent.click(await found('label'))
    const focused = document.activeElement
    expect(focused).not.toBe(list)
    expect(list.contains(focused)).toBe(true)
    expect(isRinged(focused!)).toBe(true)
    expect(isRinged(list)).toBe(false)
  })

  it('shows the ring on the list itself when the label is clicked and it has no item', async () => {
    const list = await show({}, {}, [])
    expect(isRinged(list)).toBe(false)
    await userEvent.click(await found('label'))
    expect(document.activeElement).toBe(list)
    expect(isRinged(list)).toBe(true)
  })

  it('dims a disabled item, and every item and the border of a disabled list', async () => {
    const list = await show()
    const names = ['border-top-color']
    const [border, colour] = [styleOf(list, names), getComputedStyle(await found('apple')).color]
    const dimmed = getComputedStyle(await found('cherry')).color
    expect(dimmed).not.toBe(colour)
    const disabled = await show({ disabled: true })
    expect(styleOf(disabled, names)).not.toEqual(border)
    for (const value of FRUIT) {
      expect(getComputedStyle(await found(value)).color).toBe(dimmed)
    }
  })

  it('has the space of a field between its label and the list', async () => {
    const list = await show()
    const label = await found('label')
    const gap = list.getBoundingClientRect().top - label.getBoundingClientRect().bottom
    page?.dispose()
    page = mount(
      h(
        Field.Root,
        {},
        h(Field.Label, { 'data-testid': 'label' }, 'Fruit'),
        h(Input, { 'data-testid': 'input' }),
      ),
    )
    const [name, input] = [await boxOf('label'), await boxOf('input')]
    expect(gap).toBeGreaterThan(0)
    expect(gap).toBe(input.top - name.bottom)
  })

  describe.each(['ltr', 'rtl'])('in a page that reads %s', (dir) => {
    const startOf = (node: Node, list: HTMLElement): number => {
      const range = document.createRange()
      range.selectNode(node)
      const [box, edge] = [range.getBoundingClientRect(), list.getBoundingClientRect()]
      return Math.round(dir === 'ltr' ? box.left - edge.left : edge.right - box.right)
    }

    it('lines up the indicators before the text, and the text whether or not it is selected', async () => {
      page?.dispose()
      const icon = h('svg', { height: 16, viewBox: '0 0 16 16', width: 16 })
      const mark = h(Listbox.ItemIndicator, {}, icon)
      page = mount(
        h(
          'div',
          { dir },
          h(
            Listbox.Root,
            { defaultValue: ['a', 'b'], multiple: true },
            h(
              Listbox.List,
              { 'data-testid': 'list' },
              h(Listbox.Item, { 'data-testid': 'after', value: 'a' }, 'A long name', mark),
              h(Listbox.Item, { 'data-testid': 'before', value: 'b' }, mark, 'B'),
              h(Listbox.Item, { 'data-testid': 'bare', value: 'c' }, 'C', mark),
            ),
          ),
        ),
      )
      const list = await found('list')
      const items = [await found('after'), await found('before'), await found('bare')]
      const texts = items.map((item) =>
        startOf(
          [...item.childNodes].find((node) => node.nodeType === Node.TEXT_NODE)!,
          list,
        ),
      )
      const icons = items.slice(0, 2).map((item) => startOf(item.querySelector('svg')!, list))
      expect(new Set(texts).size, `text at ${texts.join(', ')}`).toBe(1)
      expect(new Set(icons).size, `icons at ${icons.join(', ')}`).toBe(1)
      expect(texts[0]! - icons[0]!).toBeGreaterThan(16)
    })
  })

  it('keeps the mark on its item as the list scrolls, and its room beside a long word', async () => {
    page?.dispose()
    const icon = h('svg', { height: 16, viewBox: '0 0 16 16', width: 16 })
    const names = ['Supercalifragilisticexpialidociouswordwithnobreak', ...FRUIT]
    page = mount(
      h(
        Listbox.Root,
        { defaultValue: [...names], multiple: true },
        h(
          Listbox.List,
          { 'data-testid': 'list', style: { blockSize: 96, inlineSize: 200 } },
          ...names.map((name) =>
            h(
              Listbox.Item,
              { 'data-testid': name, key: name, value: name },
              h(Listbox.ItemIndicator, { 'data-testid': `mark-${name}` }, icon),
              name,
            ),
          ),
        ),
      ),
    )
    const list = await found('list')
    const [item, mark] = [await found('fig'), await found('mark-fig')]
    const offset = (): number => mark.getBoundingClientRect().top - item.getBoundingClientRect().top
    const before = offset()
    list.scrollTop = list.scrollHeight
    expect(list.scrollTop).toBeGreaterThan(0)
    expect(offset()).toBe(before)
    for (const name of [names[0]!, 'fig']) {
      const row = await found(name)
      const { width } = await boxOf(`mark-${name}`)
      expect(width, name).toBe(16)
      expect(getComputedStyle(row, '::before').width, name).toBe('16px')
    }
  })

  it('keeps its height when an item with an icon is selected', async () => {
    page?.dispose()
    const icon = h('svg', { height: 16, viewBox: '0 0 16 16', width: 16 })
    page = mount(
      h(
        Listbox.Root,
        { multiple: true },
        h(
          Listbox.List,
          { 'data-testid': 'list' },
          h(
            Listbox.Item,
            { 'data-testid': 'item', value: 'a' },
            'A',
            h(Listbox.ItemIndicator, {}, icon),
          ),
        ),
      ),
    )
    const [list, item] = [await found('list'), await found('item')]
    const height = list.getBoundingClientRect().height
    await userEvent.click(item)
    await settled(() => item.querySelector('svg') ?? undefined)
    expect(list.getBoundingClientRect().height).toBe(height)
  })

  it('stacks its items, and lays them in a row when it is horizontal', async () => {
    await show()
    const stacked = { first: await boxOf('apple'), second: await boxOf('banana') }
    expect(stacked.second.top).toBeGreaterThanOrEqual(stacked.first.bottom)
    await show({ orientation: 'horizontal' })
    const row = { first: await boxOf('apple'), second: await boxOf('banana') }
    expect(row.second.top).toBe(row.first.top)
    expect(row.second.left).toBeGreaterThanOrEqual(row.first.right)
  })

  it('keeps the items of a horizontal list on one line, and scrolls sideways', async () => {
    const names = Array.from({ length: 12 }, (_, index) => `passion fruit ${index}`)
    const list = await show({ orientation: 'horizontal' }, { style: { inlineSize: 240 } }, names)
    for (const name of names) {
      const item = await found(name)
      const range = document.createRange()
      range.selectNodeContents(item)
      const tops = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)))
      expect(tops.size, name).toBe(1)
    }
    expect(list.scrollWidth).toBeGreaterThan(list.clientWidth)
  })
})
