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
 * precedes a name the contract places before it.
 */
const ownPosition: Inversion = (layers) => {
  const next = new Set<string>()
  let offender: number | undefined
  for (let index = layers.length - 1; index >= 0; index -= 1) {
    const [earlier, at] = layers[index]!
    if ([...next].some((name) => isPlacedBefore(name, earlier.name))) offender = at
    next.add(earlier.name)
  }
  return offender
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
 * The first of `names`, the names the registration at `index` first registers, that a later
 * registration first registers a rival of.
 */
function rivalledName(
  names: readonly string[],
  placeOf: ReadonlyMap<string, number>,
  rule: { readonly index: number; readonly isCompared: (a: string, b: string) => boolean },
): string | undefined {
  const places = [...placeOf].filter(([, at]) => at > rule.index)
  return names.find((name) =>
    places.some(([other]) => rule.isCompared(other, name) && isPlacedBefore(other, name)),
  )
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
    let offender: number | undefined
    for (let index = layers.length - 1; index >= 0; index -= 1) {
      const named = rivalledName(placedAt[index]!, placeOf, { index, isCompared })
      if (named === undefined) continue
      offender = layers[index]![1]
      onOffender?.(named)
    }
    return offender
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
