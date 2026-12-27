/**
 * The `@layer` order statement the PostCSS plugin writes into a stylesheet that registers one of
 * Nave's layers, so that Nave's order holds whichever stylesheet the page loads first. Which rule
 * registers one is what the layer order reader says of the rule's text. The statement goes
 * immediately before the first top-level rule that does, or that holds one that does, so a name
 * registered above it keeps its place ahead of Nave's.
 */
import type { AtRule, AtRuleProps, ChildNode, Root } from 'postcss'

import type { Token } from './directive/tokenizer.ts'

import { tokenize } from './directive/tokenizer.ts'
import { isNaveName, isPlacedBefore, NAVE_LAYERS } from './layer-order-contract.ts'
import { layerNames } from './layer-order-import.ts'
import { foundIn, replayLayerOrder } from './layer-order.ts'
import { atKeywordOf } from './postcss-at-keyword.ts'

/**
 * Nave's seven layer names, in the contract's order.
 */
const IN_ORDER: readonly string[] = NAVE_LAYERS.toSorted((a, b) => (isPlacedBefore(a, b) ? -1 : 1))

/**
 * The top-level node that is `node` or holds it.
 */
function topOf(node: ChildNode): ChildNode {
  let top = node
  while (top.parent !== undefined && top.parent.type !== 'root') top = top.parent as ChildNode
  return top
}

/**
 * The first top-level node that registers one of Nave's names or their parents.
 */
function anchorOf(root: Root): ChildNode | undefined {
  const read = new Set<ChildNode>()
  let anchor: ChildNode | undefined
  root.walkAtRules((rule) => {
    if (atKeywordOf(rule).name !== 'layer') return
    const top = topOf(rule)
    if (read.has(top)) return
    read.add(top)
    // A copy, since writing a node as text fixes the style PostCSS gives the nodes added later.
    const found = foundIn([{ css: top.clone().toString(), stylesheet: '' }])
    if (found.every((item) => item.kind !== 'layer')) return
    anchor = top
    return false
  })
  return anchor
}

/**
 * The tokens of a list, split at its commas, comments dropped.
 */
function partsOf(params: string): Token[][] {
  const parts: Token[][] = [[]]
  for (const token of tokenize(params)) {
    if (token.type === 'comma-token') parts.push([])
    else if (token.type !== 'comment') parts.at(-1)!.push(token)
  }
  return parts
}

/**
 * The longest of Nave's names or their parents that is `segments` or contains it, if any.
 */
function naveNameOf(segments: readonly string[]): string | undefined {
  return segments
    .map((_segment, index) => segments.slice(0, segments.length - index).join('.'))
    .find((name) => isNaveName(name))
}

/**
 * The names of the statement for a list: the consumer's own top-level names where the list has
 * them, as it writes them, and each of Nave's names in the contract's order. A name of Nave's in the
 * list brings every one the contract places up to it that is not written yet.
 */
function namesFor(list: string): string[] {
  const rest = [...IN_ORDER]
  const names = partsOf(list).flatMap((part) => {
    const name = naveNameOf(layerNames(part)?.[0] ?? [])
    if (name === undefined)
      // Whitespace tokens, not the text's edges: an escaped space ends the name `a\ `.
      return part
        .filter((token) => token.type !== 'whitespace-token')
        .map((token) => token.raw)
        .join('')
    const last = rest.findLastIndex((each) => each === name || each.startsWith(`${name}.`))
    return rest.splice(0, last + 1)
  })
  return [...names, ...rest]
}

/**
 * Whether the list puts all seven of Nave's names in Nave's order by itself.
 */
function isSettled(list: AtRule): boolean {
  const order = replayLayerOrder([{ css: `${list.toString()};`, stylesheet: '' }])
  return order.outcome === 'holds' && order.count === 'all'
}

/**
 * Whether the node is an `@layer` list: a rule with names and no block.
 */
const isLayerList = (node: ChildNode): node is AtRule =>
  node.type === 'atrule' && node.nodes === undefined && atKeywordOf(node).name === 'layer'

/**
 * Writes the order statement into `root` when it registers one of Nave's layers, on the line of the
 * rule it goes before, whose position it takes. A stylesheet where that rule is a list that puts
 * all seven in order is left alone.
 * @param root The stylesheet, before anything in it is expanded.
 * @param create Makes the node: the `AtRule` of the PostCSS that runs the plugin.
 */
export function writeLayerOrder(root: Root, create: new (props: AtRuleProps) => AtRule): void {
  const anchor = anchorOf(root)
  if (anchor === undefined) return
  const isList = isLayerList(anchor)
  if (isList && isSettled(anchor)) return
  const names = isList ? namesFor(atKeywordOf(anchor).prelude) : IN_ORDER
  const before = anchor.raw('before')
  const statement = new create({
    name: 'layer',
    params: names.join(', '),
    ...(anchor.source !== undefined && { source: anchor.source }),
  })
  // A block added later takes its whitespace from the stylesheet's first rule that has some, which
  // PostCSS looks up once. Looked up here, it is what it is with no statement; afterwards it would be
  // the anchor's, which has none.
  anchor.raw('', 'beforeRule')
  anchor.before(statement)
  // `before` gives the new node a line of its own.
  statement.raws.before = before
  anchor.raws.before = ''
}
