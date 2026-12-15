/**
 * Replays the layers a stylesheet registers, in the order the browser registers them, and records
 * each registration of one of Nave's names or their parents, whether or not the name is new: which
 * registrations are new depends on which conditions hold, and that is judged later. It reads the
 * syntax, never the bytes of the order statement: a minifier that rewrites the statement into
 * blocks changes nothing here. A `@layer` inside `@media`, `@supports` or `@container` registers
 * whenever its condition holds, so it counts, with the condition kept as written. The contents of a
 * style rule, a `@scope` and a `@starting-style` are possibly present, since an engine drops a rule
 * whose selector it rejects and the floor holds engines that do not know the two at-rules: each
 * such rule is a condition of its own, never printed. A `@layer` block counts wherever it is
 * nested. A `@layer` statement inside a style rule, at any depth, registers nothing, because every
 * engine drops it; under a `@scope` that sits inside a style rule the engines differ, so there it
 * is possibly present, a condition of its own. A `@layer` whose prelude the browser drops registers
 * nothing. An `@import` registers at its position. One that follows only `@charset`, `@import` and
 * `@layer` statements, and rules every engine drops by their grammar, is read as present. After
 * any other rule the browser ignores it where it keeps that rule and loads it where it drops it,
 * and which rules an engine keeps differs by engine and version, so such an `@import` is read as
 * possibly present: it needs a condition of its own, never printed, that the browser drops every
 * such rule before it in its stylesheet.
 */
import type { Place, Replay } from './layer-order-place.ts'
import type { Found, ImportedText, UnreadableText } from './layer-order-types.ts'
import type { Sheet, Statement } from './vite-css-blocks.ts'

import { readImport, textOf } from './layer-order-import.ts'
import {
  anonymous,
  atRuleName,
  firstToken,
  keptBy,
  layerPrelude,
  register,
  statementPlace,
} from './layer-order-place.ts'
import { readSheet } from './vite-css-blocks.ts'

const CONDITIONAL = new Set(['container', 'media', 'supports'])
/**
 * At-rules that take a block. Written as a statement, one is dropped by every engine by its
 * grammar, and an `@import` after it is still read as present. A block at-rule missing from this
 * list errs on the side where the build warns or fails: its statement is read as a rule that may
 * end the `@import`s.
 */
const BLOCK_RULES = new Set([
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
  'view-transition',
])
const NAVE_PARENTS = new Set(['components', 'tokens'])

/**
 * Reads a `@layer` rule: a statement registers each name, a block registers its one name and its
 * contents nest under it. A rule the browser drops registers nothing, and its contents nothing.
 */
function readLayerRule(replay: Replay, sheet: Sheet, statement: Statement, place: Place): void {
  const names = layerPrelude(sheet, statement)
  if (names === undefined) return
  if (statement.open === undefined) {
    const at = statementPlace(replay, place)
    if (at !== undefined) for (const name of names) register(replay, [...place.prefix, ...name], at)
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
  const text = read && 'css' in read && !place.chain.includes(read.stylesheet) ? read : undefined
  if (text === undefined) {
    if (canHideNaveNames(segments)) replay.found.push(unreadableImport(rule.url, read))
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
 * The unreadable stylesheet an `@import` of `url` leaves, with the mark the host gave its target.
 */
function unreadableImport(url: string, read: ImportedText | UnreadableText | undefined): Found {
  const mark = read && 'mark' in read ? { mark: read.mark } : {}
  return { kind: 'unreadable', stylesheet: url, ...mark }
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
 * Whether `statement` may end the `@import`s: any rule but a `@charset`, `@import` or `@layer`
 * statement, a `@layer` block whose prelude the browser drops, or a block rule written as one.
 */
function canEndImports(sheet: Sheet, statement: Statement): boolean {
  const name = atRuleName(sheet, statement)
  if (name === undefined) return true
  if (statement.open !== undefined)
    return name !== 'layer' || layerPrelude(sheet, statement) !== undefined
  return !['charset', 'import', 'layer'].includes(name) && !BLOCK_RULES.has(name)
}

/**
 * Reads one statement of a region. `imports` is the place an `@import` there is read at, or
 * `undefined` inside a block, where none is read.
 */
function readStatement(
  replay: Replay,
  sheet: Sheet,
  statement: Statement,
  context: { readonly imports: Place | undefined; readonly place: Place },
): void {
  const { place, imports } = context
  const name = atRuleName(sheet, statement)
  switch (name) {
    case 'import': {
      if (imports) readImportRule(replay, sheet, statement, imports)
      break
    }
    case 'layer': {
      readLayerRule(replay, sheet, statement, place)
      break
    }
    case undefined: {
      if (statement.open !== undefined)
        readBlock(replay, sheet, statement, { ...keptBy(replay, place), statements: 'dropped' })
      break
    }
    default: {
      if (statement.open !== undefined) readGroup(replay, sheet, { name, place, statement })
    }
  }
}

/**
 * Reads the block of an at-rule other than `@layer`: a conditional one adds its condition, a
 * `@scope` or `@starting-style` one the condition that the engine keeps it, and any other registers
 * nothing. A `@scope` inside a style rule makes the statements in it possibly present.
 */
function readGroup(
  replay: Replay,
  sheet: Sheet,
  rule: { readonly name: string; readonly place: Place; readonly statement: Statement },
): void {
  const { name, place, statement } = rule
  if (name === 'scope') {
    const statements = place.statements === 'present' ? 'present' : 'possible'
    readBlock(replay, sheet, statement, { ...keptBy(replay, place), statements })
    return
  }
  if (name === 'starting-style') {
    readBlock(replay, sheet, statement, keptBy(replay, place))
    return
  }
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
  for (const inner of inside) readStatement(replay, sheet, inner, { place, imports: undefined })
}

/**
 * Reads a whole stylesheet's text at `place`. The rules between two `@import`s are one condition,
 * that the browser drops all of them, since no `@import` needs only some of them dropped.
 */
export function readText(replay: Replay, css: string, place: Place): void {
  const sheet = readSheet(css)
  let imports = place
  let hasEnding = false
  for (const statement of sheet.statements(0, sheet.tokens.length)) {
    if (hasEnding && atRuleName(sheet, statement) === 'import') {
      replay.dropped += 1
      imports = { ...imports, unprinted: [...imports.unprinted, `dropped ${replay.dropped}`] }
      hasEnding = false
    }
    readStatement(replay, sheet, statement, { place, imports })
    hasEnding ||= canEndImports(sheet, statement)
  }
}
