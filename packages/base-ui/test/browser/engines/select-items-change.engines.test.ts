/**
 * The README's advice to open a Select whose items can change beside its trigger
 * (`alignItemWithTrigger={false}`), in each engine: what the advice gives, and what an app gets
 * over the trigger, with a `Select.List` and without one.
 *
 * Over its trigger the popup leaves the window for one of two reasons. With no list, Base UI limits
 * the popup to the height of the box around it, and takes that height away when the items change.
 * With a list and a trigger low in the window, the limit can be the room above the trigger, while
 * the popup grows downwards.
 *
 * When the controls fail on a newer Base UI, the advice stays, and the README names the versions
 * that have the fault, because this package supports Base UI from 1.3. Take the advice out, with
 * this file and its rows in `test/readme.test.ts`, only when the peer range accepts none of them.
 * Controls that fail one by one are a partial fix.
 */
import { afterEach, describe, expect, it } from 'vitest'

import {
  boxOf,
  closeSelect,
  isPopupInWindow,
  openSelect,
  press,
  type SelectScene,
  setCount,
} from '../support/select-scene.ts'
import { required } from '../support/w7-lists.ts'

afterEach(closeSelect)

const KEYS = [
  ['ArrowDown', 15],
  ['End', 1],
  ['Home', 1],
] as const

/**
The trigger's top: in the middle of the window, and low in it.
 */
const TOPS = [340, 560] as const

const CHANGES = [
  { from: 2, to: 60 },
  { from: 4, to: 6 },
  { from: 4, to: 60 },
  { from: 60, to: 50 },
] as const

const LISTS = [
  { hasList: true, list: 'in a Select.List' },
  { hasList: false, list: 'with no Select.List' },
] as const

const BESIDE = [
  ...TOPS.flatMap((top) =>
    LISTS.flatMap((list) => CHANGES.map((change) => ({ ...list, ...change, chosen: 0, top }))),
  ),
  ...TOPS.flatMap((top) => LISTS.map((list) => ({ ...list, chosen: 45, from: 60, to: 50, top }))),
]

/**
The list height the README gives for scroll arrows beside the trigger.
 */
const ARROW_APP = `[data-testid='list'] {
  overflow-y: auto;
  max-height: min(12rem, calc(var(--available-height) - 1rem));
}`

/**
Over the trigger with no list: the edge of the window the popup leaves by, and the key that then
moves to an item beyond it. Base UI holds the bottom of a list that was long already.
 */
const NO_LIST = [
  { edge: 'bottom', from: 2, key: 'End', to: 60 },
  { edge: 'bottom', from: 4, key: 'End', to: 60 },
  { edge: 'top', from: 60, key: 'Home', to: 50 },
] as const

const LOW_WITH_LIST = [
  { from: 4, to: 6 },
  { from: 4, to: 60 },
] as const

const canScroll = (id: string): boolean => {
  const element = required(id)
  return (
    ['auto', 'scroll'].includes(getComputedStyle(element).overflowY) &&
    element.scrollHeight > element.clientHeight
  )
}

/**
Whether a scroll arrow is rendered: Base UI renders one only while it shows.
 */
const isArrowShown = (): boolean =>
  document.querySelector('[data-testid="up"], [data-testid="down"]') !== null

/**
 * Whether the focused item is inside the window, the popup, and the listbox around it: a list that
 * scrolls clips its items.
 */
const isFocusInView = (): boolean => {
  const item = document.activeElement
  if (item?.getAttribute('role') !== 'option') throw new Error('focus is on no item')
  const { bottom, top } = item.getBoundingClientRect()
  const boxes = [boxOf('popup'), item.closest('[role="listbox"]')!.getBoundingClientRect()]
  const first = Math.max(0, ...boxes.map((box) => box.top))
  const last = Math.min(window.innerHeight, ...boxes.map((box) => box.bottom))
  return top >= first - 0.5 && bottom <= last + 0.5
}

/**
Opens the Select, checks the side its popup is on, and changes its items.
 */
const changeItems = async (
  scene: SelectScene & { readonly from: number; readonly to: number },
): Promise<void> => {
  await openSelect({ hasArrows: false, ...scene, count: scene.from })
  const { side } = required('popup').dataset
  if (scene.isBeside) expect(side).not.toBe('none')
  else expect(side).toBe('none')
  expect(isPopupInWindow()).toBe(true)
  await setCount(scene.to)
}

describe('AC-base-ui-bridge-77: items that change while a Select is open', () => {
  it.each(BESIDE)(
    'beside a trigger at $top, $list, item $chosen chosen, from $from to $to: the popup and the item in focus stay in view',
    async (row) => {
      await changeItems({ ...row, isBeside: true })

      expect(isPopupInWindow()).toBe(true)
      expect(isFocusInView(), 'at once').toBe(true)
      for (const [key, times] of KEYS) {
        await press(key, times)
        expect(isFocusInView(), key).toBe(true)
      }
    },
  )

  it.each(TOPS)(
    'beside a trigger at %i, with scroll arrows and a list that scrolls, from 4 to 60: the popup and the item in focus stay in view',
    async (top) => {
      await changeItems({ app: ARROW_APP, from: 4, hasArrows: true, isBeside: true, to: 60, top })

      expect(canScroll('list')).toBe(true)
      expect(canScroll('popup')).toBe(false)
      expect(isPopupInWindow()).toBe(true)
      // Base UI does not update the arrows when the items change, only once the list scrolls, so
      // they are read after each key.
      for (const key of ['End', 'Home']) {
        await press(key)
        expect(isArrowShown(), key).toBe(true)
        expect(isFocusInView(), key).toBe(true)
      }
    },
  )

  it.each(NO_LIST)(
    'over its trigger, with no Select.List, from $from to $to: the popup and the item $key moves to pass the $edge of the window (control)',
    async (row) => {
      await changeItems({ ...row, hasList: false })

      const { bottom, top } = boxOf('popup')
      const past = { bottom: bottom - window.innerHeight, top: -top }
      expect(past[row.edge]).toBeGreaterThan(0)
      expect(canScroll('popup')).toBe(false)
      await press(row.key)
      expect(isFocusInView()).toBe(false)
    },
  )

  it.each(LOW_WITH_LIST)(
    'over a trigger at 560, in a Select.List, from $from to $to: the popup and the item End moves to pass the bottom of the window (control)',
    async (row) => {
      await changeItems({ ...row, top: 560 })

      const limit = Number(getComputedStyle(required('popup')).maxHeight.replace('px', ''))
      expect(limit).toBeGreaterThan(window.innerHeight - boxOf('popup').top)
      expect(boxOf('popup').bottom).toBeGreaterThan(window.innerHeight)
      await press('End')
      expect(isFocusInView()).toBe(false)
    },
  )
})
