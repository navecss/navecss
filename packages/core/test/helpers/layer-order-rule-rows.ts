/**
 * The rows of AC-layer-order-guard-50: the texts each reads, shared by the rows and by the scratch
 * readers that are red on them. Not a test file.
 */
import type { LayerOrderEntry } from '../../src/collect.ts'

import { layersStatement } from './astro-readme.ts'

export const S = layersStatement()
export const BAD = `@layer components.consumer { .c {} }\n${S}`
export const CC = '@layer components.consumer { .c {} }'

export const NAMES = [
  'tokens.defaults',
  'tokens.presets',
  'reset',
  'atomic',
  'components.nave',
  'components.consumer',
  'overrides',
]

/**
 * The seven names as `@layer` blocks in contract order.
 */
const SB = NAMES.map((name) => `@layer ${name} {}`).join(' ')

export const sheet = (stylesheet: string, css: string): LayerOrderEntry => ({ stylesheet, css })

export const RULE_ROWS: Readonly<Record<string, readonly LayerOrderEntry[]>> = {
  a: [sheet('a.css', `:-moz-focusring { ${SB} }`), sheet('index.css', BAD)],
  b: [sheet('a.css', `::scroll-marker { ${SB} }`), sheet('index.css', BAD)],
  c: [sheet('a.css', `@scope (:-moz-focusring) { ${SB} }`), sheet('index.css', BAD)],
  d: [sheet('a.css', `.a { ${S} }`), sheet('index.css', BAD)],
  e: [sheet('a.css', `.a { @starting-style { ${S} } }`), sheet('index.css', BAD)],
  f: [sheet('page.css', `.a { @layer overrides; } ${S}`)],
  g: [
    sheet('a.css', `.a { @scope (.b) { ${S} @layer components.consumer { .p {} } } }`),
    sheet('index.css', S),
  ],
  h: [sheet('page.css', `.a { @scope (.b) { @layer overrides; } } ${S}`)],
  i: [sheet('page.css', `:-moz-focusring { @layer overrides { .o {} } } ${S}`)],
  j: [sheet('a.css', `.a { ${SB} }`), sheet('index.css', BAD)],
  k: [sheet('a.css', `:root { ${S} }`), sheet('b.css', CC)],
  l: [sheet('a.css', `@starting-style { ${SB} }`), sheet('index.css', BAD)],
}
