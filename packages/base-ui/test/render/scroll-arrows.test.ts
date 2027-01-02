/**
 * What the stylesheet reads off a Select to place its scroll arrows: the role of the popup and of
 * its list, the side of a popup over its trigger, and whether an arrow shows, is leaving or is only
 * kept.
 */
/* eslint-disable unicorn/max-nested-calls -- a scene is a tree, written as the nested calls it renders */
import { act, type ElementType, createElement as h, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import { overflowingLayout } from '../support/feedback-render.ts'
import { cleanup, render } from '../support/react.ts'
import { recordCarried, recordRelated, unrecordedPairs } from '../support/row-pairs.ts'
import { loadNave } from '../support/sources.ts'
import { flattenRules, readStylesheet } from '../support/stylesheet.ts'
import { SCROLL_ARROW_PAIRS } from '../support/vocabulary-pairs.ts'
import { FLOOR_MINOR, runMinor } from '../support/w6-minors.ts'

type Parts = Readonly<Record<string, ElementType>>

const Select = (await loadNave())('select') as Parts

// Base UI marks an arrow on its way out from 1.6.0 on. Before that a kept one is hidden at once.
const isLeavingMarked = runMinor() !== FLOOR_MINOR

const undo: (() => void)[] = []

/**
 * Gives the window room for a popup over its trigger, which sits in the middle. Base UI puts the
 * popup beside the trigger when there is none, and jsdom has no layout.
 */
const withRoomOverTheTrigger = (): (() => void) => {
  const original = Object.getOwnPropertyDescriptor(Element.prototype, 'getBoundingClientRect')!
  Element.prototype.getBoundingClientRect = () => new DOMRect(300, 300, 200, 30)
  Object.defineProperty(document.documentElement, 'clientHeight', {
    configurable: true,
    value: 800,
  })
  return () => {
    Object.defineProperty(Element.prototype, 'getBoundingClientRect', original)
    Reflect.deleteProperty(document.documentElement, 'clientHeight')
  }
}

/**
An animation that never finishes, which keeps an arrow on its way out for as long as a row reads it.
 */
const withAnimationThatNeverFinishes = (): (() => void) => {
  Object.defineProperty(Element.prototype, 'getAnimations', {
    configurable: true,
    value: () => [{ finished: new Promise<void>(() => {}) }],
  })
  return () => {
    Reflect.deleteProperty(Element.prototype, 'getAnimations')
  }
}

beforeEach(() => {
  undo.push(overflowingLayout(), withRoomOverTheTrigger())
})

afterEach(async () => {
  await cleanup()
  for (const step of undo.toReversed()) step()
  undo.length = 0
})

interface Scene {
  readonly hasGroup?: boolean
  readonly hasHeader?: boolean
  readonly isBeside?: boolean
}

const select = (
  hasList: boolean,
  { hasGroup = false, hasHeader = false, isBeside = false }: Scene = {},
): ReactNode => {
  const one = h(Select.Item!, { value: 'one' }, h(Select.ItemText!, {}, 'One'))
  const item = hasGroup ? h(Select.Group!, {}, h(Select.GroupLabel!, {}, 'Numbers'), one) : one
  return h(
    Select.Root!,
    { open: true, value: 'one' },
    h(Select.Trigger!, {}, h(Select.Value!)),
    h(
      Select.Portal!,
      {},
      h(
        Select.Positioner!,
        isBeside ? { alignItemWithTrigger: false } : {},
        h(
          Select.Popup!,
          // At its greatest height, so that scrolling moves the list and does not make the popup taller.
          { 'data-popup': '', style: { maxHeight: '100px' } },
          hasHeader ? h('div', {}, 'Header') : undefined,
          h(Select.ScrollUpArrow!, { keepMounted: true }),
          hasList ? h(Select.List!, {}, item) : item,
          h(Select.ScrollDownArrow!, { keepMounted: true }),
        ),
      ),
    ),
  )
}

const find = (selector: string): HTMLElement => document.querySelector<HTMLElement>(selector)!

const scrollTo = async (offset: number): Promise<void> => {
  const list = find('[role="listbox"]')
  await act(async () => {
    list.scrollTop = offset
    list.dispatchEvent(new Event('scroll', { bubbles: true }))
    await Promise.resolve()
  })
}

const UP = '[data-direction="up"]'
const DOWN = '[data-direction="down"]'
const shown = (): string[] => [UP, DOWN].filter((arrow) => find(arrow).matches('[data-visible]'))

describe('a Select open over its trigger', () => {
  it('has the arrows and the list right in a popup with role="presentation" and data-side="none"', async () => {
    await render(select(true) as never)
    const popup = find('[data-popup]')

    expect(popup.matches('[role="presentation"][data-side="none"]')).toBe(true)
    recordCarried(popup, 'data-side', 'none')
    // The height it gives itself there, written the way the stylesheet reads it.
    expect(popup.matches('[style^="height: 100%"], [style*=" height: 100%"]')).toBe(true)
    recordCarried(popup, 'style')
    // The list has no side, which tells it from a popup that is a list itself.
    expect(find('[role="listbox"]').dataset.side).toBeUndefined()
    for (const child of [UP, DOWN, '[role="listbox"]']) {
      expect(find(child).parentElement, child).toBe(popup)
    }
    recordRelated(find(UP), popup, 'role', 'presentation')
    recordRelated(popup, find('[role="listbox"]'), 'role', 'listbox')
    recordRelated(popup, find(UP), 'data-direction', 'up')
  })

  it('says which arrows have something to scroll to', async () => {
    await render(select(true) as never)
    await scrollTo(50)
    expect(shown()).toEqual([UP, DOWN])
    recordCarried(find(UP), 'data-visible')
    recordRelated(find('[data-popup]'), find(UP), 'data-visible')

    await scrollTo(400)
    expect(shown()).toEqual([UP])

    await scrollTo(0)
    expect(shown()).toEqual([DOWN])
  })

  it('says that an arrow is leaving, from Base UI 1.6.0 on', async () => {
    undo.push(withAnimationThatNeverFinishes())
    await render(select(true) as never)
    await scrollTo(50)
    await scrollTo(400)

    expect(find(DOWN).matches('[data-visible]')).toBe(false)
    expect(find(DOWN).matches('[data-ending-style]')).toBe(isLeavingMarked)
    recordCarried(find(DOWN), 'data-ending-style')
  })

  it('has no role="presentation" when the popup scrolls itself, with no Select.List', async () => {
    await render(select(false) as never)

    expect(find('[data-popup]').getAttribute('role')).toBe('listbox')
    expect(find('[data-popup]').dataset.side).toBeDefined()
    recordRelated(find(UP), find('[data-popup]'), 'data-side')
  })
})

/**
 * The selectors of the rules the built stylesheet gives the select popup with a declaration that
 * passes.
 */
const selectorsWith = (isFound: (property: string, value: string) => boolean): string[] =>
  flattenRules(readStylesheet())
    .filter(
      ({ owner, rule }) =>
        owner === 'nave-base-ui-select-popup' &&
        rule.nodes.some((node) => node.type === 'decl' && isFound(node.prop, node.value)),
    )
    .flatMap(({ selectors }) => selectors)

/**
 * The popup the stylesheet moves the padding of onto its list: with the list in it, and nothing
 * beside the list but the two arrows. It is read from the built stylesheet, as the selector of the
 * rule that takes the popup's padding away.
 */
const listOnlySelector = (): string => {
  const found = selectorsWith((property, value) => property === 'padding' && value === '0')
  const [selector] = found
  if (selector === undefined || found.length > 1) {
    throw new Error(
      `expected one selector of the select popup to set "padding: 0", found ${String(found.length)}: ${found.join(' | ')}`,
    )
  }
  return selector
}

const LIST_ONLY = listOnlySelector()

/**
The list the stylesheet gives a padding, read from it the same way.
 */
const PADDED_LIST = selectorsWith(
  (property, value) => property === 'padding' && value !== '0',
).join(', ')

describe('AC-base-ui-bridge-62: 8. the parts are where the padding of the list looks for them', () => {
  it.each([false, true])(
    'has nothing in the popup but its list and the arrows, and every item in the list, in a group: %s',
    async (hasGroup) => {
      await render(select(true, { hasGroup }) as never)
      const popup = find('[data-popup]')
      const list = find('[role="listbox"]')
      const items = [...document.querySelectorAll('[role="option"]')]

      expect([...popup.children]).toEqual([find(UP), list, find(DOWN)])
      expect(find('[role="group"]') !== null).toBe(hasGroup)
      expect(items).toHaveLength(1)
      for (const item of items) {
        expect(list.contains(item)).toBe(true)
        recordRelated(popup, item, 'role', 'option')
      }
      expect(popup.matches(LIST_ONLY)).toBe(true)
    },
  )

  it('is told from a popup that also holds a header', async () => {
    await render(select(true, { hasHeader: true }) as never)
    const popup = find('[data-popup]')

    expect(popup.dataset.side).toBe('none')
    expect(find('[role="listbox"]').parentElement).toBe(popup)
    expect(popup.matches(LIST_ONLY)).toBe(false)
  })

  it.each([
    { hasHeader: false, isBeside: false, isPadded: true },
    { hasHeader: true, isBeside: false, isPadded: true },
    { hasHeader: false, isBeside: true, isPadded: true },
    { hasHeader: true, isBeside: true, isPadded: false },
  ])(
    'pads the list: $isPadded, in a popup with a header: $hasHeader, beside its trigger: $isBeside',
    async ({ hasHeader, isBeside, isPadded }) => {
      await render(select(true, { hasHeader, isBeside }) as never)

      expect(find('[data-popup]').dataset.side === 'none').toBe(!isBeside)
      expect(find('[data-popup]').matches(LIST_ONLY)).toBe(!hasHeader)
      expect(find('[role="listbox"]').matches(PADDED_LIST)).toBe(isPadded)
    },
  )
})

it('covers every pair of the scroll arrows', () => {
  expect(unrecordedPairs(SCROLL_ARROW_PAIRS)).toEqual(
    isLeavingMarked ? [] : ['nave-base-ui-scroll-arrow data-ending-style'],
  )
})
