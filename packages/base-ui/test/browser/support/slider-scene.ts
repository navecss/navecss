/**
 * Every shape of Slider on one page (one and two thumbs, in both orientations, with and without a
 * filled part), and the ring of a thumb in focus as the engine painted it.
 */
/* eslint-disable unicorn/max-nested-calls -- a scene is a tree, written as the nested calls it renders */
import type { ReactNode } from 'react'

import { userEvent } from 'vitest/browser'

import { Slider } from '../../../dist/slider/index.js'
import { framesLater } from './frames.ts'
import { byTestId, el as h, mount, stylesheet, tokens, useSheets } from './page.ts'
import { type Photo, photograph } from './photo.ts'
import { px, type Scheme, useScheme } from './w7-css.ts'

const ORIENTATIONS = ['horizontal', 'vertical'] as const

export interface Shape {
  readonly isFilled: boolean
  readonly orientation: (typeof ORIENTATIONS)[number]
  readonly thumbs: 1 | 2
}

export const SHAPES: readonly Shape[] = ORIENTATIONS.flatMap((orientation) =>
  ([1, 2] as const).flatMap((thumbs) =>
    [false, true].map((isFilled) => ({ isFilled, orientation, thumbs })),
  ),
)

const nameOf = ({ isFilled, orientation, thumbs }: Shape): string =>
  `${orientation}, ${String(thumbs)} of ${String(thumbs)}${isFilled ? ', filled' : ''}`

/**
How much thicker than the track a filled part is on each side.
 */
const FILL_HALF = 'calc(var(--nave-border-width-lg) / 2 + var(--nave-border-width-sm))'

/**
 * The page's colours, a length for each Slider, and a filled part: one `sm` border thicker than the
 * track on each side, which is the thickest thing the bar behind the ring has to cover.
 */
const APP = `
  body { margin: 0; background: var(--nave-color-surface-base) }
  @layer components.consumer {
    .frame { box-sizing: border-box; inline-size: 240px; block-size: 240px; padding: 40px }
    .control { &[data-orientation="horizontal"] { inline-size: 160px } &[data-orientation="vertical"] { block-size: 160px } }
    .fill {
      color: var(--nave-color-content-primary);
      margin-block-start: calc(-1 * ${FILL_HALF});
      border-block: ${FILL_HALF} solid currentColor;
      &[data-orientation="vertical"] {
        margin-block-start: 0;
        margin-inline-start: calc(-1 * ${FILL_HALF});
        border-block: none;
        border-inline: ${FILL_HALF} solid currentColor;
      }
    }
  }`

const slider = (shape: Shape): ReactNode => {
  const { isFilled, orientation, thumbs } = shape
  const name = nameOf(shape)
  return h(
    'div',
    { className: 'frame', 'data-testid': name, key: name },
    h(
      Slider.Root,
      { defaultValue: thumbs === 1 ? 50 : [25, 75], orientation },
      h(
        Slider.Control,
        { className: 'control' },
        h(
          Slider.Track,
          { 'data-track': '' },
          isFilled && h(Slider.Indicator, { className: 'fill', 'data-track': '' }),
          ...Array.from({ length: thumbs }, (_, index) =>
            h(Slider.Thumb, {
              'aria-label': `Value ${String(index + 1)}`,
              'data-thumb': '',
              index,
              key: index,
            }),
          ),
        ),
      ),
    ),
  )
}

const opened: (() => void)[] = []

/**
Takes the page down, for a test file's `afterEach`.
 */
export const closeSliders = (): void => {
  for (const close of opened.toReversed()) close()
  opened.length = 0
}

export const openSliders = (root: number, scheme: Scheme, sheet: string = stylesheet): void => {
  closeSliders()
  opened.push(useSheets(tokens, sheet, APP), useScheme(scheme))
  document.documentElement.style.fontSize = `${String(root)}px`
  opened.push(() => {
    document.documentElement.style.removeProperty('font-size')
  })
  const { dispose } = mount(SHAPES.map((shape) => slider(shape)))
  opened.push(dispose)
}

interface FocusedThumb {
  readonly frame: HTMLElement
  readonly offset: number
  readonly thumb: HTMLElement
  readonly width: number
}

/**
 * The last thumb of a Slider, in focus as the keyboard leaves it: a key pressed on its input, and
 * one that takes the value back. A thumb with no ring to read throws, so nothing is read as whole.
 */
export const focusThumb = async (shape: Shape): Promise<FocusedThumb> => {
  const frame = byTestId(nameOf(shape))
  const thumb = [...(frame?.querySelectorAll<HTMLElement>('[data-thumb]') ?? [])].at(-1)
  const input = thumb?.querySelector('input')
  if (!frame || !thumb || !input) throw new Error(`no thumb in the ${nameOf(shape)} Slider`)
  input.focus()
  await userEvent.keyboard('{ArrowRight}{ArrowLeft}')
  await framesLater(2)
  const { outlineOffset, outlineStyle, outlineWidth } = getComputedStyle(thumb)
  const width = px(outlineWidth)
  if (outlineStyle !== 'solid' || !(width >= 2) || !input.matches(':focus-visible')) {
    throw new Error('the thumb in focus has no ring')
  }
  return { frame, offset: px(outlineOffset), thumb, width }
}

const NO_RING = '[data-thumb] { outline-style: none !important }'
const NO_TRACK = '[data-track] { border-color: transparent !important }'

const photographWith = async (frame: HTMLElement, sheet: string): Promise<Photo> => {
  const restore = useSheets(sheet)
  await framesLater(1)
  const photo = await photograph(frame)
  restore()
  await framesLater(1)
  return photo
}

export interface PaintedThumb {
  /**
  The lines along the track where the ring is thinner than it should be, on each side of the thumb.
   */
  readonly cut: readonly [before: number, after: number]
  readonly name: string
  /**
  The pixels from the thumb to the ring's outer edge that show the track or its filled part.
   */
  readonly shown: number
  /**
  Of the cut lines, those with nothing of the ring on them.
   */
  readonly unpainted: readonly [before: number, after: number]
}

/**
How far a channel of a pixel moves, of 255, where something else has been painted.
 */
const CHANGED = 24

const isChanged = (one: Photo, other: Photo, x: number, y: number): boolean => {
  const to = other.colourAt(x, y)
  return one.colourAt(x, y).some((channel, index) => Math.abs(channel - to[index]!) > CHANGED)
}

const integersFrom = (from: number, to: number): number[] =>
  Array.from({ length: Math.max(0, to - from) }, (_, index) => from + index)

/**
 * Reads a thumb's ring where it crosses the track, off three photographs of the same thumb in
 * focus: as it is, without its ring, and without the track and the filled part.
 */
export const paintedThumb = async (shape: Shape): Promise<PaintedThumb> => {
  const { frame, offset, thumb, width } = await focusThumb(shape)
  const ringed = await photograph(frame)
  const ringless = await photographWith(frame, NO_RING)
  const trackless = await photographWith(frame, NO_TRACK)

  const outer = frame.getBoundingClientRect()
  const box = thumb.getBoundingClientRect()
  const scale = ringed.width / outer.width
  const reach = offset + width
  const radius = (box.width / 2) * scale
  const centre = {
    x: (box.left + box.width / 2 - outer.left) * scale,
    y: (box.top + box.height / 2 - outer.top) * scale,
  }
  const isVertical = shape.orientation === 'vertical'
  const [along, across] = isVertical ? [centre.y, centre.x] : [centre.x, centre.y]

  /**
  How much of the ring is on a line along the track, outward from the thumb on one side.
   */
  const paintedOn = (line: number, side: -1 | 1): number => {
    const edge = along + side * radius
    const far = edge + side * (reach + 2) * scale
    const places = integersFrom(Math.floor(Math.min(edge, far)), Math.ceil(Math.max(edge, far)))
    return places.filter((place) =>
      isVertical
        ? isChanged(ringed, ringless, line, place)
        : isChanged(ringed, ringless, place, line),
    ).length
  }
  const thickness = px(
    getComputedStyle(thumb, '::before').getPropertyValue(isVertical ? 'width' : 'height'),
  )
  const half = (thickness / 2 + 2) * scale
  const lines = integersFrom(Math.round(across - half), Math.round(across + half))
  const painted = ([-1, 1] as const).map((side) => lines.map((line) => paintedOn(line, side)))
  const count = (isCounted: (pixels: number) => boolean): readonly [number, number] => [
    painted[0]!.filter((pixels) => isCounted(pixels)).length,
    painted[1]!.filter((pixels) => isCounted(pixels)).length,
  ]

  const limit = radius + reach * scale
  const isInRing = (x: number, y: number): boolean =>
    Math.hypot(x + 0.5 - centre.x, y + 0.5 - centre.y) <= limit
  const shown = integersFrom(Math.floor(centre.y - limit), Math.ceil(centre.y + limit)).flatMap(
    (y) =>
      integersFrom(Math.floor(centre.x - limit), Math.ceil(centre.x + limit)).filter(
        (x) => isInRing(x, y) && isChanged(ringed, trackless, x, y),
      ),
  )
  return {
    cut: count((pixels) => pixels < Math.floor(width * scale)),
    name: nameOf(shape),
    shown: shown.length,
    unpainted: count((pixels) => pixels === 0),
  }
}

/**
What is wrong with the rings of some Sliders, one line each.
 */
export const ringProblems = async (shapes: readonly Shape[] = SHAPES): Promise<string[]> => {
  const problems: string[] = []
  for (const shape of shapes) {
    const { cut, name, shown } = await paintedThumb(shape)
    if (cut.some((lines) => lines > 0))
      problems.push(`${name}: ring cut on ${cut.join(' + ')} lines`)
    if (shown > 0) problems.push(`${name}: ${String(shown)} pixels of the track inside the ring`)
  }
  return problems
}
