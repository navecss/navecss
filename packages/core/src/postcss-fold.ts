/**
 * The fold, for the PostCSS adapter: under `'error'`, every diagnostic in one stylesheet becomes
 * one thrown report instead of one throw per directive.
 */
import type { CssSyntaxError, Node, AtRule as PostCSSAtRule, Rule } from 'postcss'

import { foldLocated, isBareFold, type LocatedText } from './directive/fold.ts'
import { outermostRule } from './postcss-node-utils.ts'
import { framedNode, placeOf, withNoFileNote } from './postcss-place.ts'

interface FoldEntry {
  readonly atRule: PostCSSAtRule
  readonly text: string
  readonly index: number | undefined
}

/**
 * One stylesheet's problems, and where each directive sits among the others.
 */
export interface Fold {
  /**
  Each at-rule read so far, numbered in the order of the stylesheet.
   */
  readonly order: Map<Node, number>
  readonly entries: FoldEntry[]
}

/**
 * An empty fold, for one stylesheet.
 */
export function createFold(): Fold {
  return { order: new Map(), entries: [] }
}

/**
 * `node` itself when PostCSS handed a plugin its proxy, which is another object than the one its
 * parent lists.
 */
function unproxied(node: Node): Node {
  return (node as Node & { readonly proxyOf?: Node }).proxyOf ?? node
}

/**
 * Numbers the at-rules of the outermost style rule around `node` (`node` itself when there is
 * none), top to bottom. Called before anything in it is replaced: PostCSS visits those one after
 * another down the stylesheet, so the numbers follow it, while a directive is out of the tree by
 * the time the report is made and its line number says nothing across two files.
 */
export function numberDirectives(fold: Fold, node: Rule | PostCSSAtRule): void {
  if (fold.order.has(unproxied(node))) return
  const add = (atRule: Node): void => {
    const key = unproxied(atRule)
    if (!fold.order.has(key)) fold.order.set(key, fold.order.size)
  }
  const outer = outermostRule(node)
  if (outer.type === 'atrule') add(outer)
  outer.walkAtRules(add)
}

/**
 * The problems in the order of the stylesheet: directive by directive, then by where in the
 * directive each one is, which is not always the order they were found in.
 */
function inStylesheetOrder({ entries, order }: Fold): FoldEntry[] {
  const numberOf = (entry: FoldEntry): number => order.get(unproxied(entry.atRule)) ?? order.size
  return entries.toSorted((a, b) => numberOf(a) - numberOf(b) || (a.index ?? 0) - (b.index ?? 0))
}

/**
 * `entry`'s text and place. An entry whose at-rule carries no `source` has no position: it is
 * placed in `<css input>`, the name PostCSS gives such a node, and marked as having none.
 */
function placed({ atRule, index, text }: FoldEntry): LocatedText {
  const place = placeOf(atRule, index)
  if (place === undefined) {
    return { text, line: 0, column: 0, file: '<css input>', unpositioned: true }
  }
  return { text, ...place }
}

/**
 * The one error for every problem in `fold`, positioned at the first; `undefined` when there is
 * none.
 */
export function foldError(fold: Fold): CssSyntaxError | undefined {
  const ordered = inStylesheetOrder(fold)
  const [first] = ordered
  if (first === undefined) return undefined
  const { atRule, index } = first
  const located = ordered.map((entry) => placed(entry))
  const report = foldLocated(located)
  return framedNode(atRule, index).error(
    isBareFold(located) ? withNoFileNote(report, placeOf(atRule, index)) : report,
    index === undefined ? {} : { index },
  )
}
