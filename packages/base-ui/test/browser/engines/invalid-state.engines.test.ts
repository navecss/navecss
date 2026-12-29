/**
 * AC-scaling-lengths-22: a control that turns invalid keeps its size and its content's place, and
 * the Switch thumb sits as far from the track's edge on as off, at one and two device pixels per
 * CSS pixel.
 */
import { afterEach, describe, expect, inject, it } from 'vitest'

import { PREFIX } from '../../support/ring-forms.ts'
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
  ROOTS,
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

/**
 * A field that holds chips, as a multiple Combobox lays it out, at the width given.
 */
const chipsField = (at: string, width: string, chips: number): string =>
  `<div style="padding: 10px"><div ${at} ${classed('input-group')} style="width: ${width}">
    <div ${classed('chips')}>${`<span ${classed('chip')} style="width: 3rem">x</span>`.repeat(chips)}<input ${classed('number-field-input')} style="width: 3rem; flex: none" value="1"></div>
    <button ${classed('number-field-stepper')}>v</button>
  </div></div>`

/**
 * The fields that hold chips: a row with room to spare, a row that only just fits, whose last item
 * goes to a second row when the field loses any width inside, and chips on several rows.
 */
const CHIPS_FIELDS: Readonly<Record<string, readonly [width: string, chips: number]>> = {
  'one row of chips': ['24rem', 2],
  'one row that only just fits': ['max-content', 3],
  'wrapped chips': ['12rem', 5],
}

const openChips = (sheets: readonly string[] = []): Scene =>
  openScene(
    Object.entries(CHIPS_FIELDS)
      .flatMap(([name, [width, chips]]) => [
        chipsField(`data-rest="${name}"`, width, chips),
        chipsField(`data-turned="${name}" data-invalid`, width, chips),
      ])
      .join(''),
    [tokens, stylesheet, ...sheets],
  )

/**
 * Where everything in a field sits, from the field's own corner, after the field's size.
 */
const layoutOf = (field: HTMLElement): string[] => {
  const box = field.getBoundingClientRect()
  return [field, ...field.querySelectorAll('*')].map((element) => {
    const { height, left, top, width } = element.getBoundingClientRect()
    const place = [left - box.left, top - box.top, width, height].map((side) => side.toFixed(1))
    return `${element.className.replace(PREFIX, '')} ${place.join(' ')}`
  })
}

const rowsIn = (field: HTMLElement): number =>
  new Set(
    [...field.querySelectorAll(':scope > .nave-base-ui-chips > *')].map((item) => {
      const { height, top } = item.getBoundingClientRect()
      return Math.round(top + height / 2)
    }),
  ).size

/**
 * What moves in a field with chips when it turns invalid, both fields held to the width the
 * resting one takes by itself.
 */
const chipsMoves = (page: Scene, name: string): string[] => {
  const fields = ['rest', 'turned'].map((state) => page.find(`[data-${state}="${name}"]`))
  const [rest, turned] = fields as [HTMLElement, HTMLElement]
  rest.style.width = CHIPS_FIELDS[name]![0]
  const width = `${String(Math.ceil(rest.getBoundingClientRect().width))}px`
  for (const field of fields) field.style.width = width
  const wanted = layoutOf(rest)
  return layoutOf(turned).flatMap((place, index) =>
    place === wanted[index] ? [] : [`${name}: ${wanted[index]!} goes to ${place}`],
  )
}

/**
 * Where a field's text starts, from the outer edge of its box.
 */
const textStart = (box: HTMLElement): number => {
  const input = box.querySelector('input') ?? box
  return (
    input.getBoundingClientRect().left -
    box.getBoundingClientRect().left +
    read(input, 'border-left-width') +
    read(input, 'padding-left')
  )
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

  it.each(NAMES)('keeps the size and the content of %s', (name) => {
    const page = open()

    expect(problemsAtRoots(page, () => moves(page, name))).toEqual([])
  })

  it('lays the chips out on the rows each field is named for', () => {
    const page = openChips()
    const wrong = problemsAtRoots(page, () =>
      Object.keys(CHIPS_FIELDS).flatMap((name) => {
        const rows = rowsIn(page.find(`[data-rest="${name}"]`))
        return rows > 1 === (name === 'wrapped chips') ? [] : [`${name}: ${String(rows)} rows`]
      }),
    )

    expect(wrong).toEqual([])
  })

  it.each(Object.keys(CHIPS_FIELDS))(
    'keeps the size and the content of a field with %s',
    (name) => {
      const page = openChips()

      expect(problemsAtRoots(page, () => chipsMoves(page, name))).toEqual([])
    },
  )

  it.each(['input-group', 'number-field-group'])(
    'starts the text in %s where an Input starts its own',
    (name) => {
      const page = open()

      expect(
        problemsAtRoots(page, () => {
          const wanted = textStart(page.find('[data-rest="input"]'))
          const start = textStart(page.find(`[data-rest="${name}"]`))
          return isSame(start, wanted) ? [] : [`${String(start)}px, not ${String(wanted)}px`]
        }),
      ).toEqual([])
    },
  )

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

  it('control: with no padding on the input group, its content moves at every root', () => {
    const noPadding = '@layer components.nave { .nave-base-ui-input-group { padding: 0 } }'
    const page = open([noPadding])
    const problems = problemsAtRoots(page, () => moves(page, 'input-group').slice(0, 1))

    expect(problems).toHaveLength(ROOTS.length)
    page.dispose()

    const chipsPage = openChips([noPadding])
    for (const name of Object.keys(CHIPS_FIELDS)) {
      expect(
        problemsAtRoots(chipsPage, () => chipsMoves(chipsPage, name).slice(0, 1)),
      ).toHaveLength(ROOTS.length)
    }

    // The row that only just fits is only that if, with no room made, turning invalid wraps it.
    const tight = 'one row that only just fits'
    const unwrapped = problemsAtRoots(chipsPage, () => {
      chipsMoves(chipsPage, tight)
      const rows = rowsIn(chipsPage.find(`[data-turned="${tight}"]`))
      return rows === 2 ? [] : [`${tight}: ${String(rows)} rows`]
    })
    expect(unwrapped).toEqual([])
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
