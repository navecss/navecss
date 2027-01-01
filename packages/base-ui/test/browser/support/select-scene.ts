/**
 * A Select opened with the keyboard in a 900 by 700px page, over its trigger unless a scene says
 * otherwise, with the built stylesheet or with the six rules of the list's own padding taken out
 * of it.
 */
/* eslint-disable unicorn/max-nested-calls -- a scene is a tree, written as the nested calls it renders */
import { DirectionProvider } from '@base-ui/react/direction-provider'
import { type ReactNode, useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { page, userEvent } from 'vitest/browser'

import { Select } from '../../../dist/select/index.js'
import { framesLater, isReachedWithin, MAX_FRAMES } from './frames.ts'
import { byTestId, el as h, mount, settled, stylesheet, tokens, useSheets } from './page.ts'
import { required } from './w7-lists.ts'

export const DIRECTIONS = ['ltr', 'rtl'] as const

export interface SelectScene {
  /**
  What the app puts in the popup after the list and its arrows.
   */
  readonly after?: ReactNode
  /**
  CSS of the app's, after Nave's.
   */
  readonly app?: string
  readonly areArrowsKept?: boolean
  /**
  What the app puts in the popup before the list and its arrows.
   */
  readonly before?: ReactNode
  /**
  The chosen item, or none.
   */
  readonly chosen?: number | 'none'
  readonly count?: number
  readonly dir?: (typeof DIRECTIONS)[number]
  readonly hasArrows?: boolean
  readonly hasGroups?: boolean
  readonly hasList?: boolean
  readonly isBeside?: boolean
  /**
  Whether an element of the app's stands between the popup and its `Select.List`.
   */
  readonly isListWrapped?: boolean
  readonly isMultiple?: boolean
  /**
  The root font size, in px.
   */
  readonly root?: number
  /**
  Where the trigger's top is, in px from the window's.
   */
  readonly top?: number
}

const DEFAULTS = {
  after: undefined,
  app: '',
  areArrowsKept: false,
  before: undefined,
  chosen: 0,
  count: 60,
  dir: 'ltr',
  hasArrows: true,
  hasGroups: false,
  hasList: true,
  isBeside: false,
  isListWrapped: false,
  isMultiple: false,
  root: 16,
  top: 340,
} satisfies Required<SelectScene>

const OWN_PADDING_RULE =
  /\n\n {4}&(?:\[data-side="none"\] > \[role="listbox"\](?: \[role="option"\])?, &)?:not\(:has\(> :not\(\[role="listbox"\], \[data-direction\]\)\)\)[^{]*\{[^}]*\}/g

/**
 * The built stylesheet without the six rules that give a Select's list its padding. A build
 * that does not hold exactly six is an error, so that no comparison is made with the sheet itself.
 */
export const withoutOwnPadding = (): string => {
  const found = stylesheet.match(OWN_PADDING_RULE)?.length ?? 0
  if (found !== 6) throw new Error(`6 rules to take out of the stylesheet, found ${String(found)}`)
  return stylesheet.replaceAll(OWN_PADDING_RULE, '')
}

const itemOf = (index: number): ReactNode =>
  h(
    Select.Item,
    { 'data-testid': `item-${String(index)}`, key: index, value: `Item ${String(index)}` },
    h(Select.ItemIndicator),
    h(Select.ItemText, { 'data-testid': `text-${String(index)}` }, `Item ${String(index)}`),
  )

const GROUP = 5

const grouped = (items: readonly ReactNode[]): ReactNode[] =>
  Array.from({ length: Math.ceil(items.length / GROUP) }, (_, group) => [
    h(
      Select.Group,
      { key: `group-${String(group)}` },
      // No letter here goes below the line, where the ring of the item under it would be read over it.
      h(Select.GroupLabel, {}, `Set ${String(group)}`),
      ...items.slice(group * GROUP, (group + 1) * GROUP),
    ),
    h(Select.Separator, { key: `separator-${String(group)}` }),
  ]).flat()

const contentOf = (scene: Required<SelectScene>, count: number): ReactNode[] => {
  const items = Array.from({ length: count }, (_, index) => itemOf(index))
  const content = scene.hasGroups ? grouped(items) : items
  if (!scene.hasList) return content
  const list = h(Select.List, { className: 'list', 'data-testid': 'list' }, ...content)
  return [scene.isListWrapped ? h('div', { 'data-testid': 'app' }, list) : list]
}

const valueOf = ({ chosen, isMultiple }: Required<SelectScene>): Record<string, unknown> => {
  if (chosen === 'none') return {}
  const value = `Item ${String(chosen)}`
  return { defaultValue: isMultiple ? [value] : value }
}

const items: { setCount?: (count: number) => void } = {}

const Scene = ({ scene }: { readonly scene: Required<SelectScene> }): ReactNode => {
  const [count, setCount] = useState(scene.count)
  useEffect(() => {
    items.setCount = setCount
  }, [])
  const kept = scene.areArrowsKept ? { keepMounted: true } : {}
  const [up, down] = [
    [Select.ScrollUpArrow, 'up'],
    [Select.ScrollDownArrow, 'down'],
  ].map(([part, id]) => (scene.hasArrows ? h(part, { 'data-testid': id, ...kept }) : undefined))
  return h(
    DirectionProvider,
    { direction: scene.dir },
    h(
      Select.Root,
      { ...valueOf(scene), multiple: scene.isMultiple },
      h(
        Select.Trigger,
        {
          'aria-label': 'Item',
          'data-testid': 'trigger',
          style: { insetBlockStart: scene.top, insetInlineStart: '64px', position: 'fixed' },
        },
        h(Select.Value, { 'data-testid': 'value', placeholder: 'Pick one' }),
        h(Select.Icon),
      ),
      h(
        Select.Portal,
        {},
        h(
          Select.Positioner,
          scene.isBeside ? { alignItemWithTrigger: false } : {},
          h(
            Select.Popup,
            { 'data-testid': 'popup' },
            scene.before,
            up,
            ...contentOf(scene, count),
            down,
            scene.after,
          ),
        ),
      ),
    ),
  )
}

/**
 * The page's own height, so that a photograph of it is one of the window, and no scrollbar over the
 * list: while it shows, one covers the end of an item, ring and all.
 */
const PAGE = `
  body { margin: 0 }
  html { background: #fff; height: 100vh }
  * { scrollbar-width: none }
  *::-webkit-scrollbar { display: none }
`

const undo: (() => void)[] = []

export const closeSelect = (): void => {
  for (const step of undo.toReversed()) step()
  undo.length = 0
  document.documentElement.removeAttribute('dir')
  document.documentElement.style.removeProperty('font-size')
}

const WIDTH = 900
const HEIGHT = 700

const isSized = (): boolean => window.innerWidth === WIDTH && window.innerHeight === HEIGHT

/**
 * Gives the window its size. The engine takes a moment to follow, and a Select opened before it has
 * reads the room it has in the window from before.
 */
const sizePage = async (): Promise<void> => {
  if (isSized()) return
  await page.viewport(WIDTH, HEIGHT)
  if (!(await isReachedWithin(isSized, MAX_FRAMES))) throw new Error('the window kept its size')
  await framesLater(10)
}

/**
 * Closes the Select open before it, and opens this one, with the item in focus that is chosen, or
 * the first.
 */
export const openSelect = async (given: SelectScene, sheet = stylesheet): Promise<void> => {
  closeSelect()
  const scene = { ...DEFAULTS, ...given }
  await sizePage()
  document.documentElement.dir = scene.dir
  document.documentElement.style.fontSize = `${String(scene.root)}px`
  undo.push(useSheets(tokens, sheet, PAGE, scene.app), mount(h(Scene, { scene })).dispose)
  required('trigger').focus()
  await userEvent.keyboard('{ArrowDown}')
  await settled(() => byTestId('popup'), 3)
}

/**
Changes how many items the open Select has.
 */
export const setCount = async (count: number): Promise<void> => {
  flushSync(() => items.setCount?.(count))
  await framesLater(8)
}

/**
Presses a key, and lets the list and its arrows follow.
 */
export const press = async (key: string, times = 1): Promise<void> => {
  for (let count = 0; count < times; count += 1) await userEvent.keyboard(`{${key}}`)
  await framesLater(4)
}

export const boxOf = (id: string): DOMRect => required(id).getBoundingClientRect()

/**
Whether the popup is wholly inside the window.
 */
export const isPopupInWindow = (): boolean => {
  const { bottom, top } = boxOf('popup')
  return top >= 0 && bottom <= window.innerHeight
}
