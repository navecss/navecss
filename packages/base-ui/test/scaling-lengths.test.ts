/**
 * The components' lengths follow the page's root font size: what the built stylesheet and the
 * registry's modules declare for the focus ring, for the room it needs and for the dialog's inset,
 * and that no other px length is left. What a browser computes from them is in
 * `test/browser/engines/`.
 */
import { atoms as coreAtoms } from '@navecss/core/atoms'
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import * as shared from '../styles/shared.ts'
import {
  BAND,
  BAND_RULE,
  BAR_ROWS,
  BAR_RULE,
  HOLDING_ROWS,
  RING_LENGTH,
  RING_PROPERTY,
  RING_READ,
  RING_WIDTH,
  ROOM,
  THUMB,
} from './support/ring-forms.ts'
import {
  ADMITTED_PX,
  builtSheets,
  declarationsOf,
  propertyRules,
  pxProblems,
  registryModules,
  RING_REGISTRATION,
  ringLengthProblems,
  ringPropertyProblems,
  roomProblems,
  rowsIn,
} from './support/ring-lengths.ts'
import { PACKAGE_DIR, readStylesheet } from './support/stylesheet.ts'

const planted = (rule: string, css = readStylesheet()): string =>
  css.replace('@layer components.nave {', () => `@layer components.nave {\n${rule}`)

const inModule = (name: string, rule: string): string =>
  registryModules()
    .get(name)!
    .replace('@layer components.consumer {', () => `@layer components.consumer {\n${rule}`)

const problemsBySheet = (problemsOf: (css: string) => string[]): string[] =>
  builtSheets().flatMap(([name, css]) => problemsOf(css).map((problem) => `${name}: ${problem}`))

describe('AC-scaling-lengths-03 covers: R3 (the ring is one expression everywhere)', () => {
  it('finds the expression in every ring offset, width fallback, bar inset and band, in the stylesheet and in every module', () => {
    const offsets = builtSheets()
      .flatMap(([, css]) => declarationsOf(css))
      .filter(({ property }) => property === 'outline-offset')

    expect(offsets.length).toBeGreaterThan(30)
    expect(problemsBySheet(ringLengthProblems)).toEqual([])
  })

  it('reads the band and the bar through the private property', () => {
    const readers = declarationsOf(readStylesheet())
      .filter(({ value }) => value.includes(RING_READ))
      .map(({ property, rule }) => `${rule} ${property}`)

    expect(readers).toEqual([
      '&:has(:focus-visible) outline-width',
      '&:has(:focus-visible)::before inset-inline',
      '&[data-orientation="vertical"]:has(:focus-visible)::before inset-block',
      '&[data-highlighted]::before inset',
      '&[data-highlighted]::before border-width',
      '&[data-highlighted]::before border-radius',
    ])
  })

  it("shares core's expression, and writes it once in the sources", () => {
    const ring = coreAtoms.focusRing.pseudos[':focus-visible']
    const styles = path.join(PACKAGE_DIR, 'styles')
    const written = readdirSync(styles).flatMap((file) =>
      readFileSync(path.join(styles, file), 'utf8').split(RING_LENGTH).slice(1),
    )

    expect(shared.ringLength).toBe(RING_LENGTH)
    expect(ring['outline-offset']).toBe(shared.ringLength)
    expect(ring['outline-width']).toBe(`var(--nave-border-width-focus, ${shared.ringLength})`)
    expect(written).toHaveLength(1)
  })

  it('names each ring length that is not the expression (control)', () => {
    const inSlider = inModule(
      'slider',
      '.sliderThumb { &:has(:focus-visible) { outline-width: var(--nave-border-width-focus, 2px) } }',
    )

    const otherStep = planted(
      `.nave-base-ui-tab { outline-width: ${RING_WIDTH.replace('1px', '2px')} }`,
    )
    const inButton = inModule('button', '.button { outline-offset: 2px }')

    expect(ringLengthProblems(inButton)).toEqual(['nave-base-ui-button outline-offset: 2px'])
    expect(ringLengthProblems(inSlider)).toEqual([
      'nave-base-ui-slider-thumb &:has(:focus-visible) outline-width: var(--nave-border-width-focus, 2px)',
    ])
    expect(ringLengthProblems(otherStep)).toHaveLength(1)
  })
})

describe('AC-scaling-lengths-04 covers: R4 (the room for the ring)', () => {
  it('finds every row of the table in the stylesheet and in the modules, and the forms nowhere else', () => {
    const inModules = new Set(
      registryModules()
        .values()
        .flatMap((css) => rowsIn(css)),
    )

    expect(rowsIn(readStylesheet())).toHaveLength(HOLDING_ROWS.length)
    expect(inModules.size).toBe(HOLDING_ROWS.length)
    expect(problemsBySheet(roomProblems)).toEqual([])
  })

  it('writes the four forms through one helper, none of them from the width of the ring', () => {
    expect(shared.ringRoom(4, 'spacing-control-xs')).toBe(ROOM['control-xs at 4px'])
    expect(shared.ringRoom(4, 'spacing-control-sm')).toBe(ROOM['control-sm at 4px'])
    expect(shared.ringRoom(6, 'spacing-control-sm')).toBe(ROOM['control-sm at 6px'])
    expect(shared.ringRoom(4, 'spacing-control-sm', shared.lessAbsorbed)).toBe(
      ROOM['control-sm less the border at 4px'],
    )
    expect(
      Object.values(ROOM).filter((form) => form.includes('--nave-border-width-focus')),
    ).toEqual([])
  })

  it.each(HOLDING_ROWS)(
    'names $name $rule $property returned to the plain token (control)',
    ({ name, property, room, rule, value }) => {
      const token = /var\(--nave-spacing-[\w-]+\)/.exec(ROOM[room])![0]
      const plain = value.replace(ROOM[room], () => token)
      const own = `${property}: ${plain}`
      const css = planted(`.nave-base-ui-${name} { ${rule === '' ? own : `${rule} { ${own} }`} }`)

      expect(roomProblems(css)).toEqual([
        `nave-base-ui-${name}${rule === '' ? '' : ` ${rule}`} ${property}: ${plain}`,
      ])
    },
  )
})

describe('AC-scaling-lengths-10 covers: R8a (the private property the band and the Slider read)', () => {
  const css = readStylesheet()

  it('registers it once in the stylesheet, after the layer block, as a length that starts at 2px and is not inherited', () => {
    expect(propertyRules(css)).toEqual([
      { descriptors: RING_REGISTRATION, isLast: true, isTopLevel: true, name: RING_PROPERTY },
    ])
  })

  it('sets it on every part that reads it, in the stylesheet and in the modules', () => {
    const setters = declarationsOf(css)
      .filter(({ property }) => property === RING_PROPERTY)
      .map(({ owner, rule }) => `${owner} ${rule}`)

    expect(setters).toEqual([
      'nave-base-ui-slider-thumb &:has(:focus-visible)',
      `nave-base-ui-slider-thumb ${BAR_RULE}`,
      `${BAND} ${BAND_RULE}`,
    ])
    expect(problemsBySheet(ringPropertyProblems)).toEqual([])
  })

  it('ends exactly the modules that read it with the same rule', () => {
    const modules = [...registryModules()]
    const reading = modules.filter(([, text]) => text.includes(RING_READ)).map(([name]) => name)
    const ending = modules.filter(([, text]) => propertyRules(text).length > 0)

    expect(reading).toEqual(['autocomplete', 'combobox', 'slider'])
    expect(ending.map(([name]) => name)).toEqual(reading)
  })

  it('names the rule moved inside the layer, a module without it and a reader with no setter (control)', () => {
    const moved = planted(
      css.slice(css.lastIndexOf('@property')),
      css.slice(0, css.lastIndexOf('@property')),
    )
    const slider = registryModules().get('slider')!
    const without = slider.slice(0, slider.lastIndexOf('@property'))
    const unset = css.replace(
      new RegExp(String.raw`(${BAND}(?:(?!\n {2}\.)[\s\S])*?)${RING_PROPERTY}:[^;]*;`),
      '$1',
    )
    const misplaced = 'the property is not registered once, after the layer block'

    expect(ringPropertyProblems(moved)).toEqual([misplaced])
    expect(ringPropertyProblems(without)).toEqual([misplaced])
    expect(unset).not.toBe(css)
    expect(ringPropertyProblems(unset)).toHaveLength(3)
  })
})

describe('AC-scaling-lengths-15 covers: R10 (a px length in the stylesheet fails)', () => {
  it('finds no px outside the forms that have a reason, in the stylesheet and in the modules', () => {
    expect(problemsBySheet(pxProblems)).toEqual([])
    expect(ADMITTED_PX.filter(({ reason }) => reason.length < 20)).toEqual([])
  })

  it('uses every admission at least once, so none outlives what it was for', () => {
    const items = declarationsOf(readStylesheet())

    expect(ADMITTED_PX.filter(({ isAt }) => items.every((item) => !isAt(item)))).toEqual([])
  })

  it.each([
    ['nave-base-ui-title', 'margin', '3px'],
    ['nave-base-ui-list-popup', 'padding', 'max(5px, 0.375rem, var(--nave-spacing-control-sm))'],
    ['nave-base-ui-card', 'padding', ROOM['control-xs at 4px']],
    ['nave-base-ui-button', 'border-width', RING_WIDTH],
    ['nave-base-ui-popover-popup', 'padding', shared.dialogInset],
  ])('names %s %s: %s (control)', (owner, property, value) => {
    const css = planted(`.${owner} { ${property}: ${value} }`)

    expect(pxProblems(css)).toEqual([`${owner} ${property}: ${value}`])
  })

  it('names a thicker bar behind the thumb, and the bar on another part (control)', () => {
    const [{ property, rule, value }] = BAR_ROWS
    const thicker = value.replace('0.5px', '0.6px')
    const css = planted(
      `.${THUMB} { ${rule} { ${property}: ${thicker} } } .nave-base-ui-switch-thumb { ${rule} { ${property}: ${value} } }`,
    )

    expect(pxProblems(css)).toEqual([
      `${THUMB} ${rule} ${property}: ${thicker}`,
      `nave-base-ui-switch-thumb ${rule} ${property}: ${value}`,
    ])
  })

  it('names another registration (control)', () => {
    const css = `${readStylesheet()}\n@property --_nave-x { syntax: '<length>'; inherits: false; initial-value: 1px }`

    expect(pxProblems(css)).toEqual(['@property --_nave-x'])
  })
})

const readme = readFileSync(path.join(PACKAGE_DIR, 'README.md'), 'utf8')

/**
 * The paragraphs the README gains, each held by the length and the digest of its approved text.
 */
const README_PARAGRAPHS = [
  {
    bytes: 1078,
    digest: '4bcd0d1c937c0969',
    opening: "Two of Nave's rules put a limit on a spacing token.",
  },
  {
    bytes: 426,
    digest: 'f1134e82a7c8cc44',
    opening: "Sizes follow the page's root font size:",
  },
]

describe('AC-scaling-lengths-19 covers: R12 (what the README says about sizes)', () => {
  it.each(README_PARAGRAPHS)('holds "$opening" as approved', ({ bytes, digest, opening }) => {
    const paragraph = readme.split('\n').find((line) => line.startsWith(opening)) ?? ''

    expect([
      Buffer.byteLength(paragraph),
      createHash('sha256').update(paragraph).digest('hex').slice(0, 16),
    ]).toEqual([bytes, digest])
  })
})

describe('AC-scaling-lengths-24 covers: R16 (the peer range)', () => {
  it('keeps the range of @navecss/tokens it accepts', () => {
    const manifest = JSON.parse(readFileSync(path.join(PACKAGE_DIR, 'package.json'), 'utf8')) as {
      peerDependencies: Record<string, string>
    }

    expect(manifest.peerDependencies['@navecss/tokens']).toBe('>=0.5.0 <1.0.0')
  })
})
