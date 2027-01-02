/**
 * AC-scaling-lengths-05 and 20: the focus ring at each root size, and the room every container and
 * gap keeps for it, on the tokens built beside the stylesheet and on the oldest it accepts.
 */
import { afterEach, describe, expect, it } from 'vitest'

import { PREFIX, ROOM_ROWS, roomParts } from '../../support/ring-forms.ts'
import { isForGeneratedBoxes } from '../../support/selector-list.ts'
import {
  bandOf,
  ORIENTATIONS,
  PACKAGE_PARTS,
  partsScene,
  ringOf,
  thumbOf,
} from './support/ring-parts.ts'
import { floorOf, GAP_ROWS, roomScene, roomsOf, SELECT_POPUPS } from './support/ring-room.ts'
import {
  atomic,
  classed,
  classesWhere,
  classRules,
  closeScenes,
  focusVisibly,
  isSame,
  lengthOf,
  openScene,
  overrides,
  problemsAtRoots,
  read,
  type Scene,
  stylesheet,
  TOKEN_SHEETS,
  tokens,
  withText,
} from './support/scene.ts'

afterEach(closeScenes)

const CONTROL_XS = '--nave-spacing-control-xs'
const CONTROL_SM = '--nave-spacing-control-sm'

const underFloor =
  (page: Scene) =>
  (root: number): string[] =>
    ROOM_ROWS.flatMap((row) =>
      roomsOf(page, row)
        .filter(({ room }) => !(room >= floorOf(row, root) - 0.02))
        .map(({ at, room }) => `${at} is ${String(room)}px`),
    )

/**
The room each row has at each root size, one line each.
 */
const rooms = (sheets: readonly string[]): string[] => {
  const page = openScene(roomScene(), sheets)
  const lines = problemsAtRoots(page, () =>
    ROOM_ROWS.flatMap((row) =>
      roomsOf(page, row).map(({ at, room }) => `${at} is ${String(room)}px`),
    ),
  )
  page.dispose()
  return lines
}

describe('AC-scaling-lengths-05 covers: R4 (a gap never goes below the room the ring needs)', () => {
  it.each([
    ['0px', '0px', '0px'],
    ['their old px values', '4px', '6px'],
  ])('keeps the floor with the spacing tokens at %s', (_, xs, sm) => {
    const page = openScene(roomScene(), [
      tokens,
      stylesheet,
      overrides({ [CONTROL_XS]: xs, [CONTROL_SM]: sm }),
    ])

    expect(problemsAtRoots(page, underFloor(page))).toEqual([])
  })

  it('is the larger of the floor and the token with no override', () => {
    const page = openScene(roomScene(), [tokens, stylesheet])

    expect(
      problemsAtRoots(page, (root) =>
        ROOM_ROWS.flatMap((row) => {
          const wanted = Math.max(floorOf(row, root), lengthOf(roomParts(row.room).length))
          return roomsOf(page, row)
            .filter(({ room }) => !isSame(room, wanted))
            .map(({ at, room }) => `${at} is ${String(room)}px, not ${String(wanted)}px`)
        }),
      ),
    ).toEqual([])
  })

  it('does not depend on the ring width: a wrong one changes no gap', () => {
    expect(rooms([tokens, stylesheet, overrides({ '--nave-border-width-focus': 'red' })])).toEqual(
      rooms([tokens, stylesheet]),
    )
  })

  it('control: a room with no rem term is too small at a 24px root with the spacing in px', () => {
    const noRem = withText(
      stylesheet,
      /max\((4|6)px, [\d.]+rem, /g,
      (_, floor) => `max(${floor}px, `,
    )
    expect(noRem).toContain('max(4px, var(')
    expect(noRem).toContain('max(6px, var(')

    const page = openScene(roomScene(), [
      tokens,
      noRem,
      overrides({ [CONTROL_XS]: '4px', [CONTROL_SM]: '6px' }),
    ])

    expect(problemsAtRoots(page, underFloor(page), [24]).length).toBeGreaterThanOrEqual(
      ROOM_ROWS.length,
    )
  })
})

/**
 * The containers that clip what is in them, with the sides a focusable child can touch and
 * whether they scroll. The Scroll Area's viewport is clipped by Base UI's own inline style.
 */
const CLIPPERS = [
  { name: 'list-popup', scrolls: true },
  { name: 'listbox', scrolls: true },
  { name: 'popover-popup', scrolls: true },
  { name: 'dialog-popup', scrolls: true },
  { name: 'scroll-area-viewport', scrolls: true },
  { name: 'accordion-panel', scrolls: false },
  { name: 'collapsible-panel', scrolls: false },
] as const

const STATES = ['', 'data-has-overflow-y', 'data-has-overflow-x']
const statesOf = (name: string): string[] => (name === 'scroll-area-viewport' ? STATES : [''])

const SIDES = ['top', 'right', 'bottom', 'left'] as const

const RINGED = classesWhere(
  stylesheet,
  ({ style }) => style.getPropertyValue('outline-style') === 'solid',
)

const INVALID = classRules(stylesheet).filter(
  ({ selector, style }) =>
    selector.includes('invalid') && style.getPropertyValue('border-width') !== '',
)

/**
 * The list of a Select in each popup that gives it a padding. Over the trigger Base UI's own inline
 * style makes the list scroll, and beside it the app's.
 */
const SELECT_LISTS = SELECT_POPUPS.map(
  ({ header, key, side }) =>
    `<div data-clip="select-list${key}" ${classed('list-popup', 'select-popup')} data-side="${side}">${header}<div role="listbox"><div role="option">x</div></div></div>`,
).join('')

const ringScene = (): string => `
  <button data-ring class="nave-focus-ring">x</button>
  ${RINGED.map((name) => `<div data-ringed="${name}" ${classed(name)} tabindex="0" aria-haspopup="dialog"><input></div>`).join('')}
  ${roomScene()}
  ${CLIPPERS.flatMap(({ name }) => statesOf(name).map((state) => `<div data-clip="${name}${state}" ${classed(name)} ${state}><button>x</button></div>`)).join('')}
  ${SELECT_LISTS}
  ${INVALID.map(({ name }) => `<div data-rest="${name}" ${classed(name)} aria-haspopup="dialog"><input></div><div data-invalid-control="${name}" ${classed(name)} aria-haspopup="dialog" data-invalid aria-invalid="true"><input aria-invalid="true"></div>`).join('')}
  ${partsScene(PACKAGE_PARTS)}`

/**
The room the page's own ring needs outside its control.
 */
const ringNeed = (page: Scene): number => {
  focusVisibly(page.find('[data-ring]'))
  const { offset, width } = ringOf(page.find('[data-ring]'))
  return offset + width
}

const ringProblems = (page: Scene): string[] =>
  ['core', ...RINGED].flatMap((name) => {
    const element = page.find(name === 'core' ? '[data-ring]' : `[data-ringed="${name}"]`)
    focusVisibly(element)
    if (getComputedStyle(element).outlineStyle !== 'solid') {
      focusVisibly(element.querySelector('input') ?? element)
    }
    const { offset, style, width } = ringOf(element)
    return style === 'solid' && width >= 2 && offset >= 2
      ? []
      : [`${name} ring is ${style} ${String(width)} + ${String(offset)}`]
  })

/**
The radius of the curve inside an element's border, which the ring of a child at its corner meets.
 */
const innerRadiusOf = (element: Element): number =>
  Math.max(0, read(element, 'border-top-left-radius') - read(element, 'border-top-width'))

const selectListProblemsIn = (page: Scene, key: string): string[] => {
  const popup = page.find(`[data-clip="select-list${key}"]`)
  const [list, item] = ['[role="listbox"]', '[role="option"]'].map((role) =>
    popup.querySelector(role)!,
  )
  const least = ringNeed(page) + 0.293 * innerRadiusOf(popup)
  return [
    ...SIDES.map((side) => ({ element: list!, property: `padding-${side}` })),
    ...['top', 'bottom'].map((side) => ({ element: item!, property: `scroll-margin-${side}` })),
  ]
    .map(({ element, property }) => ({ property, room: read(element, property) }))
    .filter(({ room }) => !(room >= least - 0.02))
    .map(({ property, room }) => `select list${key} ${property} is ${String(room)}px`)
}

const selectListProblems = (page: Scene): string[] =>
  SELECT_POPUPS.flatMap(({ key }) => selectListProblemsIn(page, key))

const clipProblems = (page: Scene): string[] => {
  const need = ringNeed(page)
  const classes = CLIPPERS.flatMap(({ name, scrolls }) =>
    statesOf(name).flatMap((state) => {
      const element = page.find(`[data-clip="${name}${state}"]`)
      const child = element.firstElementChild!
      const least = need + 0.293 * innerRadiusOf(element)
      const strip = lengthOf('var(--nave-size-control-xs)')
      return SIDES.flatMap((side) => {
        const isCovered =
          (state.endsWith('-y') && side === 'right') || (state.endsWith('-x') && side === 'bottom')
        const taken = isCovered ? strip : 0
        // A panel gives its block room to its first and last child.
        const padding = read(element, `padding-${side}`) + read(child, `margin-${side}`) - taken
        const found = [
          `${name}${state} padding-${side} is ${String(padding)}px of ${String(least)}px`,
        ]
        const scroll = scrolls ? read(element, `scroll-padding-${side}`) - taken : least
        return [
          ...(padding >= least - 0.02 ? [] : found),
          ...(scroll >= least - 0.02
            ? []
            : [`${name}${state} scroll-padding-${side} is ${String(scroll)}px`]),
        ]
      })
    }),
  )
  return [...classes, ...selectListProblems(page)]
}

const gapProblems = (page: Scene): string[] => {
  const need = ringNeed(page)
  return GAP_ROWS.flatMap((row) =>
    roomsOf(page, row)
      .filter(({ room }) => !(room >= need - 0.02))
      .map(({ at, room }) => `${at} is ${String(room)}px of ${String(need)}px`),
  )
}

const matchProblems = (page: Scene): string[] => {
  focusVisibly(page.find('[data-ring]'))
  const { offset, width } = ringOf(page.find('[data-ring]'))
  const { gaps, widths } = bandOf(page)
  const problems: string[] = []
  if (widths.some((side) => side !== width)) problems.push(`band is ${widths.join(' ')} wide`)
  if (gaps.some((gap) => !isSame(gap, offset))) problems.push(`band leaves ${gaps.join(' ')}`)
  for (const orientation of ORIENTATIONS) {
    const { reach, ring } = thumbOf(page, orientation)
    if (ring.width !== width || ring.offset !== offset) {
      problems.push(`${orientation} ring is ${String(ring.width)} + ${String(ring.offset)}`)
    }
    if (reach.some((end) => !(end >= width + offset - 0.02))) {
      problems.push(`${orientation} bar reaches ${reach.join(' ')}`)
    }
  }
  return problems
}

const invalidProblems = (page: Scene): string[] =>
  INVALID.flatMap(({ name }) => {
    const rest = read(page.find(`[data-rest="${name}"]`), 'border-top-width')
    const invalid = read(page.find(`[data-invalid-control="${name}"]`), 'border-top-width')
    return invalid > rest ? [] : [`${name} is ${String(invalid)}px, ${String(rest)}px at rest`]
  })

/**
The classes that clip what is in them. A `::before` or an `::after` holds nothing that takes focus.
 */
const classesThatClip = (sheet: string): string[] =>
  classesWhere(
    sheet,
    ({ selector, style }) =>
      !isForGeneratedBoxes(selector) &&
      ['overflow-x', 'overflow-y'].some((property) =>
        /auto|clip|hidden|scroll/.test(style.getPropertyValue(property)),
      ),
  )

describe('AC-scaling-lengths-20 covers: R13 (the ring at every root size)', () => {
  it('knows every class that clips, has a ring or marks an invalid value', () => {
    const clipping = classesThatClip(stylesheet)
    const names: ReadonlySet<string> = new Set(CLIPPERS.map(({ name }) => name))

    expect(clipping.length).toBeGreaterThan(0)
    expect(clipping.filter((name) => !names.has(name))).toEqual([])
    expect(RINGED.length).toBeGreaterThan(0)
    expect(INVALID.length).toBeGreaterThan(0)
  })

  it('control: counts a clip on the class itself, and none on its ::before alone', () => {
    const whole = withText(stylesheet, /&:empty::before(\{ content: "x")/, '&$1')

    expect(classesThatClip(stylesheet)).not.toContain('field-cross-mark')
    expect(classesThatClip(whole)).toContain('field-cross-mark')
  })

  it('control: counts a clip that reaches the class itself beside its ::before', () => {
    const listed = `.${PREFIX}x { &, &::before { overflow: hidden } }`

    expect(classesThatClip(listed)).toContain('x')
  })

  it.each(['&::before, &::after', '&:has(~ input, ~ * input)::before'])(
    'control: counts no clip that reaches generated boxes alone: %s',
    (key) => {
      const listed = `.${PREFIX}x { ${key} { overflow: hidden } }`

      expect(classesThatClip(listed)).toEqual([])
    },
  )

  describe.each(TOKEN_SHEETS)('on %s', (_, tokenSheet) => {
    const page = (): Scene => openScene(ringScene(), [tokenSheet, atomic, stylesheet])

    it('(a) draws each ring at least 2px wide and 2px away', () => {
      const at = page()
      expect(problemsAtRoots(at, () => ringProblems(at))).toEqual([])
    })

    it('(b) leaves the ring room inside each container that clips', () => {
      const at = page()
      expect(problemsAtRoots(at, () => clipProblems(at))).toEqual([])
    })

    it('(c) leaves the ring room in each gap', () => {
      const at = page()
      expect(problemsAtRoots(at, () => gapProblems(at))).toEqual([])
    })

    it('(d) draws the active option and the Slider thumb with the same ring', () => {
      const at = page()
      expect(problemsAtRoots(at, () => matchProblems(at))).toEqual([])
    })

    it('(e) draws an invalid border wider than the resting one', () => {
      const at = page()
      expect(problemsAtRoots(at, () => invalidProblems(at))).toEqual([])
    })
  })

  it.each([
    ['the built tokens', 10],
    ['the tokens at the peer floor', 24],
  ] as const)('control: with no floor (b) and (c) fail on %s at a %ipx root', (name, root) => {
    const plain = withText(
      stylesheet,
      /max\([46]px, [\d.]+rem, (var\([^()]+\)|calc\((?:[^()]|\([^()]*\))+\))\)/g,
      (_, spacing) => spacing,
    )
    expect(plain).toContain(
      'gap: var(--nave-spacing-control-sm); padding: calc(var(--nave-spacing-control-sm) - ',
    )

    const page = openScene(ringScene(), [new Map(TOKEN_SHEETS).get(name)!, atomic, plain])

    expect(problemsAtRoots(page, () => clipProblems(page), [root])).not.toEqual([])
    expect(problemsAtRoots(page, () => selectListProblems(page), [root])).toHaveLength(
      6 * SELECT_POPUPS.length,
    )
    expect(problemsAtRoots(page, () => gapProblems(page), [root])).not.toEqual([])
  })
})
