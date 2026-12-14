/**
 * Scratch readers for the criterion that a registration the browser may not apply cannot hide an
 * inversion: each judges the worlds of a page's conditions wrong in one stated way. None is
 * shipped. Each is the real reader with one piece changed. Not a test file.
 */
import type { LayerOrder, LayerOrderEntry, LayerOrderOptions } from '../../src/collect.ts'
import type { Found } from '../../src/layer-order-types.ts'

import { judgeEveryWorld, judgeIn } from '../../src/layer-order-worlds.ts'
import { foundIn } from '../../src/layer-order.ts'

/**
 * M-first-only: keeps the first registration of each name whatever it sits under, which is to
 * judge only the world where every condition holds.
 */
export function mFirstOnly(
  entries: readonly LayerOrderEntry[],
  options?: LayerOrderOptions,
): LayerOrder {
  return judgeIn(foundIn(entries, options), () => true)
}

/**
 * M-each-registration: keeps or drops each conditional registration on its own, as if each sat
 * under a condition no other registration shares.
 */
export function mEachRegistration(
  entries: readonly LayerOrderEntry[],
  options?: LayerOrderOptions,
): LayerOrder {
  let next = 0
  const alone = foundIn(entries, options).map((item): Found => {
    if (item.kind !== 'layer' || (item.conditions.length === 0 && item.unprinted.length === 0))
      return item
    next += 1
    return { ...item, conditions: [], unprinted: [`alone ${next}`] }
  })
  return judgeEveryWorld(alone)
}
