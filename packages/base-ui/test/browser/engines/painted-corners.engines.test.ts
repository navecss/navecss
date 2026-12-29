/**
 * AC-base-ui-bridge-56: a painted input stays inside its box's rounded border. A browser paints an
 * input when it fills it in, and the paint must not cover the corners of the border around it.
 * Read off a photograph at two device pixels per CSS pixel.
 */
import { afterEach, describe, expect, inject, it } from 'vitest'

import {
  cornersOf,
  createStage,
  FIELD_BOX_NAMES,
  type FieldBox,
  fieldBox,
  fieldInput,
  insetOf,
  lengthOf,
  type MountedBox,
} from '../support/field-boxes.ts'
import { distance, type Photo, photograph } from '../support/photo.ts'

const ROUND = ':root { --nave-radius-control: 1rem }'
const PAINT = '@layer components.consumer { [data-testid="input"] { background: rgb(0, 0, 255) } }'
const SQUARE = '@layer components.nave { .nave-base-ui-number-field-input { border-radius: 0 } }'

/**
The text is hidden: the grey edges of its letters can be the grey of the border.
 */
const NO_TEXT = '@layer overrides { [data-testid="input"] { color: transparent } }'
const STILL = '*, *::before, *::after { transition: none !important; animation: none !important }'

/**
How close to the middle of the top border a pixel's colour is when the border covers it whole.
 */
const FULL = 12

/**
How far a pixel's colour moves when something else has been painted over it.
 */
const CHANGED = 48

const stage = createStage()

afterEach(stage.close)

const show = (name: FieldBox, isInvalid: boolean, ...sheets: readonly string[]): MountedBox =>
  stage.show(
    fieldBox(name, { isInvalid }, (parts) => [fieldInput(parts)]),
    [ROUND, NO_TEXT, STILL, ...sheets],
  )

const pixelsOf = ({ height, width }: Photo): (readonly [number, number])[] =>
  Array.from({ length: height * width }, (_, index) => [index % width, Math.floor(index / width)])

/**
 * The pixels the box's border covered whole before the input was painted, and how many of them the
 * paint changed.
 */
const borderUnder = async (box: HTMLElement): Promise<{ changed: number; full: number }> => {
  const before = await photograph(box)
  stage.addSheet(PAINT)
  const after = await photograph(box)
  const row = Math.floor((lengthOf(box, 'border-top-width') * inject('pixelRatio')) / 2)
  const border = before.colourAt(Math.floor(before.width / 2), row)
  const full = pixelsOf(before).filter(([x, y]) => distance(before.colourAt(x, y), border) <= FULL)
  const changed = full.filter(
    ([x, y]) => distance(before.colourAt(x, y), after.colourAt(x, y)) > CHANGED,
  )
  return { changed: changed.length, full: full.length }
}

const STATES = [
  ['at rest', false],
  ['invalid', true],
] as const

const CASES = FIELD_BOX_NAMES.flatMap((name) =>
  STATES.map(([state, isInvalid]) => ({ isInvalid, name, state })),
)

describe("AC-base-ui-bridge-56: a painted input stays inside its box's rounded border", () => {
  it('photographs at two device pixels per CSS pixel', async () => {
    const { box } = show('Number Field', false)
    const photo = await photograph(box)

    expect(globalThis.devicePixelRatio).toBe(2)
    expect(photo.width).toBe(Math.round(box.getBoundingClientRect().width * 2))
  })

  it.each(FIELD_BOX_NAMES)('%s: the invalid box has the thicker border', (name) => {
    const [rest, invalid] = [false, true].map((isInvalid) =>
      lengthOf(show(name, isInvalid).box, 'border-top-width'),
    )

    expect(invalid).toBeGreaterThan(rest!)
  })

  it.each(CASES)('$name, $state: the paint covers no border pixel', async ({ isInvalid, name }) => {
    const { box } = show(name, isInvalid)
    const { changed, full } = await borderUnder(box)

    expect(full).toBeGreaterThan(box.getBoundingClientRect().width * 2)
    expect(changed).toBe(0)
  })

  it.each(CASES)(
    '$name, $state: the input follows the inside of its box',
    ({ isInvalid, name }) => {
      const { box, input } = show(name, isInvalid)
      const inset = insetOf(box)
      const [outer, inner] = [box, input].map((element) => element.getBoundingClientRect())

      expect(inset).toBeGreaterThan(0)
      expect(cornersOf(input)).toEqual(cornersOf(box).map((radius) => radius - inset))
      expect([
        inner!.left - outer!.left,
        inner!.top - outer!.top,
        outer!.right - inner!.right,
        outer!.bottom - inner!.bottom,
      ]).toEqual([inset, inset, inset, inset])
    },
  )

  it.each(CASES)(
    'control: $name, $state: with square corners the paint covers some of the border',
    async ({ isInvalid, name }) => {
      const { changed } = await borderUnder(show(name, isInvalid, SQUARE).box)

      expect(changed).toBeGreaterThan(0)
    },
  )
})
