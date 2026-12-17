/**
 * AC-layer-order-guard-49: an `@import` after a rule that may end the `@import`s is possibly
 * present. The browser ignores it where it keeps the rule before it and loads it where it drops
 * that rule, and which rules an engine keeps differs by engine and version, so the reader judges
 * both. Each such rule is a condition of its own, never reported; an `@import` applies where every
 * such rule before it in its stylesheet is dropped, so the `@import`s after one rule load together.
 * The mutants each row names come from `helpers/layer-order-import-mutants.ts`.
 */
import { isDeepStrictEqual } from 'node:util'
import { describe, expect, it } from 'vitest'

import type { ImportedText, LayerOrder, LayerOrderEntry } from '../src/collect.ts'

import { replayLayerOrder } from '../src/collect.ts'
import { layersStatement } from './helpers/astro-readme.ts'
import {
  mClosingList,
  mEachImport,
  mLastRule,
  mLatePresent,
} from './helpers/layer-order-import-mutants.ts'
import { mNamesSibling } from './helpers/layer-order-sublayer-mutants.ts'

const S = layersStatement()
const BAD = `@layer components.consumer { .c {} }\n${S}`
const CC = '@layer components.consumer { .c {} }'

/**
 * Reads `s.css`, which holds Nave's statement, and `o.css`, which registers nothing of its own.
 */
const readImport = (url: string): ImportedText | undefined => {
  if (url === 's.css') return { stylesheet: 's.css', css: S }
  return url === 'o.css' ? { stylesheet: 'o.css', css: '.o {}' } : undefined
}

const sheet = (stylesheet: string, css: string): LayerOrderEntry => ({ stylesheet, css })

const O = "@import url('o.css') layer(overrides);"
const SI = "@import url('s.css');"

const ROWS: Readonly<Record<string, readonly LayerOrderEntry[]>> = {
  a: [sheet('page.css', `!!! {} ${O}\n${S}`)],
  b: [sheet('page.css', `.a { color: red } ${O}\n${S}`)],
  c: [sheet('a.css', `!!! {} ${SI}`), sheet('index.css', BAD)],
  d: [sheet('a.css', `@view-transition { navigation: auto } ${SI}`), sheet('index.css', BAD)],
  e: [sheet('a.css', `@position-try --p { top: 0 } ${O}`), sheet('index.css', S)],
  f: [sheet('a.css', `!!! {} ${SI} ${O}`), sheet('index.css', S)],
  g: [sheet('a.css', `!!! {} ${SI} .b {} ${O}`), sheet('index.css', S)],
  h: [sheet('page.css', `${S}\n.a {} ${O}`)],
  i: [sheet('a.css', `!!! {} ${SI}`), sheet('index.css', CC)],
}

type Reader = (
  entries: readonly LayerOrderEntry[],
  options?: { readonly readImport?: typeof readImport },
) => LayerOrder

const read = (row: string, reader: Reader = replayLayerOrder): LayerOrder =>
  reader(ROWS[row]!, { readImport })

describe('AC-layer-order-guard-49: an @import after a rule that may end the @imports is possibly present', () => {
  it('row a: an @import after a style rule every engine drops registers overrides first: inverted, no condition', () => {
    expect(read('a')).toMatchObject({ outcome: 'inverted', layer: 'overrides' })
    expect(read('a')).not.toHaveProperty('conditions')
  })

  // Row b documents the stated cost of reading a late @import as possibly present: every engine
  // keeps `.a` and ignores the @import, and the build still fails. A change here is a decision,
  // never a quiet fix.
  it('row b, the stated cost: after a style rule every engine keeps, the @import still counts: inverted at overrides, no condition', () => {
    expect(read('b')).toMatchObject({ outcome: 'inverted', layer: 'overrides' })
    expect(read('b')).not.toHaveProperty('conditions')
  })

  it.each(['c', 'd'])(
    'row %s: where the rule before the @import is kept, s.css is not loaded and index.css inverts',
    (row) => {
      expect(read(row)).toMatchObject({
        outcome: 'inverted',
        layer: 'components.consumer',
        stylesheet: 'index.css',
      })
    },
  )

  it('row e: after a listed block at-rule, the @import is possibly present: inverted at overrides in a.css', () => {
    expect(read('e')).toMatchObject({
      outcome: 'inverted',
      layer: 'overrides',
      stylesheet: 'a.css',
    })
  })

  it.each(['f', 'g', 'h'])('row %s holds', (row) => {
    expect(read(row).outcome).toBe('holds')
  })

  it('row i: holds with the count all, and is reported as registering some (the world where !!! {} is kept)', () => {
    expect(read('i')).toEqual({
      outcome: 'holds',
      count: 'all',
      registered: [
        'tokens.defaults',
        'tokens.presets',
        'reset',
        'atomic',
        'components.nave',
        'components.consumer',
        'overrides',
      ],
      partial: true,
    })
  })

  it('no inverted result carries a condition: the conditions these rules add are never reported', () => {
    for (const row of Object.keys(ROWS)) expect(read(row)).not.toHaveProperty('conditions')
  })

  it('the count and the registered names of every row are those of the world in which every such rule is dropped', () => {
    const rules = [
      '!!! {} ',
      '.a { color: red } ',
      '.a {} ',
      '.b {} ',
      '@view-transition { navigation: auto } ',
      '@position-try --p { top: 0 } ',
    ]
    for (const [row, entries] of Object.entries(ROWS)) {
      const { count, registered } = read(row)
      const dropped = entries.map((entry) =>
        'css' in entry
          ? { ...entry, css: rules.reduce((css, rule) => css.replaceAll(rule, ''), entry.css) }
          : entry,
      )
      const all = replayLayerOrder(dropped, { readImport })

      expect({ count, registered }, row).toEqual({ count: all.count, registered: all.registered })
    }
  })

  it('M-closing-list (the rule before) returns holds for rows a, b, d and e, and reds them', () => {
    for (const row of ['a', 'b', 'd', 'e'])
      expect(read(row, mClosingList).outcome, row).toBe('holds')
  })

  it('M-late-present (every late @import present) holds on row c and reports nothing as some on row i', () => {
    expect(read('c', mLatePresent).outcome).toBe('holds')
    expect(read('i', mLatePresent)).not.toHaveProperty('partial')
  })

  it('M-each-import (one condition per @import) reds row f', () => {
    expect(read('f', mEachImport).outcome).toBe('inverted')
  })

  it('M-last-rule (only the nearest rule before an @import dropped) reds row g', () => {
    expect(read('g', mLastRule).outcome).toBe('inverted')
  })
})

describe('AC-layer-order-guard-51: the scratch reader that names the sibling turns this criterion red', () => {
  it('M-names-sibling (the result names the sibling, not the layer written) reds rows c and d, which state components.consumer, and no other row', () => {
    const red = Object.keys(ROWS).filter(
      (row) => !isDeepStrictEqual(read(row, mNamesSibling), read(row)),
    )

    expect(red).toEqual(['c', 'd'])
    for (const row of red) expect(read(row, mNamesSibling)).toMatchObject({ layer: 'components' })
  })
})
