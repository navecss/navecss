/**
 * The stylesheet of AC-layer-order-statement-05, with what core's PostCSS plugin gave for it before
 * it wrote an order statement, typed here: the output, each `@nave` finding with its place, and
 * where each rule of the output came from. Core's tests and prune's compare with these. Not a test
 * file and registers no tests.
 */
import type { Result } from 'postcss'

import postcss from 'postcss'
import { SourceMapConsumer, SourceMapGenerator } from 'source-map'

import { STATEMENT } from './layer-order-statement-rows.ts'

const crlf = (lines: readonly string[]): string => lines.join('\r\n')

/**
 * CRLF line endings, a comment, an `@layer components.consumer` block with a valid `@nave`, an
 * unknown atom and a `@nave` that raises an order warning, and a rule after it.
 */
export const DIAGNOSTIC_CSS = crlf([
  '/* card */',
  '@layer components.consumer {',
  '  .a {',
  '    @nave flex;',
  '    @nave nope;',
  '  }',
  '',
  '  .b {',
  '    @nave hideDesktopUp;',
  '    display: flex;',
  '  }',
  '}',
  '',
  '.after {',
  '  color: red;',
  '}',
  '',
])

const OUTPUT_BEFORE = crlf([
  '/* card */',
  '@layer components.consumer {',
  '  .a {',
  '    display: flex;',
  '  }',
  '',
  '  .b {',
  '    @media (width >= 75em) {',
  '      & {',
  '        display: none;',
  '      }',
  '    }',
  '    & {',
  '    display: flex;',
  '    }',
  '  }',
  '}',
  '',
  '.after {',
  '  color: red;',
  '}',
  '',
])

/**
 * The output, with the statement inserted ahead of the block and nothing else changed.
 */
export const DIAGNOSTIC_OUTPUT = OUTPUT_BEFORE.replace(
  '@layer components.consumer',
  () => `${STATEMENT}@layer components.consumer`,
)

export interface PlacedFinding {
  readonly opens: string
  readonly line: number
  readonly column: number
}

/**
 * The one problem of the stylesheet, and the one order warning, by how each text opens.
 */
export const UNKNOWN_ATOM: PlacedFinding = {
  opens:
    '@nave: unknown atom "nope". If it is an atom of your own, pass it in the extend option.\nAvailable: every atom in ',
  line: 5,
  column: 11,
}
export const ORDER_WARNING: PlacedFinding = {
  opens:
    '@nave: display: flex comes after "hideDesktopUp", so under @media (width >= 75em) display is flex, not none.',
  line: 10,
  column: 5,
}

/**
 * Whether a finding is the expected one: its place, and how its text opens.
 */
export function isFinding(
  found: { readonly column: number; readonly line: number; readonly text: string },
  { opens, line, column }: PlacedFinding,
): boolean {
  return found.line === line && found.column === column && found.text.startsWith(opens)
}

/**
 * A rule of the output by its text, and the line and column of the source it came from, both from
 * one.
 */
type Place = readonly [rule: string, line: number, column: number]

/**
 * Where each rule of the output came from, in document order, the statement first: it comes from
 * the rule it precedes.
 */
export const RULE_PLACES: readonly Place[] = [
  [STATEMENT.slice(0, -1), 2, 1],
  ['@layer components.consumer', 2, 1],
  ['.a', 3, 3],
  ['.b', 8, 3],
  ['@media (width >= 75em)', 9, 5],
  ['&', 9, 5],
  ['&', 9, 5],
  ['.after', 14, 1],
]

/**
 * The same places in a source whose every line is ten lines below the stylesheet's.
 */
export const tenLinesDown = (places: readonly Place[]): Place[] =>
  places.map(([name, line, column]) => [name, line + 10, column])

/**
 * A map from a second source, `card.scss`, whose every line is ten lines below the stylesheet's.
 */
export function incomingMap(): string {
  const map = new SourceMapGenerator({ file: 'card.css' })
  for (const [index, line] of DIAGNOSTIC_CSS.split('\r\n').entries()) {
    for (let column = 0; column < line.length; column += 1) {
      map.addMapping({
        source: 'card.scss',
        original: { line: index + 11, column },
        generated: { line: index + 1, column },
      })
    }
  }
  return map.toString()
}

/**
 * Where the result's map places the start of each of its rules, with the source it names.
 */
export async function placesOf(result: Result): Promise<{ places: Place[]; sources: string[] }> {
  const starts: [string, { column: number; line: number }][] = []
  postcss.parse(result.css).walk((node) => {
    if (node.type !== 'rule' && node.type !== 'atrule') return
    const name = node.type === 'rule' ? node.selector : `@${node.name} ${node.params}`
    starts.push([name, node.source!.start!])
  })
  // eslint-disable-next-line unicorn/no-null -- the library's word for a map that names no address of its own
  return SourceMapConsumer.with(result.map.toString(), null, (consumer) => {
    const sources = new Set<string>()
    const places = starts.map(([name, start]): Place => {
      const from = consumer.originalPositionFor({ line: start.line, column: start.column - 1 })
      sources.add(from.source ?? '<none>')
      return [name, from.line ?? 0, (from.column ?? -1) + 1]
    })
    return { places, sources: [...sources] }
  })
}
