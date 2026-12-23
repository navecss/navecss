/**
 * Reading the parts that draw the focus ring themselves, and the ring they have to match.
 */
import { classed, focusVisibly, lengthOf, px, read, type Scene } from './scene.ts'

export interface Ring {
  readonly offset: number
  readonly style: string
  readonly width: number
}

/**
The ring an element shows when it, or the control inside it, has the focus.
 */
export const ringOf = (element: Element): Ring => {
  const computed = getComputedStyle(element)
  return {
    offset: px(computed.outlineOffset),
    style: computed.outlineStyle,
    width: px(computed.outlineWidth),
  }
}

export interface PartClasses {
  readonly option: string
  readonly thumb: string
}

export const PACKAGE_PARTS: PartClasses = {
  option: classed('item', 'active-option'),
  thumb: classed('slider-thumb'),
}

/**
 * A highlighted option and a Slider thumb in each orientation. The thumb is positioned by Base UI
 * and holds a visually hidden range input, which takes the focus.
 */
export const partsScene = ({ option, thumb }: PartClasses): string => `
  <div style="margin: 40px; width: 200px">
    <div data-part="option" ${option} data-highlighted>x</div>
    ${['horizontal', 'vertical']
      .map(
        (orientation) =>
          `<div style="position: relative; height: 80px"><div data-part="${orientation}" ${thumb} data-orientation="${orientation}" style="position: absolute; left: 60px; top: 20px"><input type="range" style="position: absolute; inset: 0; clip-path: inset(50%)"></div></div>`,
      )
      .join('')}
  </div>`

const SIDES = ['top', 'right', 'bottom', 'left'] as const

export interface Band {
  readonly gaps: readonly number[]
  readonly styles: readonly string[]
  readonly widths: readonly number[]
}

/**
The band around the highlighted option: each side's width, and the space left between the two.
 */
export const bandOf = (scene: Scene): Band => {
  const option = scene.find('[data-part="option"]')
  const computed = getComputedStyle(option, '::before')
  const widths = SIDES.map((side) => read(option, `border-${side}-width`, '::before'))
  return {
    gaps: SIDES.map((side, index) => -read(option, side, '::before') - widths[index]!),
    styles: SIDES.map((side) => computed.getPropertyValue(`border-${side}-style`)),
    widths,
  }
}

export interface Thumb {
  /**
  How far the bar reaches past each end of the thumb.
   */
  readonly reach: readonly number[]
  readonly ring: Ring
}

export const thumbOf = (scene: Scene, orientation: 'horizontal' | 'vertical'): Thumb => {
  const thumb = scene.find(`[data-part="${orientation}"]`)
  focusVisibly(thumb.querySelector('input')!)
  const ends =
    orientation === 'horizontal' ? (['left', 'right'] as const) : (['top', 'bottom'] as const)
  return { reach: ends.map((end) => -read(thumb, end, '::before')), ring: ringOf(thumb) }
}

export const ORIENTATIONS = ['horizontal', 'vertical'] as const

/**
 * What is wrong with the band, the ring and the bar at any ring width a consumer may give: a band
 * on all four sides clear of the option, a ring of its own, and a bar that reaches the ring's
 * outer edge.
 */
export const partProblems = (scene: Scene): string[] => {
  const problems: string[] = []
  const { gaps, styles, widths } = bandOf(scene)
  if (styles.some((style) => style !== 'solid')) problems.push(`band is ${styles.join(' ')}`)
  if (widths.some((width) => !(width >= 2))) problems.push(`band is ${widths.join(' ')} wide`)
  if (gaps.some((gap) => !(gap > 0))) problems.push(`band leaves ${gaps.join(' ')}`)
  for (const orientation of ORIENTATIONS) {
    const { reach, ring } = thumbOf(scene, orientation)
    if (ring.style !== 'solid' || !(ring.width >= 2) || !(ring.offset > 0)) {
      problems.push(
        `${orientation} ring is ${ring.style} ${String(ring.width)} + ${String(ring.offset)}`,
      )
    }
    if (reach.some((end) => !(end >= ring.width + ring.offset - 0.02))) {
      problems.push(`${orientation} bar reaches ${reach.join(' ')}`)
    }
  }
  return problems
}

/**
What differs from a ring width the consumer gave, which every part has to take. An engine draws a
border and an outline a whole number of device pixels wide.
 */
export const widthProblems = (scene: Scene, given: string): string[] => {
  const width = lengthOf(given)
  const drawn = Math.floor(width)
  const problems: string[] = []
  const { widths } = bandOf(scene)
  if (widths.some((side) => side !== drawn)) problems.push(`band is ${widths.join(' ')} wide`)
  for (const orientation of ORIENTATIONS) {
    const { reach, ring } = thumbOf(scene, orientation)
    if (ring.width !== drawn) problems.push(`${orientation} ring is ${String(ring.width)} wide`)
    if (reach.some((end) => !(Math.abs(end - width - ring.offset) <= 0.02))) {
      problems.push(`${orientation} bar reaches ${reach.join(' ')}`)
    }
  }
  return problems
}
