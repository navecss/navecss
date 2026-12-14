/**
 * The scratch readers of AC-layer-order-guard-48 turn it red: one that keeps the first registration
 * of each name whatever it sits under (judging only the world where every condition holds), and
 * one that keeps or drops each conditional registration on its own rather than each condition.
 * Each is built on the reader's own parts in `helpers/layer-order-world-mutants.ts`.
 */
import { isDeepStrictEqual } from 'node:util'
import { describe, expect, it } from 'vitest'

import type { LayerOrder, LayerOrderEntry } from '../src/collect.ts'

import { replayLayerOrder } from '../src/collect.ts'
import { layersStatement } from './helpers/astro-readme.ts'
import { mEachRegistration, mFirstOnly } from './helpers/layer-order-world-mutants.ts'
import { generatedCases } from './helpers/layer-order-worlds-cases.ts'
import { entriesOfCase, oracle } from './helpers/layer-order-worlds-oracle.ts'

const S = layersStatement()
const BAD = `@layer components.consumer { .c {} }\n${S}`

const sheet = (stylesheet: string, css: string, conditions?: readonly string[]): LayerOrderEntry =>
  conditions === undefined ? { stylesheet, css } : { stylesheet, css, conditions }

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
    { stylesheet: 'https://cdn.example.test/f.css', unreadable: true },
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

type Reader = (entries: readonly LayerOrderEntry[]) => LayerOrder

/**
 * The rows on which `reader` returns something other than the real reader.
 */
const redRows = (reader: Reader): string[] =>
  Object.keys(ROWS).filter(
    (row) => !isDeepStrictEqual(reader(ROWS[row]!), replayLayerOrder(ROWS[row]!)),
  )

describe('AC-layer-order-guard-48: the scratch readers turn the criterion red', () => {
  it('M-first-only (the world where every condition holds, alone) reds rows a, b, c, f, g and h', () => {
    expect(redRows(mFirstOnly)).toEqual(['a', 'b', 'c', 'f', 'g', 'h'])
  })

  it('M-each-registration (a world per registration, not per condition) reds rows d and e', () => {
    expect(redRows(mEachRegistration).filter((row) => row === 'd' || row === 'e')).toEqual([
      'd',
      'e',
    ])
  })

  it('M-first-only disagrees with the brute-force reading on generated pages', () => {
    const pages = generatedCases(0x5e_ed, 400)

    expect(
      pages.filter((page) => !isDeepStrictEqual(mFirstOnly(entriesOfCase(page)), oracle(page)))
        .length,
    ).toBeGreaterThan(5)
  })
})
