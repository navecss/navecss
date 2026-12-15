/**
 * The browser half of AC-layer-order-guard-51: a page is judged on the order the browser computes,
 * where a parent's first registration places all of its sublayers, in Chromium, Firefox and WebKit.
 * Each row mounts one `<style>` per text, then a probe stylesheet that tests each adjacent pair of
 * the contract's seven names: the page HOLDS when all six pairs do. The reader runs on the same
 * texts, so its answer and the engines' are read side by side. Runs from
 * `vitest.browser.engines.config.ts` only.
 */
import { afterEach, describe, expect, it } from 'vitest'

import { replayLayerOrder } from '../../../src/layer-order.ts'
import { LAYERS_CSS, mount, pairVerdict, underPrint, unmount } from '../layer-order-engine-pages.ts'

afterEach(unmount)

const S = LAYERS_CSS
const P = '@layer tokens, reset, atomic, components, overrides;'
const PB =
  '@layer tokens {} @layer reset {} @layer atomic {} @layer components {} @layer overrides {}'

type Verdict = 'HOLDS' | 'INVERTED'

/**
 * Each row: its texts, what the engines compute on screen, the same under print emulation where
 * the row says (the same as on screen where it does not), and what the reader says. The three
 * engines agree on every row.
 */
const ROWS: readonly (readonly [
  string,
  readonly string[],
  Verdict,
  Verdict,
  'holds' | 'inverted',
])[] = [
  ['a', [`${P} ${S}`], 'HOLDS', 'HOLDS', 'holds'],
  ['b', [P, S], 'HOLDS', 'HOLDS', 'holds'],
  ['c', [`@layer tokens; ${S}`], 'HOLDS', 'HOLDS', 'holds'],
  ['d', [`@layer tokens, reset; ${S}`], 'HOLDS', 'HOLDS', 'holds'],
  ['e', [`${PB} ${S}`], 'HOLDS', 'HOLDS', 'holds'],
  [
    'f',
    [`${P} @layer components.nave, components.consumer, tokens.defaults, tokens.presets;`],
    'HOLDS',
    'HOLDS',
    'holds',
  ],
  ['g', [`@media print { ${P} } ${S}`], 'HOLDS', 'HOLDS', 'holds'],
  ['h', [`@layer components; ${S}`], 'INVERTED', 'INVERTED', 'inverted'],
  ['i', ['@layer components, reset;', S], 'INVERTED', 'INVERTED', 'inverted'],
  [
    'j',
    [`@layer tokens, reset; @layer components.consumer; ${S}`],
    'INVERTED',
    'INVERTED',
    'inverted',
  ],
  ['k', [`${P} @layer components.consumer; ${S}`], 'INVERTED', 'INVERTED', 'inverted'],
  ['l', [`@layer tokens; @layer tokens.presets; ${S}`], 'INVERTED', 'INVERTED', 'inverted'],
  // Row m documents the residual: the registration under `@media print` is counted whether or not
  // print holds where the page is viewed, so the reader fails a page every screen holds.
  ['m', [`@media print { @layer components; } ${S}`], 'HOLDS', 'INVERTED', 'inverted'],
  ['n', [`@layer components.nave; ${S}`], 'INVERTED', 'INVERTED', 'inverted'],
  [
    'o',
    [`@media print { @layer tokens, reset; } @layer reset; ${S}`],
    'INVERTED',
    'HOLDS',
    'inverted',
  ],
]

const entriesOf = (texts: readonly string[]): { css: string; stylesheet: string }[] =>
  texts.map((css, index) => ({ stylesheet: `text-${index}`, css }))

describe('AC-layer-order-guard-51: the engines compute each row as measured, the same in all three, and the reader answers as the spec says', () => {
  it.each(ROWS)('row %s on screen', (...row) => {
    const [, texts, screen, , reads] = row
    mount(texts)

    expect(pairVerdict()).toBe(screen)
    expect(replayLayerOrder(entriesOf(texts)).outcome).toBe(reads)
  })

  it.each(ROWS.filter(([row]) => ['g', 'm', 'o'].includes(row)))(
    'row %s under print emulation',
    async (_row, texts, _screen, print) => {
      mount(texts)

      expect(await underPrint(pairVerdict)).toBe(print)
    },
  )
})
