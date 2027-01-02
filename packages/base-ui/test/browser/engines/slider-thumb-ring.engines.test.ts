/**
 * AC-base-ui-bridge-74: the focus ring around a Slider's thumb is whole where it crosses the track,
 * and neither the track nor a filled part shows between the thumb and the ring. Photographed in
 * each engine, at one and at two device pixels per CSS pixel.
 */
import { afterEach, describe, expect, inject, it } from 'vitest'
import { server } from 'vitest/browser'

import { stylesheet } from '../support/page.ts'
import {
  closeSliders,
  focusThumb,
  openSliders,
  paintedThumb,
  ringProblems,
  type Shape,
  SHAPES,
} from '../support/slider-scene.ts'
import { lengthOf, px, SCHEMES } from '../support/w7-css.ts'
import { withText } from './support/scene.ts'

const A_MINUTE = 60_000

const PAGES = [12, 16, 20, 32].flatMap((root) => SCHEMES.map((scheme) => ({ root, scheme })))

const TRACK = 'var(--nave-border-width-lg)'
const FILL = `calc(${TRACK} + 2 * var(--nave-border-width-sm))`

const HALF_BAR = `calc(${TRACK} / 2 + var(--nave-border-width-sm) + 0.5px)`

/**
The stylesheet with the bar over the ring, where a positioned box is painted without a `z-index`.
 */
const barOverRing = (): string => withText(stylesheet, 'z-index: -1; ', '')

const plain = SHAPES.filter(({ isFilled }) => !isFilled)
const filled = SHAPES.filter(({ isFilled }) => isFilled)

afterEach(closeSliders)

describe('AC-base-ui-bridge-74 covers: R8 (the ring of a focused Slider thumb, photographed)', () => {
  it('photographs at the device pixels per CSS pixel its project names', () => {
    expect(globalThis.devicePixelRatio).toBe(inject('pixelRatio'))
  })

  it.each(PAGES)(
    'is whole on both sides of the thumb, with nothing of the track inside it, at a $root px root in $scheme',
    async ({ root, scheme }) => {
      openSliders(root, scheme)

      expect(await ringProblems()).toEqual([])
    },
    A_MINUTE,
  )

  it(
    'is whole where the thumb has no z-index, as after a click on the thumb in focus',
    async () => {
      openSliders(16, 'light', `${stylesheet}\n[data-thumb] { z-index: auto !important }`)
      const { thumb } = await focusThumb(SHAPES[0]!)

      expect(getComputedStyle(thumb).zIndex).toBe('auto')
      expect(await ringProblems()).toEqual([])
    },
    A_MINUTE,
  )

  it('has a bar 7px thick at a 16px root', async () => {
    openSliders(16, 'light')
    const { thumb } = await focusThumb(SHAPES[0]!)

    expect(px(getComputedStyle(thumb, '::before').height)).toBe(7)
  })

  it.each(SHAPES)(
    'has a bar one pixel thicker than the fill, under the ring: $orientation, $thumbs, filled $isFilled',
    async (shape: Shape) => {
      const isVertical = shape.orientation === 'vertical'
      for (const root of [12, 16, 20, 32]) {
        openSliders(root, 'light')
        const { thumb } = await focusThumb(shape)
        const { height, width, zIndex } = getComputedStyle(thumb, '::before')
        const difference = px(isVertical ? width : height) - lengthOf(FILL)
        expect(zIndex).toBe('-1')
        expect(difference).toBeCloseTo(1, 1)
      }
    },
    A_MINUTE,
  )
})

describe('AC-base-ui-bridge-74: what the photographs can tell apart (controls)', () => {
  it.each(plain)(
    'the bar as thick as the track, over the ring, leaves the thickness of the track unpainted on each side: $orientation, $thumbs',
    async (shape: Shape) => {
      const thinner = barOverRing()
        .replaceAll(`calc(50% - ${HALF_BAR})`, () => `calc(50% - ${TRACK} / 2)`)
        .replaceAll(`calc(2 * ${HALF_BAR})`, () => TRACK)
      expect(thinner).not.toContain('0.5px')
      openSliders(16, 'light', thinner)
      const lines = lengthOf(TRACK) * inject('pixelRatio')
      const { unpainted } = await paintedThumb(shape)

      expect(unpainted).toEqual([lines, lines])
    },
    A_MINUTE,
  )

  it.each(SHAPES)(
    'the same bar without its z-index leaves lines unpainted on each side: $orientation, $thumbs, filled $isFilled',
    async (shape: Shape) => {
      openSliders(16, 'light', barOverRing())
      const { unpainted } = await paintedThumb(shape)

      expect(Math.min(...unpainted)).toBeGreaterThanOrEqual(6 * inject('pixelRatio'))
    },
    A_MINUTE,
  )

  // Firefox places the thumb of an odd size on a whole pixel, so the half pixel shows in the others.
  it.skipIf(server.browser === 'firefox' || inject('pixelRatio') !== 1)(
    'a bar exactly as thick as the fill lets the fill show at a root where the thumb is an odd number of pixels',
    async () => {
      const exact = stylesheet.replaceAll(' + 0.5px)', ')')
      expect(exact).not.toBe(stylesheet)
      const shown: number[] = []
      for (const root of [12, 20]) {
        openSliders(root, 'light', exact)
        for (const shape of filled) {
          const painted = await paintedThumb(shape)
          shown.push(painted.shown)
        }
      }

      expect(Math.max(...shown)).toBeGreaterThan(0)
    },
    A_MINUTE,
  )
})
