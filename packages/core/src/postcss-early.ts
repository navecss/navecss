/**
 * Expanding `@nave` ahead of Tailwind CSS 4, which removes each directive it finds before PostCSS
 * makes its first visit. A rule another plugin may still change is left for the visit, since
 * expanding it early would read it half written. What Tailwind then removes from it is reported,
 * with what to do about it. The texts are this adapter's own: no other host has Tailwind's plugin
 * in its way.
 */
import type { AtRule as PostCSSAtRule, Root, Rule } from 'postcss'

import type { Planned, RuleContext } from './postcss-rule.ts'

import { splitAvailable, withoutNavePrefix } from './directive/fold.ts'
import { atKeywordOf } from './postcss-at-keyword.ts'
import { misplacedDiagnostics, reportText, textOf, withBlock } from './postcss-at-rule.ts'
import { numberDirectives } from './postcss-fold.ts'
import { outermostRule } from './postcss-node-utils.ts'
import { applyTree, handleDirective, planTree } from './postcss-rule.ts'
import { directivesIn, hasBareDirective, isBare } from './postcss-tailwind.ts'

const REMOVED = '@nave: Tailwind CSS removed this directive before Nave could expand it.'
const LISTED_LAST = `${REMOVED} List @navecss/core/postcss before @tailwindcss/postcss in your PostCSS config.`
const FIX_OTHER = `${REMOVED} Fix the other @nave problem in this rule first.`
const MOVE = `${REMOVED} Move it to a rule of its own, with no at-rule of another PostCSS plugin in or around it.`

/**
 * The at-rules no other PostCSS plugin has to finish before the rule they are in can be read.
 */
const FINISHED: ReadonlySet<string | undefined> = new Set([
  'apply',
  'container',
  'layer',
  'media',
  'nave',
  'scope',
  'starting-style',
  'supports',
  'variant',
])

/**
 * A directive the early pass left for the visit, and what to say if Tailwind removes it first.
 */
export interface LeftDirective {
  readonly atRule: PostCSSAtRule
  readonly text: string
}

/**
 * Whether another plugin's at-rule holds the directive, with no style rule between them.
 */
function isHeldByAnotherPlugin(directive: PostCSSAtRule): boolean {
  let holder: unknown = directive.parent
  while ((holder as PostCSSAtRule | undefined)?.type === 'atrule') {
    const atRule = holder as PostCSSAtRule
    const { name = '' } = atKeywordOf(atRule)
    if (!FINISHED.has(name) && !name.endsWith('keyframes')) return true
    holder = atRule.parent
  }
  return false
}

/**
 * Whether every at-rule inside the rule is one that needs no other plugin.
 */
function isFinished(rule: Rule): boolean {
  let isKnown = true
  rule.walkAtRules((atRule) => {
    isKnown = FINISHED.has(atKeywordOf(atRule).name)
    return isKnown ? undefined : false
  })
  return isKnown
}

/**
 * The texts of the problems each directive has, for the directives of one outermost rule.
 */
type Problems = ReadonlyMap<PostCSSAtRule, readonly string[]>

/**
 * What is wrong with each of `directives`, all in one outermost rule that `planned` plans.
 */
function problemsOf(
  directives: readonly PostCSSAtRule[],
  planned: readonly Planned[],
  { extend }: RuleContext,
): Problems {
  const inRules = planned.flatMap(({ plan, table }) =>
    plan.items
      .filter((item) => item.kind === 'expand')
      .map((item) => {
        const atRule = table[item.ref] as PostCSSAtRule
        return { atRule, diagnostics: withBlock(atRule, item.diagnostics) }
      }),
  )
  const misplaced = directives
    .filter((atRule) => atRule.parent?.type !== 'rule')
    .map((atRule) => ({ atRule, diagnostics: misplacedDiagnostics(atRule, extend) }))
  return new Map(
    [...inRules, ...misplaced].map(({ atRule, diagnostics }) => [
      atRule,
      diagnostics.map((each) => textOf(each, atRule, extend)),
    ]),
  )
}

/**
 * The text that says to fix the directive's own problems first: each problem's text, and the list
 * of atoms once, last, when any of them ends with it.
 */
function fixFirst(texts: readonly string[]): string {
  const parts = texts.map((text) => splitAvailable(withoutNavePrefix(text)))
  const available = parts.find((part) => part.available !== undefined)?.available
  const problems = parts.map(({ body }) => body).join(' Also: ')
  return `${REMOVED} Fix this first: ${problems}${available === undefined ? '' : `\n${available}`}`
}

/**
 * What to say of `directive` if Tailwind removes it.
 */
function removedText(directive: PostCSSAtRule, problems: Problems): string {
  if (isHeldByAnotherPlugin(directive)) return MOVE
  const own = problems.get(directive) ?? []
  if (own.length > 0) return fixFirst(own)
  const isOtherWrong = problems
    .entries()
    .some(
      ([other, texts]) => other !== directive && texts.length > 0 && !isHeldByAnotherPlugin(other),
    )
  return isOtherWrong ? FIX_OTHER : MOVE
}

/**
 * Expands `outer`, the outermost rule around `directives`, when it is finished and nothing in it
 * is wrong. Otherwise it is left as it is, and the directives Tailwind can remove are returned.
 */
function expandOrLeave(
  outer: PostCSSAtRule | Rule,
  directives: readonly PostCSSAtRule[],
  ctx: RuleContext,
): LeftDirective[] {
  const planned = outer.type === 'rule' ? planTree(outer, ctx) : []
  const problems = problemsOf(directives, planned, ctx)
  const isClean = problems.values().every((texts) => texts.length === 0)
  if (isClean && outer.type === 'rule' && isFinished(outer)) {
    applyTree(outer, planned, ctx)
    return []
  }
  return directives
    .filter((directive) => isBare(directive))
    .map((atRule) => ({ atRule, text: removedText(atRule, problems) }))
}

/**
 * Expands every directive that nothing else in the list can still change, in the order of the
 * stylesheet. With no plugin that works in visitors that is all of them, their problems reported as
 * the visit reports them.
 * @returns The directives left for the visit.
 */
export function expandEarly(root: Root, ctx: RuleContext, hasVisitors: boolean): LeftDirective[] {
  const directives = directivesIn(root)
  // All of them before the first is expanded: a problem found now and one found on the visit are
  // listed together.
  for (const directive of directives) numberDirectives(ctx.fold, directive)
  if (!hasVisitors) {
    for (const directive of directives) handleDirective(directive, ctx)
    return []
  }
  return Map.groupBy(directives, (directive) => outermostRule(directive))
    .entries()
    .flatMap(([outer, held]) => expandOrLeave(outer, held, ctx))
    .toArray()
}

/**
 * Reports each directive the early pass left, once Tailwind has removed them.
 */
export function reportRemoved(root: Root, left: readonly LeftDirective[], ctx: RuleContext): void {
  if (left.length === 0 || hasBareDirective(root)) return
  for (const { atRule, text } of left) reportText(text, { ...ctx, atRule })
}

/**
 * Reports each directive Tailwind, listed ahead of this plugin, removed. They are numbered ahead of
 * the stylesheet's own, so they are listed first.
 */
export function reportListedLast(directives: readonly PostCSSAtRule[], ctx: RuleContext): void {
  for (const atRule of directives) {
    numberDirectives(ctx.fold, atRule)
    reportText(LISTED_LAST, { ...ctx, atRule })
  }
}
