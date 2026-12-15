/**
 * AC-layer-order-guard-50: the contents of a rule an engine may drop are possibly present, and a
 * `@layer` statement inside a style rule registers nothing. An engine drops a style rule or a
 * `@scope` whose selector it rejects, which differs by engine, and an engine inside the browser
 * floor does not know `@scope` or `@starting-style`. So each such rule is a condition of its own,
 * that the browser keeps it, never reported. Every engine drops a `@layer` statement written inside
 * a style rule; under a `@scope` that sits inside one the engines differ, so that statement is
 * possibly present. The mutants each row names come from `helpers/layer-order-rule-mutants.ts`; the
 * browser half is `browser/engines/layer-order-rules.engines.test.ts`.
 */
import { isDeepStrictEqual } from 'node:util'
import { describe, expect, it } from 'vitest'

import type { LayerOrder, LayerOrderEntry } from '../src/collect.ts'

import { replayLayerOrder } from '../src/collect.ts'
import {
  mKeptAlways,
  mScopeDropped,
  mScopePresent,
  mStatementCounts,
  mStyleOnly,
} from './helpers/layer-order-rule-mutants.ts'
import { BAD, NAMES, RULE_ROWS, S, sheet } from './helpers/layer-order-rule-rows.ts'

const read = (row: string): LayerOrder => replayLayerOrder(RULE_ROWS[row]!)

/**
 * The rows a text holding `S` ahead of them makes hold: row i with `S` ahead of its rule, and the
 * rest with a text holding `S` ahead of `a.css`.
 */
function withStatementFirst(row: string): readonly LayerOrderEntry[] {
  if (row === 'i') return [sheet('page.css', `${S} :-moz-focusring { @layer overrides { .o {} } }`)]
  return [sheet('first.css', S), ...RULE_ROWS[row]!]
}

describe('AC-layer-order-guard-50: the contents of a rule an engine may drop are possibly present', () => {
  it.each(['a', 'b', 'c', 'j', 'l'])(
    'row %s: the seven names in blocks inside a rule that may be dropped, then a stylesheet that registers components.consumer first: inverted at components.consumer in index.css',
    (row) => {
      expect(read(row)).toMatchObject({
        outcome: 'inverted',
        layer: 'components.consumer',
        stylesheet: 'index.css',
      })
    },
  )

  it.each(['d', 'e'])(
    'row %s: a statement inside a style rule registers nothing: inverted at components.consumer in index.css',
    (row) => {
      expect(read(row)).toMatchObject({
        outcome: 'inverted',
        layer: 'components.consumer',
        stylesheet: 'index.css',
      })
    },
  )

  it('row f: a @layer statement inside a style rule registers nothing, so the page holds with the count all', () => {
    expect(read('f')).toEqual({ outcome: 'holds', count: 'all', registered: NAMES })
  })

  it('row g: a statement under a @scope in a style rule is possibly present: where it alone is dropped the block registers components.consumer first', () => {
    expect(read('g')).toMatchObject({
      outcome: 'inverted',
      layer: 'components.consumer',
      stylesheet: 'a.css',
    })
  })

  it('row h: the same statement counts where every condition holds: inverted at overrides', () => {
    expect(read('h')).toMatchObject({ outcome: 'inverted', layer: 'overrides' })
  })

  it('row i: a @layer block inside a rule that may be dropped counts where every condition holds: inverted at overrides', () => {
    expect(read('i')).toMatchObject({ outcome: 'inverted', layer: 'overrides' })
  })

  // Row j documents the stated cost of reading the contents of a style rule as possibly present:
  // every engine keeps `.a`, and the build still fails. Changing it changes documented
  // behaviour, so it is never a quiet fix.
  it('row j, the stated cost: every engine keeps .a and holds the page, and the build still fails (inverted at components.consumer)', () => {
    expect(read('j')).toMatchObject({ outcome: 'inverted', layer: 'components.consumer' })
  })

  it('row k: a statement in a style rule registers nothing, so only components.consumer is registered: holds, the count some, reported as some', () => {
    expect(read('k')).toEqual({
      outcome: 'holds',
      count: 'some',
      registered: ['components.consumer'],
      partial: true,
    })
  })

  // Row l documents the stated cost for @starting-style: an engine of the browser floor (Firefox
  // 128) does not know it, and the three engines measured keep it, so the build fails a page they
  // hold. Changing it changes documented behaviour, so it is never a quiet fix.
  it('row l, the stated cost (in the engines measured): @starting-style is kept, and the build still fails (inverted at components.consumer)', () => {
    expect(read('l')).toMatchObject({ outcome: 'inverted', layer: 'components.consumer' })
  })

  it('no inverted result carries a condition: the conditions these rules add are never reported', () => {
    for (const row of Object.keys(RULE_ROWS))
      expect(read(row), row).not.toHaveProperty('conditions')
  })

  it('the count and the registered names of every row are those of the world where every condition holds, a dropped statement registering nothing there', () => {
    const contract = { count: 'all', registered: NAMES }
    const consumerFirst = [
      'components.consumer',
      'tokens.defaults',
      'tokens.presets',
      'reset',
      'atomic',
      'components.nave',
      'overrides',
    ]
    const overridesFirst = [
      'overrides',
      'tokens.defaults',
      'tokens.presets',
      'reset',
      'atomic',
      'components.nave',
      'components.consumer',
    ]
    const expected: Record<string, { count: string; registered: readonly string[] }> = {
      a: contract,
      b: contract,
      c: contract,
      d: { count: 'all', registered: consumerFirst },
      e: { count: 'all', registered: consumerFirst },
      f: contract,
      g: contract,
      h: { count: 'all', registered: overridesFirst },
      i: { count: 'all', registered: overridesFirst },
      j: contract,
      k: { count: 'some', registered: ['components.consumer'] },
      l: contract,
    }

    for (const [row, { count, registered }] of Object.entries(expected)) {
      const result = read(row)

      expect({ count: result.count, registered: result.registered }, row).toEqual({
        count,
        registered,
      })
    }
  })

  it('control: rows a to e, g, j and l with a text holding the statement ahead of a.css hold, and so does row i with the statement ahead of its rule, with nothing to report', () => {
    for (const row of ['a', 'b', 'c', 'd', 'e', 'g', 'i', 'j', 'l'])
      expect(replayLayerOrder(withStatementFirst(row)), row).toEqual({
        outcome: 'holds',
        count: 'all',
        registered: NAMES,
      })
  })

  it('control: a block nested in a style rule that comes after the statement registers nothing new, so it changes no verdict', () => {
    expect(
      replayLayerOrder([sheet('page.css', `${S} .card { @layer components.consumer { .x {} } }`)]),
    ).toEqual({ outcome: 'holds', count: 'all', registered: NAMES })
  })
})

/**
 * The rows on which `reader` returns something other than the real reader.
 */
const redRows = (reader: typeof replayLayerOrder): string[] =>
  Object.keys(RULE_ROWS).filter(
    (row) => !isDeepStrictEqual(reader(RULE_ROWS[row]!), replayLayerOrder(RULE_ROWS[row]!)),
  )

describe('AC-layer-order-guard-50: the scratch readers turn the criterion red', () => {
  it('M-kept-always (the contents of every such rule apply in every world, a statement counts) reds rows a, b, c, d, e, f, g, j, k and l', () => {
    expect(redRows(mKeptAlways)).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'j', 'k', 'l'])
  })

  it('M-statement-counts (the contents possibly present, but a statement in a style rule counts) reds rows d, e, f and k', () => {
    expect(redRows(mStatementCounts)).toEqual(['d', 'e', 'f', 'k'])
  })

  it('M-style-only (a style rule’s contents possibly present, a @scope’s and a @starting-style’s always present) reds rows c and l', () => {
    expect(redRows(mStyleOnly)).toEqual(['c', 'l'])
  })

  it('M-scope-present (a statement under a @scope in a style rule read as present) reds row g', () => {
    expect(redRows(mScopePresent)).toEqual(['g'])
  })

  it('M-scope-dropped (that statement read as registering nothing) reds rows g and h', () => {
    expect(redRows(mScopeDropped)).toEqual(['g', 'h'])
  })
})

/**
 * One stylesheet holding `css`, read.
 */
const page = (css: string): LayerOrder => replayLayerOrder([sheet('page.css', css)])

describe('AC-layer-order-guard-50: where a @layer statement registers, read as Chromium, Firefox and WebKit read it', () => {
  it.each([
    ['a top-level @scope', `@scope (.a) { @layer overrides; } ${S}`],
    ['a top-level @starting-style', `@starting-style { @layer overrides; } ${S}`],
  ])('a statement directly inside %s registers: inverted at overrides', (_rule, css) => {
    expect(page(css)).toMatchObject({ outcome: 'inverted', layer: 'overrides' })
  })

  it.each([
    ['@media', `.a { @media screen { @layer overrides; } } ${S}`],
    ['@supports', `.a { @supports (display: block) { @layer overrides; } } ${S}`],
  ])(
    'a statement inside %s inside a style rule registers nothing: holds, the count all',
    (_rule, css) => {
      expect(page(css)).toEqual({ outcome: 'holds', count: 'all', registered: NAMES })
    },
  )

  // Like rows j and l, these document the stated cost of reading the contents of a @scope or a
  // @starting-style as possibly present, for the statement rather than the blocks: the three
  // engines measured hold each page, and the build still fails. Changing either changes documented
  // behaviour, so it is never a quiet fix.
  it.each([
    ['@scope (.a)', `@scope (.a) { ${S} }`],
    ['@starting-style', `@starting-style { ${S} }`],
  ])(
    'the stated cost: the statement inside %s, then a stylesheet that registers components.consumer first, still fails (inverted at components.consumer in index.css)',
    (_rule, css) => {
      expect(replayLayerOrder([sheet('a.css', css), sheet('index.css', BAD)])).toMatchObject({
        outcome: 'inverted',
        layer: 'components.consumer',
        stylesheet: 'index.css',
      })
    },
  )
})
