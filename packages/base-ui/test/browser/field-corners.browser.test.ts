/**
 * AC-base-ui-bridge-57: the corners of a field's input follow its box, and are square only between
 * two controls, where a rounded focus ring would run along the box's border.
 */
import type { ReactNode } from 'react'

import { afterEach, describe, expect, it } from 'vitest'

import { requiredCopies } from '../support/registry/browser-injected.ts'
import { loadCopy } from '../support/registry/browser-load.ts'
import {
  type BoxState,
  cornersOf,
  createStage,
  type FieldBox,
  fieldBox,
  fieldInput,
  insetOf,
  type MountedBox,
} from './support/field-boxes.ts'
import { byTestId, el as h, settled } from './support/page.ts'

/**
What a control is rendered as: its default button, a `div` with the `tabindex` Base UI gives it, or a
`div` the consumer made a tab stop.
 */
type Shape = 'button' | 'div' | 'div tab stop'

const SHAPES: Readonly<Record<Shape, Readonly<Record<string, unknown>>>> = {
  button: {},
  div: { nativeButton: false, render: h('div') },
  'div tab stop': { nativeButton: false, render: h('div'), tabIndex: 0 },
}

interface Layout {
  readonly corners: 'are square' | 'follow the box'
  readonly name: FieldBox
  readonly order: readonly string[]
  readonly shapes?: readonly Shape[]
}

const EVERY_SHAPE = Object.keys(SHAPES) as Shape[]

/**
The Number Field's layouts, which its registry copy is read in too.
 */
const NUMBER_LAYOUTS: readonly Layout[] = [
  ...[
    ['Input'],
    ['Decrement', 'Input'],
    ['Input', 'Increment'],
    ['Decrement', 'Input', 'ScrubArea'],
  ].map((order) => ({ corners: 'follow the box', name: 'Number Field', order }) as const),
  { corners: 'are square', name: 'Number Field', order: ['Decrement', 'Input', 'Increment'] },
  ...EVERY_SHAPE.flatMap((before) =>
    EVERY_SHAPE.filter((after) => before !== 'button' || after !== 'button').map(
      (after) =>
        ({
          corners: 'are square',
          name: 'Number Field',
          order: ['Decrement', 'Input', 'Increment'],
          shapes: [before, after],
        }) as const,
    ),
  ),
  ...[
    ['Decrement', 'ScrubArea', 'Input', 'Increment'],
    ['Decrement', 'Input', 'ScrubArea', 'Increment'],
  ].map((order) => ({ corners: 'are square', name: 'Number Field', order }) as const),
  // A button of the consumer's own has no `tabindex`, and is a control all the same, on either side
  // of the input.
  ...[
    ['button', 'Input', 'Increment'],
    ['Decrement', 'Input', 'button'],
  ].map((order) => ({ corners: 'are square', name: 'Number Field', order }) as const),
]

const sameShape = (shape: Shape): readonly Shape[] => [shape, shape]

const LIST_LAYOUTS: readonly Layout[] = [
  ...(['button', 'div'] as const).map(
    (shape) =>
      ({
        corners: 'follow the box',
        name: 'Combobox',
        order: ['Input', 'Clear', 'Trigger'],
        shapes: sameShape(shape),
      }) as const,
  ),
  ...(['button', 'div'] as const).map(
    (shape) =>
      ({
        corners: 'follow the box',
        name: 'Autocomplete',
        order: ['Input', 'Clear'],
        shapes: sameShape(shape),
      }) as const,
  ),
  ...(['Combobox', 'Autocomplete'] as const).flatMap((name) =>
    [
      ['Trigger', 'Input', 'Clear'],
      ['Clear', 'Input', 'Trigger'],
    ].flatMap((order) =>
      EVERY_SHAPE.map(
        (shape) => ({ corners: 'are square', name, order, shapes: sameShape(shape) }) as const,
      ),
    ),
  ),
]

const PASSWORD: Layout = {
  corners: 'follow the box',
  name: 'Password Field',
  order: ['Input', 'Toggle'],
}

/**
A layout as a row of a table, under a title that names its parts, their shapes and its corners.
 */
const titled = (layout: Layout): readonly [string, Layout] => {
  const shapes = layout.shapes ? ` (${layout.shapes.join(', ')})` : ''
  return [
    `${layout.name}: ${layout.order.join(', ')}${shapes}: the corners ${layout.corners}`,
    layout,
  ]
}

const childrenOf =
  ({ order, shapes = [] }: Layout) =>
  (parts: Readonly<Record<string, unknown>>): ReactNode[] => {
    const controls = order.filter((part) => part !== 'Input' && part !== 'ScrubArea')
    return order.map((part) => {
      if (part === 'Input') return fieldInput(parts)
      const shape = SHAPES[shapes[controls.indexOf(part)] ?? 'button']
      const props = { 'aria-label': part, 'data-testid': part, key: part }
      // `button` names no part of the component: it is the element itself.
      return h(
        part === 'button' ? part : parts[part],
        part === 'ScrubArea' ? props : { ...props, ...shape },
        'x',
      )
    })
  }

const ROUND = ':root { --nave-radius-control: 1rem }'

interface Build {
  readonly parts?: Readonly<Record<string, unknown>>
  readonly sheets?: readonly string[]
}

const stage = createStage()

afterEach(stage.close)

const show = (layout: Layout, state: BoxState, { parts, sheets = [] }: Build = {}): MountedBox =>
  stage.show(fieldBox(layout.name, state, childrenOf(layout), parts), [ROUND, ...sheets])

/**
 * The input's corners before and after it takes the focus.
 */
const readCorners = (input: HTMLElement): number[][] => {
  input.blur()
  const unfocused = cornersOf(input)
  input.focus()
  expect(document.activeElement).toBe(input)
  return [unfocused, cornersOf(input)]
}

/**
 * The corners the layout asks for, before and after.
 */
const cornersFor = ({ corners }: Layout, box: HTMLElement): number[][] => {
  const wanted = cornersOf(box).map((radius) =>
    corners === 'are square' ? 0 : radius - insetOf(box),
  )
  return [wanted, wanted]
}

const stateName = (isInvalid: boolean): string => (isInvalid ? 'invalid' : 'at rest')

const VALIDITY = [false, true] as const

describe("AC-base-ui-bridge-57: the input's corners are square only between two controls", () => {
  it.each([...NUMBER_LAYOUTS, PASSWORD, ...LIST_LAYOUTS].map((layout) => titled(layout)))(
    '%s',
    (_title, layout) => {
      for (const isInvalid of VALIDITY) {
        const { box, input } = show(layout, { isInvalid })

        expect(readCorners(input), stateName(isInvalid)).toEqual(cornersFor(layout, box))
      }
    },
  )

  it.each(LIST_LAYOUTS.map((layout) => titled(layout)))(
    'with the popup open, %s',
    async (_title, layout) => {
      for (const isInvalid of VALIDITY) {
        const { box, input } = show(layout, { isInvalid, isOpen: true })
        await settled(() => byTestId('popup'))

        // Base UI adds a hidden element beside the input, which must not count as a control.
        expect(box.querySelectorAll(':scope > span[role="button"]').length).toBeGreaterThan(0)
        expect(readCorners(input), stateName(isInvalid)).toEqual(cornersFor(layout, box))
      }
    },
  )

  it.each(NUMBER_LAYOUTS.map((layout) => titled(layout)))(
    "through the registry's copy, %s",
    async (_title, layout) => {
      const { paint } = requiredCopies()
      const folder = paint.find(({ subpath }) => subpath === 'number-field')?.copyFolder
      expect(folder, 'the registry has a copy of the Number Field').toBeDefined()
      const copy = await loadCopy(folder!, 'number-field')
      const build = { parts: copy.ui as Record<string, unknown>, sheets: [copy.css] }
      for (const isInvalid of VALIDITY) {
        const { box, input } = show(layout, { isInvalid }, build)

        expect(input.className).not.toContain('nave-base-ui-')
        expect(readCorners(input), stateName(isInvalid)).toEqual(cornersFor(layout, box))
      }
    },
  )
})
