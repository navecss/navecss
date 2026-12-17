/**
 * The browser half of AC-layer-order-guard-50: the contents of a rule an engine may drop, and a
 * `@layer` statement written inside a style rule, in Chromium, Firefox and WebKit. A selector
 * decides whether an engine keeps a rule, and engines disagree on `:-moz-focusring` and
 * `::scroll-marker`; every engine drops a `@layer` statement inside a style rule. Each row mounts
 * one `<style>` per text, then the probe stylesheets, and reads the probe of the offending layer
 * (`probe-c` for rows a to e, g, j and l; `probe-o` for f, h and i). The reader runs on the same
 * texts, so its answer and each engine's are read side by side. Runs from
 * `vitest.browser.engines.config.ts` only.
 */
import { afterEach, describe, expect, it } from 'vitest'

import { replayLayerOrder } from '../../../src/layer-order.ts'
import {
  inThisEngine,
  LAYERS_CSS,
  layerVerdict,
  mount,
  unmount,
} from '../layer-order-engine-pages.ts'

afterEach(unmount)

const S = LAYERS_CSS
const BAD = `@layer components.consumer { .c {} }\n${S}`

/**
 * The seven names as `@layer` blocks in contract order.
 */
const SB = [
  'tokens.defaults',
  'tokens.presets',
  'reset',
  'atomic',
  'components.nave',
  'components.consumer',
  'overrides',
]
  .map((name) => `@layer ${name} {}`)
  .join(' ')

type Verdict = 'HOLDS' | 'INVERTED'

/**
 * Each row: its texts, the probe that reads it, what the engines compute (Chromium, Firefox,
 * WebKit, as measured), and what the reader says. Where an engine has since changed which of these
 * selectors it keeps, the row takes another selector with the same split.
 */
const ROWS: readonly (readonly [
  string,
  readonly string[],
  'probe-c' | 'probe-o',
  readonly [Verdict, Verdict, Verdict],
  'holds' | 'inverted',
])[] = [
  [
    'a',
    [`:-moz-focusring { ${SB} }`, BAD],
    'probe-c',
    ['INVERTED', 'HOLDS', 'INVERTED'],
    'inverted',
  ],
  [
    'b',
    [`::scroll-marker { ${SB} }`, BAD],
    'probe-c',
    ['HOLDS', 'INVERTED', 'INVERTED'],
    'inverted',
  ],
  [
    'c',
    [`@scope (:-moz-focusring) { ${SB} }`, BAD],
    'probe-c',
    ['INVERTED', 'HOLDS', 'INVERTED'],
    'inverted',
  ],
  ['d', [`.a { ${S} }`, BAD], 'probe-c', ['INVERTED', 'INVERTED', 'INVERTED'], 'inverted'],
  [
    'e',
    [`.a { @starting-style { ${S} } }`, BAD],
    'probe-c',
    ['INVERTED', 'INVERTED', 'INVERTED'],
    'inverted',
  ],
  ['f', [`.a { @layer overrides; } ${S}`], 'probe-o', ['HOLDS', 'HOLDS', 'HOLDS'], 'holds'],
  [
    'g',
    [`.a { @scope (.b) { ${S} @layer components.consumer { .p {} } } }`, S],
    'probe-c',
    ['HOLDS', 'INVERTED', 'HOLDS'],
    'inverted',
  ],
  [
    'h',
    [`.a { @scope (.b) { @layer overrides; } } ${S}`],
    'probe-o',
    ['INVERTED', 'HOLDS', 'INVERTED'],
    'inverted',
  ],
  [
    'i',
    [`:-moz-focusring { @layer overrides { .o {} } } ${S}`],
    'probe-o',
    ['HOLDS', 'INVERTED', 'HOLDS'],
    'inverted',
  ],
  // Row j documents the stated cost: every engine keeps `.a` and holds the page, and the reader
  // fails it. Changing it changes documented behaviour, so it is never a quiet fix.
  ['j', [`.a { ${SB} }`, BAD], 'probe-c', ['HOLDS', 'HOLDS', 'HOLDS'], 'inverted'],
  // Row l documents the stated cost in the engines measured: an engine of the browser floor
  // (Firefox 128) does not know `@starting-style` and drops it, which none of these three does.
  ['l', [`@starting-style { ${SB} }`, BAD], 'probe-c', ['HOLDS', 'HOLDS', 'HOLDS'], 'inverted'],
]

describe('AC-layer-order-guard-50: the engines compute each row as measured, and the reader answers as the spec says', () => {
  it.each(ROWS)('row %s', (...row) => {
    const [, texts, probe, cells, reads] = row
    mount(texts)

    expect(layerVerdict(probe)).toBe(inThisEngine(cells))
    expect(
      replayLayerOrder(texts.map((css, index) => ({ stylesheet: `text-${index}`, css }))).outcome,
    ).toBe(reads)
  })

  it('control: a text holding the statement ahead of the row holds in every engine, as the reader says', () => {
    for (const [, texts, probe] of ROWS) {
      mount([S, ...texts])

      expect(layerVerdict(probe)).toBe('HOLDS')
      expect(
        replayLayerOrder([S, ...texts].map((css, index) => ({ stylesheet: `text-${index}`, css })))
          .outcome,
      ).toBe('holds')
      unmount()
    }
  })
})
