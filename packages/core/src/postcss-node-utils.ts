/**
 * Small postcss AST helpers used by the @nave plugin (`postcss.ts`), split out
 * to keep that file under the project's file-length lint.
 */
import type {
  Node,
  AtRule as PostCSSAtRule,
  Container as PostCSSContainer,
  Document as PostCSSDocument,
  Rule,
} from 'postcss'

import { WORKAROUND_GROUP_AT_RULE_NAMES } from './directive/group-at-rules.ts'

/**
 * True when `container` itself, or any of its ancestors, is a @keyframes
 * at-rule. A keyframe step (`to`, `from`, `50%`) parses as a Rule, so a
 * plain parent-is-a-rule check does not catch this; `&` has no meaning
 * inside @keyframes, and the browser drops nesting generated there with
 * no other symptom. Checking `container` itself (never true for a Rule,
 * which is the only type the original caller ever passed) is what lets a
 * directive whose immediate parent IS the @keyframes at-rule — no step
 * wrapper between them — be caught too.
 */
export function isInsideKeyframes(container: PostCSSContainer | PostCSSDocument): boolean {
  let node: PostCSSContainer | PostCSSDocument | undefined = container
  while (node) {
    if (node.type === 'atrule' && /keyframes$/i.test((node as PostCSSAtRule).name)) return true
    node = node.parent
  }
  return false
}

/**
 * Whether `refusedParent` — a group at-rule refused as `@nave`'s parent —
 * is one the `& { }` workaround sentence applies to: one of the group
 * at-rules above, with a style rule ancestor at any depth, not only as its
 * own direct parent, however many further group rules sit between it and
 * that style rule. Never inside `@keyframes`: a keyframe step (`from`,
 * `to`, a percentage) parses as a Rule, so the ancestor walk below would
 * otherwise read it as the style rule the sentence is about — but `&` has
 * no meaning inside `@keyframes`, so the advice would be wrong there.
 */
export function hasWorkaroundSentence(refusedParent: PostCSSContainer | PostCSSDocument): boolean {
  if (refusedParent.type !== 'atrule') return false
  if (!WORKAROUND_GROUP_AT_RULE_NAMES.has((refusedParent as PostCSSAtRule).name.toLowerCase())) {
    return false
  }
  if (isInsideKeyframes(refusedParent)) return false
  let current = refusedParent.parent
  while (current) {
    if (current.type === 'rule') return true
    current = current.parent
  }
  return false
}

/**
 * Stamps `source` onto `node` and everything it contains, so source maps and
 * devtools can trace generated CSS back to the directive that produced it
 * (also what silences a bundler's "plugin did not pass `from`" warning on a
 * sourceless node). A programmatically-built directive with no `source` of
 * its own leaves the created nodes unstamped, same as before this helper.
 */
export function stampSource(node: Rule | PostCSSAtRule, source: PostCSSAtRule['source']): void {
  if (!source) return
  node.source = source
  node.walk((child) => {
    child.source = source
  })
}

/**
 * A selector or a prelude as it was written, comments included, when PostCSS kept it (as for a
 * value): a warning prints it from the written text in every host.
 */
export function writtenText(
  cleaned: string,
  raws: { raw: string; value: string } | undefined,
): string {
  return raws?.value === cleaned ? raws.raw.trim() : cleaned
}

/**
 * The outermost style rule that holds `inner`, `inner` itself when none does.
 */
export function outermostRule<T extends Rule | PostCSSAtRule>(inner: T): Rule | T {
  let outer: Rule | T = inner
  let node: unknown = inner.parent
  while (node !== undefined && node !== null) {
    const container = node as { parent?: unknown; type: string }
    if (container.type === 'rule') outer = node as Rule
    node = container.parent
  }
  return outer
}

/**
 * `node` itself when PostCSS handed a plugin its proxy, which is another object than the one its
 * parent lists.
 */
export function unproxied(node: Node): Node {
  return (node as Node & { readonly proxyOf?: Node }).proxyOf ?? node
}

/**
 * `items`, each sitting at a node under `root` and at the character `index` of it, in the order of
 * the tree: by node, top to bottom, then by the place within it. A node with no `source` sits
 * where it is, and line numbers are not asked: they say nothing across two files. The tree is
 * numbered only when there is something to order.
 */
export function inDocumentOrder<
  T extends { readonly index: number | undefined; readonly node: Node },
>(root: PostCSSContainer, items: readonly T[]): readonly T[] {
  if (items.length < 2) return items
  const order = new Map<Node, number>()
  root.walk((node) => {
    order.set(unproxied(node), order.size)
  })
  const numberOf = (item: T): number => order.get(unproxied(item.node)) ?? order.size
  return items.toSorted((a, b) => numberOf(a) - numberOf(b) || (a.index ?? 0) - (b.index ?? 0))
}
