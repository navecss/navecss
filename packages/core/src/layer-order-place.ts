/**
 * What one replay of a page's stylesheets carries: where a statement sits (the layer it is nested
 * in, the conditions around it, the stylesheet it is in), the state of the replay, and the
 * registrations it records. Each registration is of one of Nave's names or their parents, whether
 * or not the name is new: which are new depends on which conditions hold, and that is judged later.
 */
import type { Found, LayerOrderOptions } from './layer-order-types.ts'
import type { Sheet, Statement } from './vite-css-blocks.ts'

import { isNaveName } from './layer-order-contract.ts'
import { isBlankToken, layerNames } from './layer-order-import.ts'

/**
 * Where a statement sits: the layer it is nested in, the conditions around it, and the stylesheet.
 */
export interface Place {
  readonly prefix: readonly string[]
  readonly conditions: readonly string[]
  /**
   * The conditions the text needs that are never printed, as keys: each entry it sits in that the
   * page may not apply, each rule it sits in that an engine may drop, and the rules before each late
   * `@import` that reaches it.
   */
  readonly unprinted: readonly string[]
  readonly stylesheet: string
  /**
   * What a `@layer` statement written here does: registers (`present`), registers nothing, as
   * inside a style rule (`dropped`), or registers only where the engine keeps it, as under a
   * `@scope` inside a style rule (`possible`).
   */
  readonly statements: 'dropped' | 'possible' | 'present'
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
  /**
   * How many conditions for the rules before a late `@import` have been named.
   */
  dropped: number
  /**
   * How many conditions for the rules an engine may drop have been named.
   */
  kept: number
}

/**
 * Registers the layer `segments` names at `place`: each of its ancestors first, then itself. The
 * deepest of them that is one of Nave's names or their parents is recorded.
 */
export function register(replay: Replay, segments: readonly string[], place: Place): void {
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
      unprinted: place.unprinted,
    })
}

/**
 * A segment no author can write, for an anonymous layer.
 */
export function anonymous(replay: Replay): string {
  replay.anonymous += 1
  return `\0${replay.anonymous}`
}

/**
 * The first token of `[from, to)` that carries meaning, skipping the `<!--` and `-->` a stylesheet
 * may hold at its top level.
 */
export function firstToken(sheet: Sheet, from: number, to: number): number {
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
export function layerPrelude(sheet: Sheet, statement: Statement): string[][] | undefined {
  const head = firstToken(sheet, statement.from, statement.to) + 1
  const end = statement.open ?? statement.to
  const names = layerNames(
    sheet.tokens.slice(head, end).filter((t) => t.type !== 'semicolon-token'),
  )
  if (names === undefined) return undefined
  return statement.open !== undefined && names.length > 1 ? undefined : names
}

/**
 * `place` with one more condition, never printed, that the browser keeps the rule being entered.
 */
export function keptBy(replay: Replay, place: Place): Place {
  replay.kept += 1
  return { ...place, unprinted: [...place.unprinted, `kept ${replay.kept}`] }
}

/**
 * Where a `@layer` statement written at `place` registers: there, nowhere, or under a condition of
 * its own, that the engine keeps it.
 */
export function statementPlace(replay: Replay, place: Place): Place | undefined {
  if (place.statements === 'present') return place
  return place.statements === 'dropped' ? undefined : keptBy(replay, place)
}

/**
 * The at-rule name a statement opens with, lowercased, or `undefined` for a style rule.
 */
export function atRuleName(sheet: Sheet, statement: Statement): string | undefined {
  const token = sheet.tokens[firstToken(sheet, statement.from, statement.to)]
  return token?.type === 'at-keyword-token'
    ? (token.structured as { value: string }).value.toLowerCase()
    : undefined
}
