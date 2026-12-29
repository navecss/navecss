/**
 * The column for the mark of a selected item, in each engine and at each root font size. The mark
 * has no inset, so where it lands is the engine's own reading of an absolutely positioned child of
 * a flex container.
 */
import { afterEach, describe, expect, it } from 'vitest'

import {
  classed,
  closeScenes,
  isSame,
  lengthOf,
  openScene,
  problemsAtRoots,
  px,
  read,
  type Scene,
  stylesheet,
  tokens,
  withText,
} from './support/scene.ts'

afterEach(closeScenes)

const ICON = `<span ${classed('item-indicator')}><svg data-mark style="inline-size: 1rem; block-size: 1rem"></svg></span>`
// What is rendered for an empty indicator: of a selected item, and of a checked menu item.
const LIST_TICK = `<span data-mark data-selected ${classed('item-indicator', 'selected-item-indicator')}></span>`
const TICK = `<span data-mark data-checked ${classed('item-indicator', 'checkbox-item-indicator')}></span>`
const DOT = `<span data-mark data-checked ${classed('item-indicator', 'radio-item-indicator')}></span>`
const text = (words: string): string => `<span data-text>${words}</span>`

const LISTS = [
  {
    name: 'a Select, a Listbox or a menu',
    item: classed('item', 'item-highlight', 'selectable-item'),
    mark: ICON,
  },
  {
    name: 'a Combobox',
    item: classed('item', 'item-highlight', 'active-option', 'selectable-option'),
    mark: ICON,
  },
  {
    name: 'a Select or a Listbox, with the tick Nave draws',
    item: classed('item', 'item-highlight', 'selectable-item'),
    mark: LIST_TICK,
  },
  {
    name: 'a Combobox, with the tick Nave draws',
    item: classed('item', 'item-highlight', 'active-option', 'selectable-option'),
    mark: LIST_TICK,
  },
  {
    name: 'a menu, with the tick Nave draws',
    item: classed('item', 'item-highlight', 'selectable-item'),
    mark: TICK,
  },
  {
    name: 'a menu, with the dot Nave draws',
    item: classed('item', 'item-highlight', 'selectable-item'),
    mark: DOT,
  },
] as const

const DIRECTIONS = ['ltr', 'rtl'] as const

/**
One marked after its text, one marked before it and highlighted, one with no mark, and a plain
item of the same menu.
 */
const listOf = (item: string, direction: string, mark = ICON): string =>
  `<div dir="${direction}" ${classed('menu-popup')} style="inline-size: 20rem">
    <div data-item role="menuitemcheckbox" ${item}>${text('A long name')}${mark}</div>
    <div data-item role="menuitemcheckbox" ${item} data-highlighted>${mark}${text('B')}</div>
    <div data-item role="menuitemcheckbox" ${item}>${text('C')}</div>
    <div data-item role="menuitem" ${classed('item', 'item-highlight')}>${text('Plain')}</div>
  </div>`

/**
How far an element starts from the edge of its item where the text begins.
 */
const startOf = (element: Element, item: Element): number => {
  const [box, edge] = [element.getBoundingClientRect(), item.getBoundingClientRect()]
  return getComputedStyle(item).direction === 'ltr' ? box.left - edge.left : edge.right - box.right
}

const middleOf = (element: Element): number => {
  const { bottom, top } = element.getBoundingClientRect()
  return (top + bottom) / 2
}

const problemsIn = (page: Scene) => (): string[] => {
  const list = page.find('[dir]')
  return [...list.querySelectorAll('[data-item]')].flatMap((item, index) => {
    const edge = read(item, 'padding-inline-start')
    const wanted = edge + lengthOf('var(--nave-size-icon-sm)') + read(item, 'column-gap')
    const start = startOf(item.querySelector('[data-text]')!, item)
    const mark = item.querySelector('[data-mark]')
    return [
      ...(isSame(start, wanted, 0.1) ? [] : [`text ${String(index)} at ${String(start)}`]),
      ...(mark === null || isSame(startOf(mark, item), edge, 0.1)
        ? []
        : [`mark ${String(index)} at ${String(startOf(mark, item))}`]),
      ...(mark === null || isSame(middleOf(mark), middleOf(item), 0.6)
        ? []
        : [`mark ${String(index)} is off the middle of its row`]),
    ]
  })
}

describe.each(LISTS)('the marks in $name', ({ item, mark }) => {
  it.each(DIRECTIONS)('share a column before the text, which lines up: %s', (direction) => {
    const page = openScene(listOf(item, direction, mark), [tokens, stylesheet])

    expect(problemsAtRoots(page, problemsIn(page))).toEqual([])
  })
})

/**
The width and height of what an empty indicator draws, borders included, and its line's colour.
 */
const drawnIn = (mark: Element): Record<string, string> => {
  const { blockSize, borderBottomColor, inlineSize } = getComputedStyle(mark, '::before')
  return { blockSize, color: borderBottomColor, inlineSize }
}

describe('the marks Nave draws', () => {
  it.each([
    { mark: LIST_TICK, name: 'tick of a list', size: { blockSize: '9px', inlineSize: '5px' } },
    { mark: TICK, name: 'tick', size: { blockSize: '9px', inlineSize: '5px' } },
    { mark: DOT, name: 'dot', size: { blockSize: '8px', inlineSize: '8px' } },
  ])('are in the colour of the text, at the size of the $name', ({ mark, size }) => {
    const page = openScene(`<div style="color: rgb(1, 2, 3)">${mark}</div>`, [tokens, stylesheet])

    expect(drawnIn(page.find('[data-mark]'))).toEqual({ ...size, color: 'rgb(1, 2, 3)' })
  })

  it.each([LIST_TICK, TICK, DOT])(
    'give way to an icon, and are not in an unmarked item',
    (mark) => {
      const page = openScene(
        `${mark.replace('></span>', '><svg></svg></span>')}${mark.replace(/ data-(?:checked|selected)/, '')}`,
        [tokens, stylesheet],
      )

      for (const place of [':has(svg)', ':empty']) {
        const drawn = getComputedStyle(page.find(`[data-mark]${place}`), '::before')
        expect(drawn.content, place).toBe('none')
      }
    },
  )
})

/**
Where the tick is and what its two lines are, in a list that reads one way.
 */
const tickIn = (direction: string): Record<string, string> => {
  const page = openScene(listOf(LISTS[2].item, direction, LIST_TICK), [tokens, stylesheet])
  const drawn = getComputedStyle(page.find('[data-mark]'), '::before')
  const { borderBottomWidth, borderLeftWidth, borderRightWidth, borderTopWidth, rotate } = drawn
  page.dispose()
  return { borderBottomWidth, borderLeftWidth, borderRightWidth, borderTopWidth, rotate }
}

it('draws the tick the same way round in a list that reads from the right', () => {
  const drawn = tickIn('ltr')

  expect(drawn).toMatchObject({ borderLeftWidth: '0px', borderTopWidth: '0px', rotate: '45deg' })
  expect(px(drawn.borderRightWidth ?? '')).toBeGreaterThan(0)
  expect(tickIn('rtl')).toEqual(drawn)
})

describe('controls', () => {
  it('fails for a Combobox whose room comes after the text', () => {
    const page = openScene(listOf(LISTS[1].item, 'ltr'), [
      tokens,
      withText(stylesheet, ' order: -1;', ''),
    ])

    expect(problemsAtRoots(page, problemsIn(page), [16])).not.toEqual([])
  })

  it('fails for a mark that stays in the row', () => {
    const page = openScene(listOf(LISTS[0].item, 'ltr'), [
      tokens,
      withText(
        stylesheet,
        '.nave-base-ui-item-indicator { position: absolute;',
        '.nave-base-ui-item-indicator {',
      ),
    ])

    expect(problemsAtRoots(page, problemsIn(page), [16])).not.toEqual([])
  })
})
