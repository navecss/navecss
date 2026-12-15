/**
 * Scratch readers for the criterion that the contents of a rule an engine may drop are possibly
 * present, and a `@layer` statement inside a style rule registers nothing: each reads such a rule
 * wrong in one stated way. None is shipped. Each is the real reader on a text rewritten so the
 * real reader reads what the mutant would, so every other rule of the reader is the real one. Not
 * a test file.
 */
import type { LayerOrder, LayerOrderEntry, LayerOrderOptions } from '../../src/collect.ts'

import { replayLayerOrder } from '../../src/collect.ts'
import { readSheet, type Sheet, type Statement } from '../../src/vite-css-blocks.ts'

type Reader = (entries: readonly LayerOrderEntry[], options?: LayerOrderOptions) => LayerOrder

/**
 * Where a `@layer` statement written in a text registers: here, nowhere, or where the engine
 * keeps it (`possible`).
 */
type Statements = 'dropped' | 'possible' | 'present'

/**
 * What a rule is: `style` for a style rule, else its at-rule name, lowercased.
 */
function kindOf(sheet: Sheet, statement: Statement): string {
  const token = sheet.tokens
    .slice(statement.from, statement.to)
    .find((each) => each.type !== 'whitespace-token' && each.type !== 'comment')
  return token?.type === 'at-keyword-token'
    ? (token.structured as { value: string }).value.toLowerCase()
    : 'style'
}

/**
 * The names a `@layer` statement lists.
 */
const namesOf = (text: string): string[] =>
  text
    .replace(/^\s*@layer\s+/, '')
    .replace(/;\s*$/, '')
    .split(',')
    .map((name) => name.trim())

interface Rewrite {
  /**
   * What replaces a `@layer` statement written where statements are `statements`.
   */
  readonly statement?: (names: readonly string[], statements: Statements) => string
  /**
   * Whether the contents of a rule of `kind` are written in place of the rule, where statements
   * are `statements`.
   */
  readonly isUnwrapped?: (kind: string, statements: Statements) => boolean
}

/**
 * `css` rewritten by `rewrite`, rule by rule, tracking where a `@layer` statement registers as the
 * reader does: nowhere inside a style rule, possibly under a `@scope` inside one.
 */
function rewritten(css: string, rewrite: Rewrite, statements: Statements = 'present'): string {
  const sheet = readSheet(css)
  return sheet
    .statements(0, sheet.tokens.length)
    .map((statement) => {
      const text = sheet.slice(statement.from, statement.to)
      if (statement.open === undefined)
        return kindOf(sheet, statement) === 'layer' && rewrite.statement
          ? rewrite.statement(namesOf(text), statements)
          : text
      const kind = kindOf(sheet, statement)
      let inner: Statements = statements
      if (kind === 'style') inner = 'dropped'
      else if (kind === 'scope') inner = statements === 'present' ? 'present' : 'possible'
      const contents = rewritten(sheet.slice(statement.open + 1, statement.close!), rewrite, inner)
      if (rewrite.isUnwrapped?.(kind, statements)) return contents
      return `${sheet.slice(statement.from, statement.open)}{ ${contents} }`
    })
    .join('\n')
}

/**
 * The real reader on `entries` with each readable text rewritten by `rewrite`.
 */
const readerOf =
  (rewrite: Rewrite): Reader =>
  (entries, options) =>
    replayLayerOrder(
      entries.map((entry) =>
        'css' in entry ? { ...entry, css: rewritten(entry.css, rewrite) } : entry,
      ),
      options,
    )

const asBlocks = (names: readonly string[]): string =>
  names.map((name) => `@layer ${name} {}`).join(' ')

/**
 * M-kept-always: the contents of a style rule, a `@scope` and a `@starting-style` apply in every
 * world, and a `@layer` statement inside a style rule counts.
 */
export const mKeptAlways: Reader = readerOf({
  isUnwrapped: (kind) => ['scope', 'starting-style', 'style'].includes(kind),
})

/**
 * M-statement-counts: the contents are possibly present, but a `@layer` statement inside a style
 * rule counts, as a block would.
 */
export const mStatementCounts: Reader = readerOf({
  statement: (names, statements) =>
    statements === 'dropped' ? asBlocks(names) : `@layer ${names.join(', ')};`,
})

/**
 * M-style-only: a style rule's contents are possibly present, a `@scope`'s and a
 * `@starting-style`'s always present (where no style rule holds them).
 */
export const mStyleOnly: Reader = readerOf({
  isUnwrapped: (kind, statements) =>
    statements === 'present' && (kind === 'scope' || kind === 'starting-style'),
})

/**
 * M-scope-present: a statement under a `@scope` inside a style rule is read as present.
 */
export const mScopePresent: Reader = readerOf({
  statement: (names, statements) =>
    statements === 'possible' ? asBlocks(names) : `@layer ${names.join(', ')};`,
})

/**
 * M-scope-dropped: a statement under a `@scope` inside a style rule is read as registering
 * nothing.
 */
export const mScopeDropped: Reader = readerOf({
  statement: (names, statements) =>
    statements === 'possible' ? '' : `@layer ${names.join(', ')};`,
})
