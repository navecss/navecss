/**
 * A registration the browser may not apply cannot hide an inversion (AC-layer-order-guard-48, the
 * reader's half). A page's conditions make worlds: each condition, compared as written, holds or
 * does not, and a stylesheet the page may not apply where it sits is a condition of its own. The
 * reader judges the world where every condition holds first, then any world that inverts, and says
 * "cannot tell" from the world where none holds. Every verdict is the reader's result; the
 * brute-force reading it is compared with is `helpers/layer-order-worlds-oracle.ts`.
 */
import { isDeepStrictEqual } from 'node:util'
import { describe, expect, it } from 'vitest'

import type { LayerOrderEntry } from '../src/collect.ts'

import { replayLayerOrder } from '../src/collect.ts'
import { layersStatement } from './helpers/astro-readme.ts'
import { generatedCases } from './helpers/layer-order-worlds-cases.ts'
import { allHeldOf, entriesOfCase, oracle } from './helpers/layer-order-worlds-oracle.ts'
import { assertScalesQuadratically, cpuMillisecondsSince } from './helpers/perf-scaling.ts'

const S = layersStatement()
const BAD = `@layer components.consumer { .c {} }\n${S}`
const EXTERNAL = 'https://cdn.example.test/f.css'

/**
 * A stylesheet the reader can read, under `conditions` when there are any.
 */
const sheet = (stylesheet: string, css: string, conditions?: readonly string[]): LayerOrderEntry =>
  conditions === undefined ? { stylesheet, css } : { stylesheet, css, conditions }

/**
 * `count` blocks, each registering `name` under a width condition of its own, from `from`.
 */
const blocks = (name: string, from: number, count: number): string =>
  Array.from(
    { length: count },
    (_, index) => `@media (min-width: ${from + index}px) { @layer ${name} { .a {} } }`,
  ).join('\n')

const ROWS: Readonly<Record<string, readonly LayerOrderEntry[]>> = {
  a: [sheet('/print.css', S, ['print']), sheet('assets/index.css', BAD)],
  b: [sheet('page.css', `@media print { ${S} }\n@layer overrides { .p {} }\n${S}`)],
  c: [sheet('<style> on line 1 of index.html', S, ['print']), sheet('assets/index.css', BAD)],
  d: [
    sheet('/print.css', `${S}\n@layer components.consumer { .p {} }`, ['print']),
    sheet('assets/index.css', S),
  ],
  e: [
    sheet('/a.css', S, ['print']),
    sheet('/b.css', '@layer components.consumer { .p {} }', ['print']),
    sheet('assets/index.css', S),
  ],
  f: [
    sheet('/print.css', S, ['print']),
    { stylesheet: EXTERNAL, unreadable: true },
    sheet('assets/index.css', S),
  ],
  g: [
    sheet('/print.css', S, ['print']),
    sheet('assets/index.css', '@layer components.consumer { .c {} }'),
  ],
  h: [
    sheet(
      'page.css',
      `@media print { ${S} }\n@media not print { ${S} }\n@layer components.consumer { .c {} }\n${S}`,
    ),
  ],
}

const read = (row: string): ReturnType<typeof replayLayerOrder> => replayLayerOrder(ROWS[row]!)

describe('AC-layer-order-guard-48: a registration the browser may not apply cannot hide an inversion', () => {
  it.each([
    ['a', 'components.consumer', 'assets/index.css'],
    ['b', 'overrides', 'page.css'],
    ['c', 'components.consumer', 'assets/index.css'],
  ])(
    'row %s: inverted at %s in %s, with no condition (the offender is unconditional)',
    (row, layer, stylesheet) => {
      const result = read(row)

      expect(result).toMatchObject({ outcome: 'inverted', layer, stylesheet })
      expect(result.outcome === 'inverted' && result.conditions).toBe(undefined)
    },
  )

  it('row d: a print stylesheet written as the recipe says, then a correct entry, holds, with nothing reported as some', () => {
    expect(read('d')).toEqual({ outcome: 'holds', count: 'all', registered: [...registeredOf(S)] })
  })

  it('row e: two links under one condition written the same way hold or fail together, so the page holds', () => {
    expect(read('e').outcome).toBe('holds')
  })

  it('row f: with print not holding, the unreadable stylesheet comes before all seven: cannot tell', () => {
    expect(read('f')).toMatchObject({ outcome: 'cannot-tell', stylesheet: EXTERNAL })
  })

  it('row g: holds with the count all, and is reported as registering some (the world where print does not hold)', () => {
    expect(read('g')).toMatchObject({ outcome: 'holds', count: 'all', partial: true })
  })

  it('a page is reported as registering some from a world only a conditional registration makes: the two token layers, then reset under print', () => {
    expect(
      replayLayerOrder([
        sheet(
          'page.css',
          '@layer tokens.defaults, tokens.presets;\n@media print { @layer reset {} }',
        ),
      ]),
    ).toEqual({
      outcome: 'holds',
      count: 'some',
      registered: ['tokens.defaults', 'tokens.presets', 'reset'],
      partial: true,
    })
  })

  // This row pins a documented limit: conditions written differently are judged on their own, so
  // the world where neither `print` nor `not print` holds is judged though no browser shows it.
  // Changing it changes the documented behaviour.
  it('row h, a residual: print and not print are judged on their own, so the page is inverted at components.consumer', () => {
    expect(read('h')).toMatchObject({ outcome: 'inverted', layer: 'components.consumer' })
  })

  it('the count and the registered names of every row are those of the world where every condition holds', () => {
    for (const row of Object.keys(ROWS)) {
      const result = read(row)

      expect(result.count, row).toBe('all')
      expect(result.registered.slice(0, 7), row).toEqual([...registeredOf(S)])
    }
  })

  it('control: rows a, b and c with the statement first in the unconditional text hold, with nothing to report', () => {
    const fixed = {
      a: [ROWS.a![0]!, sheet('assets/index.css', `${S}\n${BAD}`)],
      b: [sheet('page.css', `${S}\n@media print { ${S} }\n@layer overrides { .p {} }\n${S}`)],
      c: [ROWS.c![0]!, sheet('assets/index.css', `${S}\n${BAD}`)],
    }

    for (const [row, entries] of Object.entries(fixed))
      expect(replayLayerOrder(entries), row).toEqual({
        outcome: 'holds',
        count: 'all',
        registered: [...registeredOf(S)],
      })
  })

  it('control: an offender under a false condition is still counted and returned with its condition, as the world where every condition holds is judged first', () => {
    expect(
      replayLayerOrder([
        sheet('first.css', '@media print { @layer overrides {} }'),
        sheet('nave.css', S),
      ]),
    ).toMatchObject({
      outcome: 'inverted',
      layer: 'overrides',
      conditions: ['@media print'],
    })
  })
})

/**
 * The seven names `css` registers, in order: Nave's seven, as the statement lists them.
 */
function registeredOf(css: string): string[] {
  return css
    .replace(/^@layer\s+/, '')
    .replace(/;\s*$/, '')
    .split(',')
    .map((name) => name.trim())
}

describe('AC-layer-order-guard-48: the number of worlds judged grows with the square of the registrations', () => {
  // Every conditional `overrides` makes a world with every conditional `components.consumer`, so the
  // time grows with the square of the page. The larger page has 400 of each.
  // A reader that grew with the cube would take minutes over its three attempts, so the row's own
  // timeout is long: it leaves such a reader time to fail on the growth, which names the problem,
  // and not on the clock.
  it(
    'a page of conditional overrides and as many conditional components.consumer after a print statement takes time that grows no faster than the square of their number, naming overrides',
    { timeout: 600_000 },
    async () => {
      await assertScalesQuadratically((size) => {
        const css = `@media print { ${S} }\n${blocks('overrides', 0, size)}\n${blocks('components.consumer', size, size)}`
        const start = process.cpuUsage()
        const result = replayLayerOrder([sheet('page.css', css)])
        const elapsed = cpuMillisecondsSince(start)

        expect(result).toMatchObject({ outcome: 'inverted', layer: 'overrides' })
        return elapsed
      }, 100)
    },
  )
})

describe('AC-layer-order-guard-48: the reader agrees with every one of the 2^k worlds, on generated pages', () => {
  const cases = generatedCases(0x5e_ed, 400)

  it('on 400 pages of at most six conditions, seed 0x5eed, the reader equals the brute-force reading', () => {
    const differing = cases
      .map((page) => ({
        page,
        reader: replayLayerOrder(entriesOfCase(page)),
        oracle: oracle(page),
      }))
      .filter(({ reader, oracle: expected }) => !isDeepStrictEqual(reader, expected))

    expect(differing.slice(0, 3)).toEqual([])
  })

  it('control: the pages reach each outcome, an inversion only a narrower world shows, and some reported from another world', () => {
    const results = cases.map((page) => ({ every: oracle(page), allHeld: allHeldOf(page) }))

    expect(new Set(results.map(({ every }) => every.outcome))).toEqual(
      new Set(['cannot-tell', 'holds', 'inverted']),
    )
    expect(
      results.filter(
        ({ every, allHeld }) => every.outcome === 'inverted' && allHeld.outcome !== 'inverted',
      ).length,
    ).toBeGreaterThan(5)
    expect(
      results.filter(
        ({ every, allHeld }) => every.outcome === 'cannot-tell' && allHeld.outcome === 'holds',
      ).length,
    ).toBeGreaterThan(0)
    expect(
      results.filter(({ every }) => every.count === 'all' && every.partial === true).length,
    ).toBeGreaterThan(5)
  })
})
