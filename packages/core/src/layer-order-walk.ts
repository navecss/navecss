/**
 * Replays the layers a stylesheet registers, in the order the browser registers them, and records
 * each new registration of one of Nave's names or their parents. It reads the syntax, never the
 * bytes of the order statement: a minifier that rewrites the statement into blocks changes nothing
 * here. A `@layer` inside `@media`, `@supports` or `@container` registers whenever its condition
 * holds, so it counts, with the condition kept as written; one nested in a style rule or `@scope`
 * counts with no condition of its own. An `@import` registers at its position, and is read only
 * where the browser reads it: before any rule other than `@charset` and `@layer` statements.
 */
import type { Token } from './directive/tokenizer.ts'
import type { Found, LayerOrderOptions } from './layer-order-types.ts'
import type { Sheet, Statement } from './vite-css-blocks.ts'

import { isNaveName } from './layer-order-contract.ts'
import { isBlankToken, readImport, textOf } from './layer-order-import.ts'
import { readSheet } from './vite-css-blocks.ts'

const CONDITIONAL = new Set(['container', 'media', 'supports'])
const PASSING = new Set(['scope', 'starting-style'])
const NAVE_PARENTS = new Set(['components', 'tokens'])

/**
 * Where a statement sits: the layer it is nested in, the conditions around it, and the stylesheet.
 */
interface Place {
  readonly prefix: readonly string[]
  readonly conditions: readonly string[]
  readonly stylesheet: string
  /**
   * The stylesheets being read, outermost first, so an `@import` cycle ends.
   */
  readonly chain: readonly string[]
}

/**
 * The state of one replay over a page.
 */
export interface Replay {
  readonly found: Found[]
  readonly registered: Set<string>
  readonly options: LayerOrderOptions
  anonymous: number
}

/**
 * Registers the layer `segments` names at `place`: each of its ancestors first, then itself. The
 * deepest of them that is one of Nave's names or their parents and is new is recorded.
 */
function register(replay: Replay, segments: readonly string[], place: Place): void {
  let named: string | undefined
  for (let length = 1; length <= segments.length; length += 1) {
    const path = segments.slice(0, length).join('.')
    if (replay.registered.has(path)) continue
    replay.registered.add(path)
    if (isNaveName(path)) named = path
  }
  if (named !== undefined)
    replay.found.push({
      kind: 'layer',
      name: named,
      stylesheet: place.stylesheet,
      conditions: place.conditions,
    })
}

/**
 * The layer names of a `@layer` prelude, each as its segments.
 */
function layerNames(tokens: readonly Token[]): string[][] {
  const text = textOf(tokens).replaceAll(' ', '')
  return text === '' ? [] : text.split(',').map((name) => name.split('.'))
}

/**
 * A segment no author can write, for an anonymous layer.
 */
function anonymous(replay: Replay): string {
  replay.anonymous += 1
  return `\0${replay.anonymous}`
}

/**
 * The first token of `[from, to)` that carries meaning, skipping the `<!--` and `-->` a stylesheet
 * may hold at its top level.
 */
function firstToken(sheet: Sheet, from: number, to: number): number {
  let index = from
  while (index < to) {
    const token = sheet.tokens[index]!
    if (!isBlankToken(token) && token.type !== 'CDO-token' && token.type !== 'CDC-token') break
    index += 1
  }
  return index
}

/**
 * Reads a `@layer` rule: a statement registers each name, a block registers its one name and its
 * contents nest under it.
 */
function readLayerRule(replay: Replay, sheet: Sheet, statement: Statement, place: Place): void {
  const head = firstToken(sheet, statement.from, statement.to) + 1
  const end = statement.open ?? statement.to
  const names = layerNames(
    sheet.tokens.slice(head, end).filter((t) => t.type !== 'semicolon-token'),
  )
  if (statement.open === undefined) {
    for (const name of names) register(replay, [...place.prefix, ...name], place)
    return
  }
  if (names.length > 1) return
  const segments = [...place.prefix, ...(names[0] ?? [anonymous(replay)])]
  register(replay, segments, place)
  readBlock(replay, sheet, statement, { ...place, prefix: segments })
}

/**
 * Reads an `@import` at its position: the layer it imports into registers, then the text it
 * reaches, or an unreadable stylesheet where the text cannot be read and could register a name of
 * Nave's at the top level or in a parent of Nave's.
 */
function readImportRule(replay: Replay, sheet: Sheet, statement: Statement, place: Place): void {
  const head = firstToken(sheet, statement.from, statement.to) + 1
  const tokens = sheet.tokens.slice(head, statement.to).filter((t) => t.type !== 'semicolon-token')
  const rule = readImport(tokens)
  if (rule.url === undefined) return
  const inner: Place = { ...place, conditions: [...place.conditions, ...rule.conditions] }
  const segments = importSegments(replay, place.prefix, rule.layer)
  if (rule.layer !== undefined) register(replay, segments, inner)
  const text = place.chain.includes(rule.url)
    ? undefined
    : replay.options.readImport?.(rule.url, place.stylesheet)
  if (text === undefined) {
    if (canHideNaveNames(segments)) replay.found.push({ kind: 'unreadable', stylesheet: rule.url })
    return
  }
  readText(replay, text.css, {
    ...inner,
    prefix: segments,
    stylesheet: text.stylesheet,
    chain: [...place.chain, rule.url],
  })
}

/**
 * The layer an `@import` reaches into: its `layer()` name under `prefix`, a new anonymous layer for
 * the bare `layer` keyword, or `prefix` itself for none.
 */
function importSegments(
  replay: Replay,
  prefix: readonly string[],
  layer: string | undefined,
): string[] {
  if (layer === undefined) return [...prefix]
  return [...prefix, ...(layer === '' ? [anonymous(replay)] : layer.split('.'))]
}

/**
 * Whether text left unread inside the layer `segments` could register a name of Nave's: at the top
 * level it could, and inside a parent of Nave's names it could register one of them. Inside any
 * other layer its names nest under that layer.
 */
function canHideNaveNames(segments: readonly string[]): boolean {
  return segments.length === 0 || (segments.length === 1 && NAVE_PARENTS.has(segments[0]!))
}

/**
 * The at-rule name a statement opens with, lowercased, or `undefined` for a style rule.
 */
function atRuleName(sheet: Sheet, statement: Statement): string | undefined {
  const token = sheet.tokens[firstToken(sheet, statement.from, statement.to)]
  return token?.type === 'at-keyword-token' ? token.raw.slice(1).toLowerCase() : undefined
}

/**
 * Whether an `@import` may still follow `statement`: only `@charset`, `@import` and `@layer`
 * statements may precede one.
 */
function isImportPrelude(sheet: Sheet, statement: Statement): boolean {
  const name = atRuleName(sheet, statement)
  if (name === 'layer') return statement.open === undefined
  return name === 'charset' || name === 'import'
}

/**
 * Reads one statement of a region.
 */
function readStatement(
  replay: Replay,
  sheet: Sheet,
  statement: Statement,
  context: { readonly importsOpen: boolean; readonly place: Place },
): void {
  const { place, importsOpen } = context
  const name = atRuleName(sheet, statement)
  switch (name) {
    case 'import': {
      if (importsOpen) readImportRule(replay, sheet, statement, place)

      break
    }
    case 'layer': {
      readLayerRule(replay, sheet, statement, place)
      break
    }
    case undefined: {
      if (statement.open !== undefined) readBlock(replay, sheet, statement, place)

      break
    }
    default: {
      if (statement.open !== undefined) readGroup(replay, sheet, { name, place, statement })
    }
  }
}

/**
 * Reads the block of an at-rule other than `@layer`: a conditional one adds its condition, a
 * scoping one adds none, and any other registers nothing.
 */
function readGroup(
  replay: Replay,
  sheet: Sheet,
  rule: { readonly name: string; readonly place: Place; readonly statement: Statement },
): void {
  const { name, place, statement } = rule
  if (PASSING.has(name)) readBlock(replay, sheet, statement, place)
  if (!CONDITIONAL.has(name)) return
  const head = firstToken(sheet, statement.from, statement.to) + 1
  const prelude = textOf(sheet.tokens.slice(head, statement.open))
  const condition = prelude === '' ? `@${name}` : `@${name} ${prelude}`
  readBlock(replay, sheet, statement, { ...place, conditions: [...place.conditions, condition] })
}

/**
 * Reads the contents of a statement's block, where no `@import` is read.
 */
function readBlock(replay: Replay, sheet: Sheet, statement: Statement, place: Place): void {
  const inside = sheet.statements(statement.open! + 1, statement.close!)
  for (const inner of inside) readStatement(replay, sheet, inner, { place, importsOpen: false })
}

/**
 * Reads a whole stylesheet's text at `place`.
 */
export function readText(replay: Replay, css: string, place: Place): void {
  const sheet = readSheet(css)
  let isImportsOpen = true
  for (const statement of sheet.statements(0, sheet.tokens.length)) {
    readStatement(replay, sheet, statement, { place, importsOpen: isImportsOpen })
    isImportsOpen &&= isImportPrelude(sheet, statement)
  }
}
