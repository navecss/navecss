/**
 * Replays the layers a stylesheet registers, in the order the browser registers them, and records
 * each registration of one of Nave's names or their parents, whether or not the name is new: which
 * registrations are new depends on which conditions hold, and that is judged later. It reads the
 * syntax, never the bytes of the order statement: a minifier that rewrites the statement into
 * blocks changes nothing here. A `@layer` inside `@media`, `@supports` or `@container` registers
 * whenever its condition holds, so it counts, with the condition kept as written; one nested in a
 * style rule or `@scope` counts with no condition of its own. A `@layer` whose prelude the browser
 * drops registers nothing. An `@import` registers at its position, and is read only where the
 * browser reads it: before any rule other than `@charset`, `@import`, `@layer` statements and the
 * rules the browser drops.
 */
import type { Found, LayerOrderOptions } from './layer-order-types.ts'
import type { Sheet, Statement } from './vite-css-blocks.ts'

import { isNaveName } from './layer-order-contract.ts'
import { isBlankToken, layerNames, readImport, textOf } from './layer-order-import.ts'
import { readSheet } from './vite-css-blocks.ts'

const CONDITIONAL = new Set(['container', 'media', 'supports'])
/**
 * The block at-rules the browser keeps, after which it reads no `@import`. An unknown at-rule, and
 * a block rule written as a statement, are dropped and leave the `@import`s open. Firefox does not
 * know `@view-transition` and reads an `@import` after it, so it is left out: reading the
 * `@import` is the side on which the build warns or fails rather than passes.
 */
const CLOSING_BLOCKS = new Set([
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
const PASSING = new Set(['scope', 'starting-style'])
const NAVE_PARENTS = new Set(['components', 'tokens'])

/**
 * Where a statement sits: the layer it is nested in, the conditions around it, and the stylesheet.
 */
interface Place {
  readonly prefix: readonly string[]
  readonly conditions: readonly string[]
  /**
   * The positions of the entries the text sits in that the page may not apply.
   */
  readonly absent: readonly number[]
  readonly stylesheet: string
  /**
   * The stylesheets being read, outermost first, each by the name it was read under, so an
   * `@import` cycle ends however its URLs are written.
   */
  readonly chain: readonly string[]
}

/**
 * The state of one replay over a page.
 */
export interface Replay {
  readonly found: Found[]
  readonly options: LayerOrderOptions
  anonymous: number
}

/**
 * Registers the layer `segments` names at `place`: each of its ancestors first, then itself. The
 * deepest of them that is one of Nave's names or their parents is recorded.
 */
function register(replay: Replay, segments: readonly string[], place: Place): void {
  let named: string | undefined
  for (let length = 1; length <= segments.length; length += 1) {
    const path = segments.slice(0, length).join('.')
    if (isNaveName(path)) named = path
  }
  if (named !== undefined)
    replay.found.push({
      kind: 'layer',
      name: named,
      stylesheet: place.stylesheet,
      conditions: place.conditions,
      absent: place.absent,
    })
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
 * The names a `@layer` rule's prelude lists, or `undefined` when the browser drops the rule: a
 * list it cannot read, or a block that names more than one layer.
 */
function layerPrelude(sheet: Sheet, statement: Statement): string[][] | undefined {
  const head = firstToken(sheet, statement.from, statement.to) + 1
  const end = statement.open ?? statement.to
  const names = layerNames(
    sheet.tokens.slice(head, end).filter((t) => t.type !== 'semicolon-token'),
  )
  if (names === undefined) return undefined
  return statement.open !== undefined && names.length > 1 ? undefined : names
}

/**
 * Reads a `@layer` rule: a statement registers each name, a block registers its one name and its
 * contents nest under it. A rule the browser drops registers nothing, and its contents nothing.
 */
function readLayerRule(replay: Replay, sheet: Sheet, statement: Statement, place: Place): void {
  const names = layerPrelude(sheet, statement)
  if (names === undefined) return
  if (statement.open === undefined) {
    for (const name of names) register(replay, [...place.prefix, ...name], place)
    return
  }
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
  if (rule === undefined) return
  const inner: Place = { ...place, conditions: [...place.conditions, ...rule.conditions] }
  const segments = importSegments(replay, place.prefix, rule.layer)
  if (rule.layer !== undefined) register(replay, segments, inner)
  const read = replay.options.readImport?.(rule.url, place.stylesheet)
  const text = read && place.chain.includes(read.stylesheet) ? undefined : read
  if (text === undefined) {
    if (canHideNaveNames(segments)) replay.found.push({ kind: 'unreadable', stylesheet: rule.url })
    return
  }
  readText(replay, text.css, {
    ...inner,
    prefix: segments,
    stylesheet: text.stylesheet,
    chain: [...place.chain, text.stylesheet],
  })
}

/**
 * The layer an `@import` reaches into: its `layer()` name under `prefix`, a new anonymous layer for
 * the bare `layer` keyword, or `prefix` itself for none.
 */
function importSegments(
  replay: Replay,
  prefix: readonly string[],
  layer: readonly string[] | undefined,
): string[] {
  if (layer === undefined) return [...prefix]
  return [...prefix, ...(layer.length === 0 ? [anonymous(replay)] : layer)]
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
  return token?.type === 'at-keyword-token'
    ? (token.structured as { value: string }).value.toLowerCase()
    : undefined
}

/**
 * Whether an `@import` may still follow `statement`: a style rule, `@namespace` and a block rule
 * the browser keeps end the `@import`s; any other statement, and a rule the browser drops, do not.
 */
function isImportPrelude(sheet: Sheet, statement: Statement): boolean {
  const name = atRuleName(sheet, statement)
  if (name === undefined || name === 'namespace') return false
  if (statement.open === undefined) return true
  if (name === 'layer') return layerPrelude(sheet, statement) === undefined
  return !CLOSING_BLOCKS.has(name)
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
