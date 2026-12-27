/**
 * AC-scaling-lengths-22: a control that turns invalid keeps its size and its content's place, and
 * the Switch thumb sits as far from the track's edge on as off, at one and two device pixels per
 * CSS pixel.
 */
import { afterEach, describe, expect, inject, it } from 'vitest'

import {
  classed,
  classesWhere,
  closeScenes,
  isSame,
  lengthOf,
  openScene,
  overrides,
  problemsAtRoots,
  px,
  read,
  type Scene,
  stylesheet,
  tokens,
} from './support/scene.ts'

afterEach(closeScenes)

/**
 * Each control with an invalid border, resting or invalid, with the same content: how the
 * component lays it out, and which element carries the state.
 */
const CONTROLS: Readonly<Record<string, (state: string, invalid: string) => string>> = {
  checkbox: (at, invalid) =>
    `<span ${at} ${classed('checkbox')} ${invalid}><span style="flex: none; width: 4px; height: 4px"></span></span>`,
  'combobox-trigger': (at, invalid) =>
    `<button ${at} ${classed('combobox-trigger')} aria-haspopup="dialog" ${invalid}><span>x</span></button>`,
  input: (at, invalid) => `<input ${at} ${classed('input')} ${invalid} value="x">`,
  'input-group': (at, invalid) =>
    `<div ${at} ${classed('input-group')} ${invalid === '' ? '' : 'data-invalid'}><input ${classed('number-field-input')} value="1"></div>`,
  'number-field-group': (at, invalid) =>
    `<div ${at} ${classed('number-field-group')}><input ${classed('number-field-input')} ${invalid} value="1"></div>`,
  radio: (at, invalid) =>
    `<span ${at} ${classed('radio')} ${invalid}><span style="flex: none; width: 4px; height: 4px"></span></span>`,
  'select-trigger': (at, invalid) =>
    `<button ${at} ${classed('select-trigger')} ${invalid}><span>x</span></button>`,
  switch: (at, invalid) =>
    `<span ${at} ${classed('switch')} ${invalid}><span ${classed('switch-thumb')}></span></span>`,
}

const NAMES = Object.keys(CONTROLS)
const ABSORBED = NAMES.filter((name) => name !== 'input-group')

const markup = (): string =>
  `${NAMES.flatMap((name) => [
    CONTROLS[name]!(`data-rest="${name}"`, ''),
    CONTROLS[name]!(`data-turned="${name}"`, 'aria-invalid="true"'),
  ])
    .map((control) => `<div style="padding: 10px">${control}</div>`)
    .join('')}
  <div style="padding: 10px"><span data-thumb="off" ${classed('switch')} aria-checked="false"><span ${classed('switch-thumb')}></span></span></div>
  <div style="padding: 10px"><span data-thumb="on" ${classed('switch')} aria-checked="true"><span ${classed('switch-thumb')}></span></span></div>`

const open = (sheets: readonly string[] = []): Scene =>
  openScene(markup(), [tokens, stylesheet, ...sheets])

interface Place {
  readonly blockCentre: number
  readonly height: number
  readonly inlineStart: number
  readonly width: number
}

/**
Where a control's content sits in its border box. An input has no child to read: its text starts
after its border and padding.
 */
const placeOf = (element: HTMLElement): Place => {
  const box = element.getBoundingClientRect()
  const child = element.firstElementChild?.getBoundingClientRect()
  const edge = (side: string): number =>
    read(element, `border-${side}-width`) + read(element, `padding-${side}`)
  return {
    blockCentre: child
      ? child.top + child.height / 2 - box.top
      : (edge('top') + box.height - edge('bottom')) / 2,
    height: box.height,
    inlineStart: child ? child.left - box.left : edge('left'),
    width: box.width,
  }
}

const placesOf = (page: Scene, name: string): readonly [Place, Place] => [
  placeOf(page.find(`[data-rest="${name}"]`)),
  placeOf(page.find(`[data-turned="${name}"]`)),
]

const PARTS = ['width', 'height', 'inlineStart', 'blockCentre'] as const

const moves = (page: Scene, name: string): string[] => {
  const [rest, turned] = placesOf(page, name)
  return PARTS.filter((part) => !isSame(rest[part], turned[part])).map(
    (part) => `${name} ${part} goes from ${String(rest[part])} to ${String(turned[part])}`,
  )
}

const thumbProblems = (page: Scene): string[] => {
  const boxes = (state: string): readonly [DOMRect, DOMRect] => {
    const track = page.find(`[data-thumb="${state}"]`)
    return [track.getBoundingClientRect(), track.firstElementChild!.getBoundingClientRect()]
  }
  const [offTrack, offThumb] = boxes('off')
  const [onTrack, onThumb] = boxes('on')
  const start = offThumb.left - offTrack.left
  const end = onTrack.right - onThumb.right
  return isSame(start, end)
    ? []
    : [`thumb is ${String(start)} from the start, ${String(end)} from the end`]
}

/**
 * The unchecked thumb's inset is twice the small border, or the mark width where that is more.
 */
const insetProblems = (page: Scene): string[] => {
  const track = page.find('[data-thumb="off"]')
  const inset =
    track.firstElementChild!.getBoundingClientRect().left - track.getBoundingClientRect().left
  const wanted = lengthOf('max(2 * var(--nave-border-width-sm), var(--nave-border-width-mark))')
  return isSame(inset, wanted) ? [] : [`thumb inset is ${String(inset)}, not ${String(wanted)}`]
}

describe('AC-scaling-lengths-22 covers: R14 (changing state moves nothing)', () => {
  it('runs at the pixel ratio its project names', () => {
    expect(globalThis.devicePixelRatio).toBe(inject('pixelRatio'))
  })

  it('knows every class whose invalid rule changes its border width', () => {
    const found = classesWhere(
      stylesheet,
      ({ selector, style }) =>
        selector.includes('invalid') && style.getPropertyValue('border-width') !== '',
    )

    expect(new Set(found)).toEqual(new Set(NAMES))
  })

  it.each(ABSORBED)('keeps the size and the content of %s', (name) => {
    const page = open()

    expect(problemsAtRoots(page, () => moves(page, name))).toEqual([])
  })

  it('leaves the Switch thumb the same inset on and off', () => {
    const page = open()

    expect(problemsAtRoots(page, () => thumbProblems(page))).toEqual([])
  })

  it.each(['2px', '3px'])(
    'keeps the Switch still and its thumb centred with a %s small border',
    (width) => {
      const page = open([overrides({ '--nave-border-width-sm': width })])
      const resting = page.find('[data-rest="switch"]')

      expect(
        problemsAtRoots(page, () => [
          ...(read(resting, 'border-left-width') === px(width) ? [] : ['the width is not set']),
          ...moves(page, 'switch'),
          ...thumbProblems(page),
          ...insetProblems(page),
        ]),
      ).toEqual([])
    },
  )

  it('moves the content of the input group by the width its border gains, and no more', () => {
    const page = open()
    const problems = problemsAtRoots(page, () => {
      const [rest, turned] = placesOf(page, 'input-group')
      const gained =
        lengthOf('var(--nave-border-width-mark)') - lengthOf('var(--nave-border-width-sm)')
      return [
        ...(isSame(turned.inlineStart - rest.inlineStart, gained)
          ? []
          : [
              `content moved ${String(turned.inlineStart - rest.inlineStart)} of ${String(gained)}`,
            ]),
        ...moves(page, 'input-group').filter((move) => !move.includes('inlineStart')),
      ]
    })

    expect(problems).toEqual([])
  })

  it('control: with the padding the Switch had, it moves at a 24px and a 28px root', () => {
    const page = open([
      `@layer components.nave {
        .nave-base-ui-switch { padding: var(--nave-border-width-sm) }
        .nave-base-ui-switch[aria-invalid="true"] { padding: calc(2 * var(--nave-border-width-sm) - var(--nave-border-width-mark)) }
      }`,
    ])
    const problems = problemsAtRoots(page, () => moves(page, 'switch'), [24, 28])

    expect(problems.some((problem) => problem.startsWith('24px'))).toBe(true)
    expect(problems.some((problem) => problem.startsWith('28px'))).toBe(true)
  })
})
