/**
 * Scratch readers for the criterion that an `@import` after a rule that may end the `@import`s is
 * possibly present: each reads such an `@import` wrong in one stated way. None is shipped. Each is
 * the real reader with one piece changed: what it is given, or the conditions it reads off the
 * registrations it finds. Not a test file.
 */
import type { LayerOrder, LayerOrderEntry, LayerOrderOptions } from '../../src/collect.ts'
import type { Found } from '../../src/layer-order-types.ts'

import { isBlankToken, layerNames } from '../../src/layer-order-import.ts'
import { judgeEveryWorld } from '../../src/layer-order-worlds.ts'
import { foundIn } from '../../src/layer-order.ts'
import { readSheet, type Sheet, type Statement } from '../../src/vite-css-blocks.ts'

type Reader = (entries: readonly LayerOrderEntry[], options?: LayerOrderOptions) => LayerOrder

/**
 * The reader's key for the condition that the browser drops the rules before a late `@import`.
 */
const DROPPED = 'dropped '

/**
 * The reader on `entries`, each registration's conditions changed by `change` first.
 */
function withKeys(
  entries: readonly LayerOrderEntry[],
  options: LayerOrderOptions | undefined,
  change: (keys: readonly string[], item: Extract<Found, { kind: 'layer' }>) => string[],
): LayerOrder {
  const found = foundIn(entries, options).map((item): Found =>
    item.kind === 'layer' ? { ...item, unprinted: change(item.unprinted, item) } : item,
  )
  return judgeEveryWorld(found)
}

/**
 * M-late-present: reads every `@import` after a rule that may end the `@import`s as present, in
 * every world.
 */
export const mLatePresent: Reader = (entries, options) =>
  withKeys(entries, options, (keys) => keys.filter((key) => !key.startsWith(DROPPED)))

/**
 * M-each-import: gives each stylesheet a late `@import` reaches a condition of its own, so two
 * `@import`s after one rule load apart.
 */
export const mEachImport: Reader = (entries, options) =>
  withKeys(entries, options, (keys, item) =>
    keys.map((key) => (key.startsWith(DROPPED) ? `${key} ${item.stylesheet}` : key)),
  )

/**
 * M-last-rule: an `@import` needs only the nearest rule before it dropped, not every one.
 */
export const mLastRule: Reader = (entries, options) =>
  withKeys(entries, options, (keys) => {
    const dropped = keys.filter((key) => key.startsWith(DROPPED))
    return [...keys.filter((key) => !key.startsWith(DROPPED)), ...dropped.slice(-1)]
  })

/**
 * The block at-rules the reader kept before the browser's reading of a late `@import` was ruled:
 * after one of them, as after a style rule, `@namespace` or a valid `@layer` block, it ignored the
 * `@import`.
 */
const OLD_CLOSING = new Set([
  '-webkit-keyframes',
  'container',
  'counter-style',
  'font-face',
  'font-feature-values',
  'font-palette-values',
  'keyframes',
  'media',
  'page',
  'position-try',
  'property',
  'scope',
  'starting-style',
  'supports',
])

/**
 * The first token of a statement that is not blank, `<!--` or `-->`.
 */
function headOf(sheet: Sheet, statement: Statement): number {
  let index = statement.from
  while (index < statement.to) {
    const token = sheet.tokens[index]!
    if (!isBlankToken(token) && token.type !== 'CDO-token' && token.type !== 'CDC-token') break
    index += 1
  }
  return index
}

/**
 * The lowercased at-rule name a statement opens with, or `undefined` for a style rule.
 */
function nameOf(sheet: Sheet, statement: Statement): string | undefined {
  const token = sheet.tokens[headOf(sheet, statement)]
  return token?.type === 'at-keyword-token'
    ? (token.structured as { value: string }).value.toLowerCase()
    : undefined
}

/**
 * Whether the old rule kept the `@import`s open after `statement`.
 */
function isKeptOpen(sheet: Sheet, statement: Statement): boolean {
  const name = nameOf(sheet, statement)
  if (name === undefined || name === 'namespace') return false
  if (statement.open === undefined) return true
  if (name !== 'layer') return !OLD_CLOSING.has(name)
  const prelude = sheet.tokens
    .slice(headOf(sheet, statement) + 1, statement.open)
    .filter((token) => token.type !== 'semicolon-token')
  const names = layerNames(prelude)
  return names === undefined || names.length > 1
}

/**
 * `css` without the `@import`s the old rule ignored.
 */
function withoutIgnored(css: string): string {
  const sheet = readSheet(css)
  let isOpen = true
  const kept: string[] = []
  for (const statement of sheet.statements(0, sheet.tokens.length)) {
    if (isOpen || nameOf(sheet, statement) !== 'import')
      kept.push(sheet.slice(statement.from, statement.to))
    isOpen &&= isKeptOpen(sheet, statement)
  }
  return kept.join('\n')
}

/**
 * M-closing-list: the rule before an `@import` after rules was ruled. It ignores an `@import`
 * after a style rule, `@namespace`, a valid `@layer` block or a listed block at-rule, and reads one
 * after any other rule as present in every world.
 */
export const mClosingList: Reader = (entries, options) => {
  const readImport = options?.readImport
  const changed: LayerOrderOptions = {
    readImport: (url, stylesheet) => {
      const text = readImport?.(url, stylesheet)
      return text && 'css' in text ? { ...text, css: withoutIgnored(text.css) } : text
    },
  }
  const texts = entries.map((entry) =>
    'css' in entry ? { ...entry, css: withoutIgnored(entry.css) } : entry,
  )
  return mLatePresent(texts, changed)
}
