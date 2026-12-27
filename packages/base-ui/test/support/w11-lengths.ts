/**
 * Lengths for the stylesheet criteria that are arithmetic on the built tokens: a box family
 * (`padding`, `scroll-padding`) spread over its four edges, and a length with each `var()` read
 * from the built tokens and each function evaluated.
 */
import type { AttributeState, RuleBlock } from './w11-rules.ts'

import { readLength, topLevelWords } from './length-px.ts'
import { builtTokens } from './w6-sheet.ts'
import { effectiveOrdered } from './w11-rules.ts'

export const EDGES = ['block-start', 'inline-end', 'block-end', 'inline-start'] as const
export type Edge = (typeof EDGES)[number]
type Edges = Partial<Record<Edge, string>>

const PHYSICAL: Readonly<Record<string, Edge>> = {
  top: 'block-start',
  right: 'inline-end',
  bottom: 'block-end',
  left: 'inline-start',
}

const spread = (words: readonly string[]): Edges => {
  const [a] = words
  if (a === undefined || words.length > 4) return {}
  const b = words[1] ?? a
  const c = words[2] ?? a
  const d = words[3] ?? b
  return { 'block-start': a, 'inline-end': b, 'block-end': c, 'inline-start': d }
}

const pairEdges = (axis: 'block' | 'inline', words: readonly string[]): Edges => {
  const [first] = words
  if (first === undefined || words.length > 2) return {}
  const second = words[1] ?? first
  return axis === 'block'
    ? { 'block-start': first, 'block-end': second }
    : { 'inline-start': first, 'inline-end': second }
}

const edgeNamed = (suffix: string): Edge | undefined =>
  EDGES.find((edge) => edge === suffix) ?? PHYSICAL[suffix]

/**
What one declaration of a box family sets, edge by edge, with a horizontal left-to-right writing
mode for the physical names. A property of the family that this cannot read throws, so a plant it
cannot see is loud.
 */
const edgesSet = (base: string, property: string, value: string): Edges => {
  const words = topLevelWords(value)
  const suffix = property === base ? '' : property.slice(base.length + 1)
  if (suffix === '') return spread(words)
  if (suffix === 'block' || suffix === 'inline') return pairEdges(suffix, words)
  const edge = edgeNamed(suffix)
  if (edge === undefined) throw new Error(`cannot read ${property}: ${value}`)
  return { [edge]: words[0] ?? '' }
}

const isOfFamily = (base: string, property: string): boolean =>
  property === base || property.startsWith(`${base}-`)

/**
The four edges of a box family on an element carrying the attributes, as written (unresolved).
 */
export const boxEdges = (
  blocks: readonly RuleBlock[],
  state: AttributeState,
  base: string,
): Edges => {
  let edges: Edges = {}
  for (const [property, value] of effectiveOrdered(blocks, state)) {
    if (isOfFamily(base, property)) edges = { ...edges, ...edgesSet(base, property, value) }
  }
  return edges
}

/**
 * A length in pixels, with the built tokens read for each `var()`. A value the reader does not know
 * throws.
 */
export const lengthPx = (
  value: string,
  tokens: ReadonlyMap<string, string> = builtTokens(),
): number => readLength(value, tokens)
