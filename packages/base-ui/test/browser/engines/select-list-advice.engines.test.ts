/**
 * The README's advice to put items that can change while a Select is open in a `Select.List`, in
 * each engine: what the advice gives, and what an app gets without it.
 *
 * Without the list, Base UI limits the popup to the height of the box around it, and takes that
 * height away when the items change. When a newer Base UI keeps the popup in the window, the rows
 * without a list fail: take the advice out of the README then, and this file with it.
 */
import { afterEach, describe, expect, it } from 'vitest'

import {
  boxOf,
  closeSelect,
  isPopupInWindow,
  openSelect,
  press,
  setCount,
} from '../support/select-scene.ts'
import { required } from '../support/w7-lists.ts'

afterEach(closeSelect)

/**
Each change, with the edge of the window that a popup with no list leaves by, and the key that then
moves to an item beyond it. Base UI holds the bottom of a list that was long already.
 */
const CHANGES = [
  { edge: 'bottom', from: 2, key: 'End', to: 60 },
  { edge: 'bottom', from: 4, key: 'End', to: 60 },
  { edge: 'top', from: 60, key: 'Home', to: 50 },
] as const

const KEYS = [
  ['ArrowDown', 15],
  ['End', 1],
  ['Home', 1],
] as const

const canPopupScroll = (): boolean => {
  const popup = required('popup')
  return (
    ['auto', 'scroll'].includes(getComputedStyle(popup).overflowY) &&
    popup.scrollHeight > popup.clientHeight
  )
}

const isFocusInWindow = (): boolean => {
  const item = document.activeElement
  if (item?.getAttribute('role') !== 'option') throw new Error('focus is on no item')
  const { bottom, top } = item.getBoundingClientRect()
  return top >= 0 && bottom <= window.innerHeight
}

/**
Opens the Select over its trigger, in the middle of the window, and changes its items.
 */
const changeItems = async (
  { from, to }: (typeof CHANGES)[number],
  hasList: boolean,
): Promise<void> => {
  await openSelect({ count: from, hasArrows: false, hasList })
  expect(required('popup').dataset.side).toBe('none')
  expect(isPopupInWindow()).toBe(true)
  await setCount(to)
}

describe('AC-base-ui-bridge-77: items that change while a Select is open', () => {
  it.each(CHANGES)(
    'keep the popup and the item in focus in the window, in a Select.List, from $from to $to',
    async (change) => {
      await changeItems(change, true)

      expect(isPopupInWindow()).toBe(true)
      expect(canPopupScroll()).toBe(true)
      for (const [key, times] of KEYS) {
        await press(key, times)
        expect(isFocusInWindow(), key).toBe(true)
      }
    },
  )

  it.each(CHANGES)(
    'put the popup and the item $key moves to past the $edge of the window, with no Select.List, from $from to $to (control)',
    async (change) => {
      await changeItems(change, false)

      const { bottom, top } = boxOf('popup')
      const past = { bottom: bottom - window.innerHeight, top: -top }
      expect(past[change.edge]).toBeGreaterThan(0)
      expect(canPopupScroll()).toBe(false)
      await press(change.key)
      expect(isFocusInWindow()).toBe(false)
    },
  )
})
