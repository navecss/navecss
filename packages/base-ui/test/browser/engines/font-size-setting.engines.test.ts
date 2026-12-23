/**
 * AC-scaling-lengths-21: the same lengths when it is the browser's own font size setting that is
 * larger, on a page that gives its root no size.
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { cdp, server } from 'vitest/browser'

import { ringOf } from './support/ring-parts.ts'
import { GAP_ROWS, roomScene, roomsOf } from './support/ring-room.ts'
import {
  atomic,
  closeScenes,
  focusVisibly,
  isSame,
  lengthOf,
  openScene,
  stylesheet,
  tokens,
} from './support/scene.ts'

const SETTING = 24

// Firefox has the setting from its launch options.
beforeAll(async () => {
  if (server.browser !== 'chromium') return
  const session = cdp() as unknown as {
    send: (method: string, params: object) => Promise<unknown>
  }
  await session.send('Page.setFontSizes', { fontSizes: { standard: SETTING } })
})

afterEach(closeScenes)

describe('AC-scaling-lengths-21 covers: R13 (the browser’s own font size setting)', () => {
  it('has a root of 24px that no style sheet asked for', () => {
    expect(document.documentElement.style.fontSize).toBe('')
    expect(getComputedStyle(document.documentElement).fontSize).toBe(`${String(SETTING)}px`)
  })

  it('makes a spacing 1.5 times its size at 16px', () => {
    const rem = /--nave-spacing-content-md:\s*([\d.]+)rem;/.exec(tokens)
    openScene('', [tokens])

    expect(rem).not.toBeNull()
    expect(isSame(lengthOf('var(--nave-spacing-content-md)'), 1.5 * 16 * Number(rem![1]))).toBe(
      true,
    )
  })

  it('draws the ring at least 2px wide and 2px away, and leaves it room in each gap', () => {
    const page = openScene(`<button data-ring class="nave-focus-ring">x</button>${roomScene()}`, [
      tokens,
      atomic,
      stylesheet,
    ])
    focusVisibly(page.find('[data-ring]'))
    const { offset, style, width } = ringOf(page.find('[data-ring]'))

    expect(style).toBe('solid')
    expect(width).toBeGreaterThanOrEqual(2)
    expect(offset).toBeGreaterThanOrEqual(2)
    // The ring grows with the setting too, so a gap is read against the ring this page draws.
    expect(width).toBe(3)
    expect(
      GAP_ROWS.flatMap((row) =>
        roomsOf(page, row).filter(({ room }) => room < width + offset - 0.02),
      ),
    ).toEqual([])
  })
})
