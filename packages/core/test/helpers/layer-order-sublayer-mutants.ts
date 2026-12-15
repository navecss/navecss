/**
 * Scratch readers for the criterion that a page is judged on the order the browser computes: each
 * judges one world of a page wrong in one stated way. None is shipped. Each is the real reader with
 * the rule that reads one world replaced, so the worlds, the conditions and the counts are the real
 * reader's. Not a test file.
 */
import type { LayerOrder, LayerOrderEntry, LayerOrderOptions } from '../../src/collect.ts'

import { type Inversion, isPlacedBefore, judgeBy } from '../../src/layer-order-contract.ts'
import { judgeEveryWorld } from '../../src/layer-order-worlds.ts'
import { foundIn } from '../../src/layer-order.ts'

type Reader = (entries: readonly LayerOrderEntry[], options?: LayerOrderOptions) => LayerOrder

/**
 * M-own-position: each name judged at the position of its own registration, so a parent's earlier
 * registration places none of its sublayers. The offender is the earliest registration that
 * precedes a name the contract places before it, and the first such later registration.
 */
const ownPosition: Inversion = (layers) => {
  const next = new Map<string, number>()
  let pair: readonly [number, number] | undefined
  for (let index = layers.length - 1; index >= 0; index -= 1) {
    const [earlier, at] = layers[index]!
    let later: number | undefined
    for (const [name, position] of next)
      if (isPlacedBefore(name, earlier.name) && (later === undefined || position < later))
        later = position
    if (later !== undefined) pair = [at, later]
    next.set(earlier.name, at)
  }
  return pair
}

/**
 * M-own-position as a reader.
 */
export const mOwnPosition: Reader = (entries, options) =>
  judgeEveryWorld(foundIn(entries, options), (world) => judgeBy(world, ownPosition))

const parentOf = (name: string): string | undefined =>
  name.includes('.') ? name.slice(0, name.indexOf('.')) : undefined

/**
 * The names a registration first registers, given those already placed: its parent when that is
 * new, then the name itself.
 */
function placedBy(name: string, placed: ReadonlySet<string>): string[] {
  const parent = parentOf(name)
  return [...(parent === undefined ? [] : [parent]), name].filter((each) => !placed.has(each))
}

/**
 * The earliest later registration that first registers a rival of one of `names`, the names the
 * registration at `index` first registers, and the first of those names it is a rival of.
 */
function rivalOf(
  names: readonly string[],
  placeOf: ReadonlyMap<string, number>,
  rule: { readonly index: number; readonly isCompared: (a: string, b: string) => boolean },
): { readonly later: number; readonly named: string } | undefined {
  const places = [...placeOf].filter(([, at]) => at > rule.index)
  const hits = names
    .map((name) => ({
      name,
      rivals: places.filter(
        ([other]) => rule.isCompared(other, name) && isPlacedBefore(other, name),
      ),
    }))
    .filter(({ rivals }) => rivals.length > 0)
  if (hits.length === 0) return undefined
  const later = Math.min(...hits.flatMap(({ rivals }) => rivals.map(([, at]) => at)))
  return { later, named: hits[0]!.name }
}

/**
 * The order the browser computes, compared only for the pairs `isCompared` accepts. `onOffender`
 * is told the name the offender first registers ahead of its sibling.
 */
function byPlaces(
  isCompared: (a: string, b: string) => boolean,
  onOffender?: (name: string) => void,
): Inversion {
  return (layers) => {
    const placeOf = new Map<string, number>()
    const placedAt = layers.map(([layer], index) => {
      const names = placedBy(layer.name, new Set(placeOf.keys()))
      for (const name of names) placeOf.set(name, index)
      return names
    })
    let pair: readonly [number, number] | undefined
    for (let index = layers.length - 1; index >= 0; index -= 1) {
      const rival = rivalOf(placedAt[index]!, placeOf, { index, isCompared })
      if (rival === undefined) continue
      pair = [layers[index]![1], layers[rival.later]![1]]
      onOffender?.(rival.named)
    }
    return pair
  }
}

const areSiblings = (a: string, b: string): boolean => a !== b && parentOf(a) === parentOf(b)

/**
 * M-top-only: only top-level names are compared, sublayers never.
 */
export const mTopOnly: Reader = (entries, options) =>
  judgeEveryWorld(foundIn(entries, options), (world) =>
    judgeBy(
      world,
      byPlaces((a, b) => parentOf(a) === undefined && parentOf(b) === undefined && a !== b),
    ),
  )

/**
 * M-names-sibling: the result names the sibling the offender first registers ahead of, not the
 * layer its registration writes.
 */
export const mNamesSibling: Reader = (entries, options) =>
  judgeEveryWorld(foundIn(entries, options), (world) => {
    let named: string | undefined
    const verdict = judgeBy(
      world,
      byPlaces(areSiblings, (name) => {
        named = name
      }),
    )
    const { result } = verdict
    if (named === undefined || result.outcome !== 'inverted') return verdict
    return { ...verdict, result: { ...result, layer: named } }
  })
