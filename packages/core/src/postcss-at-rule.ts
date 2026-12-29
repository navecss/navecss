/**
 * Finding `@nave` at-rules in a PostCSS tree and reporting what is wrong with one, and the whole
 * handling of a directive that sits anywhere but directly in a style rule (those are all
 * refused; a directive directly in a style rule is expanded with its rule, `postcss-rule.ts`).
 */
import type { AtRule as PostCSSAtRule, Result } from 'postcss'

import type { Diagnostic } from './directive/diagnostics-types.ts'
import type { ExtendMap } from './directive/resolve.ts'

import { formatDiagnostic } from './directive/diagnostics-format.ts'
import { plan } from './directive/plan.ts'
import { atKeywordOf } from './postcss-at-keyword.ts'
import { type Fold, numberDirectives } from './postcss-fold.ts'
import { hasWorkaroundSentence, isInsideKeyframes } from './postcss-node-utils.ts'
import { framedNode, placeOf, withNoFileNote } from './postcss-place.ts'
import { reportWarning } from './postcss-warn.ts'

export interface DirectiveContext {
  atRule: PostCSSAtRule
  onUnknown: 'warn' | 'error' | 'ignore'
  /**
   * Whether a `'warn'`-mode problem may be printed under Turbopack instead of raised as a warning.
   */
  printWarnings: boolean
  result: Result
  extend: ExtendMap
  /**
  Where an `'error'`-mode diagnostic lands instead of throwing immediately — the fold is per stylesheet, not per directive.
   */
  fold: Fold
}

export interface NaveMatch {
  /**
  Whether `atRule` is a `@nave` directive — case-insensitive on the unescaped value (`@NAVE`, `@n\61ve`). PostCSS's own `.name` keeps escapes literal, and worse: its name/params split is a naive, escape-unaware character scan, so an escape spanning what PostCSS thinks is that boundary (`@n\61ve flex;` splits `"n"` / `"\61ve flex"`) makes it miss a directive whose real, unescaped name is "nave".
   */
  readonly isNave: boolean
  /**
  The prelude text, as authored, starting right after the directive's real name and running to its end: the comments PostCSS keeps in `raws.afterName`, `raws.params.raw` and `raws.between` included.
   */
  readonly prelude: string
  /**
  Where `prelude` starts within `'@' + atRule.name + (raws.afterName ?? ' ') + params + between` — for repositioning a diagnostic's own prelude-relative offset back onto `atRule` (`atRuleErrorIndex`).
   */
  readonly preludeStartIndex: number
}

/**
 * Whether `atRule` is a `@nave` directive, and its prelude.
 */
export function matchNaveAtRule(atRule: PostCSSAtRule): NaveMatch {
  const { name, ...prelude } = atKeywordOf(atRule)
  return { isNave: name === 'nave', ...prelude }
}

/**
 * The `atRule.error()`/`.warn()` `index` option, relative to the at-rule's
 * OWN source text (`@` at index 0): `unknown-atom` and `bad-token` position
 * at their own token inside the prelude, so
 * this adds back everything PostCSS's `index` counts from the `@` that a
 * prelude-relative `diagnostic.offset` does not.
 */
function atRuleErrorIndex(preludeStartIndex: number, diagnostic: Diagnostic): number | undefined {
  if (diagnostic.code !== 'unknown-atom' && diagnostic.code !== 'bad-token') return undefined
  return preludeStartIndex + diagnostic.offset
}

/**
 * The text of one diagnostic of `atRule`, as every report prints it.
 */
export function textOf(diagnostic: Diagnostic, atRule: PostCSSAtRule, extend: ExtendMap): string {
  // The workaround sentence names a group rule the directive can be moved
  // into via `& { }` — only meaningful when the refused parent is one of
  // those group rules (never @keyframes, where `&` has no such use, nor any
  // other at-rule such as @font-face, which cannot itself nest inside a
  // style rule the way these can) AND a style rule sits somewhere above it,
  // however many further group rules come between
  // (`.a { @media (x) { @media (y) { @nave flex; } } }` still gets it).
  const refusedParent = atRule.parent
  const isNestedGroup =
    diagnostic.code === 'bad-parent' &&
    refusedParent !== undefined &&
    hasWorkaroundSentence(refusedParent)
  return formatDiagnostic(isNestedGroup ? { ...diagnostic, detail: 'nested-group' } : diagnostic, {
    extend,
  })
}

/**
 * Reports `text` on the directive, or on the character `index` of it, per `onUnknown`, defaulting
 * to fold-and-throw: an unrecognised `onUnknown` value must not select the most permissive mode.
 * `'error'` never throws HERE — every problem in the stylesheet lands in
 * `ctx.fold` first, so the fold covers every directive, not just the one
 * that happened to be walked first (AC-directive-core-16).
 */
export function reportText(text: string, ctx: DirectiveContext, index?: number): void {
  if (ctx.onUnknown === 'warn') {
    reportWarning(ctx.atRule, ctx.result, text, {
      index,
      printWarnings: ctx.printWarnings,
    })
    return
  }
  if (ctx.onUnknown === 'ignore') return
  ctx.fold.entries.push({ atRule: ctx.atRule, text, index })
}

/**
 * Reports one diagnostic at its own place in the directive.
 */
export function reportDiagnostic(
  diagnostic: Diagnostic,
  ctx: DirectiveContext,
  preludeStartIndex: number,
): void {
  const text = textOf(diagnostic, ctx.atRule, ctx.extend)
  reportText(text, ctx, atRuleErrorIndex(preludeStartIndex, diagnostic))
}

/**
 * `diagnostics`, then the one for a `{}` block when the directive has one: a
 * diagnostic through `onUnknown`, never a silent deletion. `plan()` never
 * sees the block (it only receives the prelude text, not whether a block
 * follows), so it is entirely the adapter's own structural fact to report,
 * mirroring `expandText()`'s own `item.blockStart !== undefined` check on its
 * own item shape.
 */
export function withBlock(
  atRule: PostCSSAtRule,
  diagnostics: readonly Diagnostic[],
): readonly Diagnostic[] {
  if (atRule.nodes === undefined) return diagnostics
  return [...diagnostics, { code: 'has-block', offset: 0, endOffset: atRule.toString().length }]
}

/**
 * Converts a `resolve()` malformed-atom throw into a positioned PostCSS error (a registration
 * defect, outside onUnknown and outside the fold).
 */
export function throwMalformedAtom(atRule: PostCSSAtRule, error: unknown): never {
  const message = error instanceof Error ? error.message : String(error)
  throw framedNode(atRule, undefined).error(withNoFileNote(message, placeOf(atRule, undefined)))
}

/**
 * What is wrong with a directive that is not directly in a style rule: refused, with the reason
 * `plan()` gives.
 */
export function misplacedDiagnostics(
  atRule: PostCSSAtRule,
  extend: ExtendMap,
): readonly Diagnostic[] {
  const parent = atRule.parent
  const { diagnostics } = plan(
    matchNaveAtRule(atRule).prelude,
    {
      isStyleRuleParent: false,
      isInsideKeyframes: parent !== undefined && isInsideKeyframes(parent),
    },
    { extend },
  )
  return withBlock(atRule, diagnostics)
}

/**
 * Reports a `@nave` that is not directly in a style rule.
 * A directive directly in a style rule is the rule's to expand, not this function's.
 */
export function handleAtRule(atRule: PostCSSAtRule, ctx: Omit<DirectiveContext, 'atRule'>): void {
  const match = matchNaveAtRule(atRule)
  if (!match.isNave || atRule.parent?.type === 'rule') return
  numberDirectives(ctx.fold, atRule)
  for (const diagnostic of misplacedDiagnostics(atRule, ctx.extend)) {
    reportDiagnostic(diagnostic, { ...ctx, atRule }, match.preludeStartIndex)
  }
  atRule.remove()
}
