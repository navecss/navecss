/**
 * AC-layer-order-guard-51: a page is judged on the order the browser computes. A parent layer
 * takes its place at its first registration, which may be a sublayer's, and places all of its
 * sublayers there, wherever they are registered later; sublayers are ordered among themselves,
 * under their parent, each at its own first registration. So a page is inverted exactly when two
 * siblings are first registered in the order the contract reverses, and the offender is named by
 * the layer its registration writes. The scratch readers each row names come from
 * `helpers/layer-order-sublayer-mutants.ts`; the browser half is
 * `browser/engines/layer-order-sublayers.engines.test.ts`.
 */
import { isDeepStrictEqual } from 'node:util'
import { describe, expect, it } from 'vitest'

import type { LayerOrder, LayerOrderEntry } from '../src/collect.ts'

import { replayLayerOrder } from '../src/collect.ts'
import { layersStatement } from './helpers/astro-readme.ts'
import { mNamesSibling, mOwnPosition, mTopOnly } from './helpers/layer-order-sublayer-mutants.ts'
import { generatedCases } from './helpers/layer-order-worlds-cases.ts'
import { entriesOfCase, oracle } from './helpers/layer-order-worlds-oracle.ts'

const S = layersStatement()
const P = '@layer tokens, reset, atomic, components, overrides;'
const PB =
  '@layer tokens {} @layer reset {} @layer atomic {} @layer components {} @layer overrides {}'

const NAMES = [
  'tokens.defaults',
  'tokens.presets',
  'reset',
  'atomic',
  'components.nave',
  'components.consumer',
  'overrides',
]

const sheet = (stylesheet: string, css: string): LayerOrderEntry => ({ stylesheet, css })

/**
 * A page of one text.
 */
const one = (css: string): readonly LayerOrderEntry[] => [sheet('page.css', css)]

const ROWS: Readonly<Record<string, readonly LayerOrderEntry[]>> = {
  a: one(`${P} ${S}`),
  b: [sheet('a.css', P), sheet('index.css', S)],
  c: one(`@layer tokens; ${S}`),
  d: one(`@layer tokens, reset; ${S}`),
  e: one(`${PB} ${S}`),
  f: one(`${P} @layer components.nave, components.consumer, tokens.defaults, tokens.presets;`),
  g: one(`@media print { ${P} } ${S}`),
  h: one(`@layer components; ${S}`),
  i: [sheet('a.css', '@layer components, reset;'), sheet('index.css', S)],
  j: one(`@layer tokens, reset; @layer components.consumer; ${S}`),
  k: one(`${P} @layer components.consumer; ${S}`),
  l: one(`@layer tokens; @layer tokens.presets; ${S}`),
  m: one(`@media print { @layer components; } ${S}`),
  n: one(`@layer components.nave; ${S}`),
  o: one(`@media print { @layer tokens, reset; } @layer reset; ${S}`),
}

const read = (row: string, reader = replayLayerOrder): LayerOrder => reader(ROWS[row]!)

describe('AC-layer-order-guard-51: a parent places all of its sublayers at its first registration', () => {
  it.each(['a', 'b', 'c', 'd', 'e', 'f', 'g'])(
    'row %s holds with the count all, nothing reported as some',
    (row) => {
      const result = read(row)

      expect(result.outcome).toBe('holds')
      expect(result.count).toBe('all')
      expect(result).not.toHaveProperty('partial')
    },
  )

  it('row g: the names are those of the world where print holds, the three top-level names it registers, then the sublayers the statement adds', () => {
    expect(read('g').registered).toEqual([
      'reset',
      'atomic',
      'overrides',
      'tokens.defaults',
      'tokens.presets',
      'components.nave',
      'components.consumer',
    ])
  })

  it.each([
    ['h', 'components', 'page.css'],
    ['i', 'components', 'a.css'],
    ['j', 'components.consumer', 'page.css'],
    ['k', 'components.consumer', 'page.css'],
    ['l', 'tokens.presets', 'page.css'],
    ['n', 'components.nave', 'page.css'],
    ['o', 'reset', 'page.css'],
  ])('row %s: inverted at %s in %s, with no condition', (row, layer, stylesheet) => {
    const result = read(row)

    expect(result).toMatchObject({ outcome: 'inverted', layer, stylesheet })
    expect(result).not.toHaveProperty('conditions')
  })

  // Row m documents the stated residual: the world where every condition holds is judged first,
  // so a registration under a condition that is false where the page is viewed still counts.
  it('row m, the residual: the registration under @media print is judged first and carries its condition', () => {
    expect(read('m')).toMatchObject({
      outcome: 'inverted',
      layer: 'components',
      conditions: ['@media print'],
    })
  })

  it('the count and the registered names of every row are those of the world where every condition holds', () => {
    for (const row of Object.keys(ROWS)) {
      const result = read(row)

      expect(result.count, row).toBe('all')
      expect(new Set(result.registered), row).toEqual(new Set(NAMES))
    }
  })

  it('control: the rows of AC-layer-order-guard-06 read as before: a bare tokens first holds, a bare components block first is inverted at components', () => {
    expect(replayLayerOrder(one(`@layer tokens; ${S}`)).outcome).toBe('holds')
    expect(replayLayerOrder(one(`@layer components { } ${S}`))).toMatchObject({
      outcome: 'inverted',
      layer: 'components',
    })
  })
})

/**
 * The rows on which `reader` returns something other than the real reader.
 */
const redRows = (reader: typeof replayLayerOrder): string[] =>
  Object.keys(ROWS).filter((row) => !isDeepStrictEqual(read(row, reader), read(row)))

describe('AC-layer-order-guard-51: the scratch readers turn the criterion red', () => {
  it('M-own-position (each name judged at its own registration) reds rows a, b, d, e, f, g, j, k and o', () => {
    expect(redRows(mOwnPosition)).toEqual(['a', 'b', 'd', 'e', 'f', 'g', 'j', 'k', 'o'])
  })

  it('M-top-only (only top-level names compared) reds rows k and l', () => {
    expect(redRows(mTopOnly)).toEqual(['k', 'l'])
  })

  it('M-names-sibling (the result names the sibling, not the layer written) reds rows j and n', () => {
    expect(redRows(mNamesSibling)).toEqual(['j', 'n'])
  })
})

describe('AC-layer-order-guard-51: the brute-force reading of AC-layer-order-guard-48 is written apart from the reader', () => {
  const pages = generatedCases(0x5e_ed, 400)

  it('on 400 pages from seed 0x5eed, the reading differs from each name judged at its own registration on exactly 2', () => {
    const differing = pages.filter(
      (page) => !isDeepStrictEqual(mOwnPosition(entriesOfCase(page)), oracle(page)),
    )

    expect(differing).toHaveLength(2)
  })

  it('and the reader equals it on those pages', () => {
    const differing = pages.filter(
      (page) => !isDeepStrictEqual(replayLayerOrder(entriesOfCase(page)), oracle(page)),
    )

    expect(differing).toEqual([])
  })
})
