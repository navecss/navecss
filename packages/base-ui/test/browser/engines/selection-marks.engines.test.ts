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
  read,
  type Scene,
  stylesheet,
  tokens,
  withText,
} from './support/scene.ts'

afterEach(closeScenes)

const MARK = `<span ${classed('item-indicator')}><svg style="inline-size: 1rem; block-size: 1rem"></svg></span>`
const text = (words: string): string => `<span data-text>${words}</span>`

const LISTS = [
  {
    name: 'a Select, a Listbox or a menu',
    item: classed('item', 'item-highlight', 'selectable-item'),
  },
  {
    name: 'a Combobox',
    item: classed('item', 'item-highlight', 'active-option', 'selectable-option'),
  },
] as const

const DIRECTIONS = ['ltr', 'rtl'] as const

/**
One marked after its text, one marked before it and highlighted, one with no mark, and a plain
item of the same menu.
 */
const listOf = (item: string, direction: string): string =>
  `<div dir="${direction}" ${classed('menu-popup')} style="inline-size: 20rem">
    <div data-item role="menuitemcheckbox" ${item}>${text('A long name')}${MARK}</div>
    <div data-item role="menuitemcheckbox" ${item} data-highlighted>${MARK}${text('B')}</div>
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
    const mark = item.querySelector('svg')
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

describe.each(LISTS)('the marks in $name', ({ item }) => {
  it.each(DIRECTIONS)('share a column before the text, which lines up: %s', (direction) => {
    const page = openScene(listOf(item, direction), [tokens, stylesheet])

    expect(problemsAtRoots(page, problemsIn(page))).toEqual([])
  })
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
