/**
 * AC-scaling-lengths-06 and 23: the popup arrows and the dialog's room as the root font size
 * changes.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { page as window_ } from 'vitest/browser'

import { DIALOG_INSET } from '../../support/ring-forms.ts'
import {
  classed,
  classRules,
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

/**
The side of the arrow that sits over the popup's edge, for each side the popup can be on.
 */
const ARROWS = [
  ['arrow', 'top', 'bottom'],
  ['arrow', 'bottom', 'top'],
  ['arrow', 'left', 'right'],
  ['arrow', 'right', 'left'],
  ['arrow-inline', 'inline-start', 'inset-inline-end'],
  ['arrow-inline', 'inline-end', 'inset-inline-start'],
] as const

const DIRECTIONS = ['ltr', 'rtl'] as const

const arrowScene = (): string =>
  DIRECTIONS.map(
    (direction) =>
      `<div dir="${direction}" style="position: relative; width: 200px; height: 200px">${ARROWS.map(([name, side]) => `<div data-arrow="${direction} ${side}" ${classed(name)} data-side="${side}"></div>`).join('')}</div>`,
  ).join('')

const arrowProblems =
  (page: Scene) =>
  (root: number): string[] =>
    DIRECTIONS.flatMap((direction) =>
      ARROWS.flatMap(([, side, edge]) => {
        const arrow = page.find(`[data-arrow="${direction} ${side}"]`)
        const size = root / 2
        const found = [read(arrow, 'inline-size'), read(arrow, 'block-size'), read(arrow, edge)]
        const wanted = [size, size, -size / 2]
        return found.every((length, index) => isSame(length, wanted[index]!))
          ? []
          : [`${direction} ${side} arrow is ${found.join(' ')}`]
      }),
    )

describe('AC-scaling-lengths-06 covers: R5 (popup arrows scale)', () => {
  it('keeps every arrow half the root size, half of it over the edge', () => {
    const page = openScene(arrowScene(), [tokens, stylesheet])

    expect(problemsAtRoots(page, arrowProblems(page))).toEqual([])
  })

  it.each([
    ['size', 'inline-size: 0.5rem', 'inline-size: 8px'],
    ['offset', 'bottom: -0.25rem', 'bottom: -4px'],
  ])('control: one %s in px fails at a 32px root', (_, from, to) => {
    const page = openScene(arrowScene(), [tokens, withText(stylesheet, from, to)])

    expect(problemsAtRoots(page, arrowProblems(page), [32])).not.toEqual([])
  })
})

const POPUPS = ['dialog', 'alertdialog'] as const

const dialogScene = (): string =>
  POPUPS.map(
    (role) =>
      `<div role="${role}" ${classed('dialog-popup')}><p style="margin: 0">One short line.</p></div>`,
  ).join('')

interface Dialog {
  readonly content: number
  readonly insets: readonly number[]
  readonly paddings: readonly number[]
  readonly scrollPaddings: readonly number[]
}

const SIDES = ['top', 'right', 'bottom', 'left'] as const

const dialogOf = (page: Scene, role: string): Dialog => {
  const popup = page.find(`[role="${role}"]`)
  const { left, right } = popup.getBoundingClientRect()
  return {
    content: popup.firstElementChild!.getBoundingClientRect().width,
    insets: [left, globalThis.innerWidth - right],
    paddings: SIDES.map((side) => read(popup, `padding-${side}`)),
    scrollPaddings: SIDES.map((side) => read(popup, `scroll-padding-${side}`)),
  }
}

const WIDE = `.nave-base-ui-dialog-popup { inline-size: 200vw !important }`
const HEIGHT = 700
const CONTENT_LG = 'var(--nave-spacing-content-lg)'

describe.each(POPUPS)('AC-scaling-lengths-23 covers: R15 (the room in a %s)', (role) => {
  const at = async (
    width: number,
    root: number,
    sheets: readonly string[],
  ): Promise<Dialog & { readonly token: number }> => {
    await window_.viewport(width, HEIGHT)
    const page = openScene(dialogScene(), [tokens, ...sheets])
    page.setRoot(root)
    return { ...dialogOf(page, role), token: lengthOf(CONTENT_LG) }
  }

  it.each([
    [320, 220],
    [375, 275],
  ])('keeps 24px of padding and inset in a %ipx window at a 32px root', async (width, content) => {
    const dialog = await at(width, 32, [stylesheet])

    expect(dialog.paddings).toEqual([24, 24, 24, 24])
    expect(dialog.insets).toEqual([24, 24])
    expect(dialog.content).toBe(content)
    expect(dialog.scrollPaddings).toEqual(SIDES.map(() => dialog.token))
  })

  it('takes 6% of a 768px window, and the token in a 1280px one, at a 32px root', async () => {
    const tablet = await at(768, 32, [stylesheet, WIDE])
    expect(
      [...tablet.paddings, ...tablet.insets].filter((side) => !isSame(side, 46.08, 0.05)),
    ).toEqual([])
    expect(tablet.scrollPaddings).toEqual(SIDES.map(() => tablet.token))
    closeScenes()

    const desktop = await at(1280, 32, [stylesheet, WIDE])
    expect(desktop.token).toBe(48)
    expect(new Set([...desktop.paddings, ...desktop.insets, ...desktop.scrollPaddings])).toEqual(
      new Set([48]),
    )
  })

  it.each([320, 375, 768, 1280])('is the token everywhere at a 16px root, %ipx', async (width) => {
    const { insets, paddings, scrollPaddings, token } = await at(width, 16, [stylesheet, WIDE])

    expect(token).toBe(24)
    expect(new Set([...insets, ...paddings, ...scrollPaddings])).toEqual(new Set([token]))
  })

  it('control: with the plain token the content is 124px wide in a 320px window', async () => {
    const plain = withText(stylesheet, new RegExp(RegExp.escape(DIALOG_INSET), 'g'), CONTENT_LG)

    const { content } = await at(320, 32, [plain])

    expect(content).toBe(124)
  })

  it('control: a scroll padding that follows the padding is not the token', async () => {
    const following = withText(
      stylesheet,
      `scroll-padding: ${CONTENT_LG}`,
      `scroll-padding: ${DIALOG_INSET}`,
    )
    const { scrollPaddings, token } = await at(320, 32, [following])

    expect(scrollPaddings).not.toEqual(SIDES.map(() => token))
  })
})

describe('AC-scaling-lengths-23 covers: R15 (no other class has it)', () => {
  it('writes the inset on the dialog popup alone, and never as its scroll padding', () => {
    const rules = classRules(stylesheet)
    const holders = rules.filter(({ style }) => style.cssText.includes('max(24px, 6vw)'))
    const [dialog] = holders

    expect(holders.map(({ name }) => name)).toEqual(['dialog-popup'])
    expect(dialog!.style.getPropertyValue('scroll-padding').trim()).toBe(CONTENT_LG)
  })
})
