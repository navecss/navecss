/**
 * The arrow and the cross in the parts an app leaves empty, in each engine and at each root font
 * size: how far they are from the edge of their control, and that the text a clear button's cross holds
 * in place of Base UI's `x` takes no room.
 */
import { afterEach, describe, expect, it } from 'vitest'

import {
  classed,
  closeScenes,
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

/**
The sheet with each mark drawn on two elements in the part, whose boxes a test can read, in place of
its `::before` and `::after`.
 */
const onElements = (css: string): string =>
  withText(withText(css, /&:empty::before/g, '& > i:first-child'), /&:empty::after/g, '& > i + i')

const LINES = '<i></i><i></i>'

const CONTROLS = [
  {
    name: 'a Select',
    html: `<button data-control ${classed('select-trigger')}><span data-text>Small</span><span data-mark ${classed('select-icon', 'arrow-mark')}>${LINES}</span></button>`,
  },
  {
    name: 'a Combobox',
    html: `<div data-control ${classed('input-group')}><input ${classed('number-field-input')}><button ${classed('combobox-trigger')}><span data-mark ${classed('select-icon', 'field-arrow-mark')}>${LINES}</span></button></div>`,
  },
  {
    name: 'a Combobox that ends with its clear button',
    html: `<div data-control ${classed('input-group')}><input ${classed('number-field-input')}><button data-mark ${classed('number-field-stepper', 'field-cross-mark')}>${LINES}</button></div>`,
  },
] as const

const problemsIn =
  (page: Scene) =>
  (root: number): string[] => {
    const control = page.find('[data-control]')
    const edge = control.getBoundingClientRect()
    const isRightToLeft = getComputedStyle(control).direction === 'rtl'
    const ends = [...control.querySelectorAll('i')]
      .map((line) => line.getBoundingClientRect())
      .filter(({ width }) => width > 0)
      .map(({ left, right }) => (isRightToLeft ? left - edge.left : edge.right - right))
    const gap = Math.min(...ends) - read(control, 'border-inline-end-width')
    const over = gap - lengthOf('var(--nave-spacing-control-md)')
    // A line is never thinner than 2px, so on a small root its corner reaches a third of a pixel further.
    return over >= -0.35 && over <= (1.1 * root) / 16
      ? []
      : [`the mark is ${String(over)}px off the padding`]
  }

describe.each(CONTROLS)('AC-base-ui-bridge-60: the mark of $name', ({ html }) => {
  it.each(['ltr', 'rtl'])('is as far from the edge as the text: %s', (direction) => {
    const page = openScene(`<div dir="${direction}" style="inline-size: 12rem">${html}</div>`, [
      tokens,
      onElements(stylesheet),
    ])

    expect(problemsAtRoots(page, problemsIn(page))).toEqual([])
  })
})

it('AC-base-ui-bridge-60: fails for a field whose arrow stays in the middle of its button (control)', () => {
  const page = openScene(`<div style="inline-size: 12rem">${CONTROLS[1].html}</div>`, [
    tokens,
    onElements(withText(stylesheet, /margin-inline: calc\([^;]*0\.5625rem\) 0\.125rem;/, '')),
  ])

  expect(problemsAtRoots(page, problemsIn(page), [16])).not.toEqual([])
})

it('AC-base-ui-bridge-60: holds the name of a clear button in its cross, out of sight', () => {
  const page = openScene(
    `<div ${classed('input-group')}><button ${classed('number-field-stepper', 'field-cross-mark')}></button></div>`,
    [tokens, stylesheet],
  )
  const { blockSize, content, overflow } = getComputedStyle(page.find('button'), '::before')

  expect([content, overflow]).toEqual(['"x"', 'hidden'])
  expect(px(blockSize)).toBe(lengthOf('var(--nave-border-width-mark)'))
})
