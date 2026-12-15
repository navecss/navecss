import type { Replay } from './layer-order-place.ts'
/**
 * The layer order reader: given a page's stylesheets in the order the page loads them, it replays
 * the layers they register and says whether Nave's order holds. It reads only syntax, never the
 * bytes of the order statement, and evaluates no condition: it judges the page in each
 * combination of its conditions holding or not, each compared as written, so a `@layer` under a
 * false `@media` still counts where that condition is taken to hold, and it can call inverted a
 * page whose order holds in the browser. Nothing here reaches a browser bundle: it runs in Node,
 * at build time.
 */
import type { Found, LayerOrder, LayerOrderEntry, LayerOrderOptions } from './layer-order-types.ts'

import { readText } from './layer-order-walk.ts'
import { judgeEveryWorld } from './layer-order-worlds.ts'

/**
 * Every registration of one of Nave's names or their parents that `entries` make, and every
 * stylesheet that could not be read, in document order.
 */
export function foundIn(
  entries: readonly LayerOrderEntry[],
  options: LayerOrderOptions = {},
): Found[] {
  const replay: Replay = { found: [], options, anonymous: 0, dropped: 0, kept: 0 }
  for (const [index, entry] of entries.entries()) {
    if (!('css' in entry)) {
      replay.found.push({
        kind: 'unreadable',
        stylesheet: entry.stylesheet,
        ...(entry.mark !== undefined && { mark: entry.mark }),
      })
      continue
    }
    readText(replay, entry.css, {
      prefix: [],
      conditions: entry.conditions ?? [],
      unprinted: entry.possiblyAbsent === true ? [`absent ${index}`] : [],
      statements: 'present',
      stylesheet: entry.stylesheet,
      chain: [entry.stylesheet],
    })
  }
  return replay.found
}

/**
 * Replays the layers `entries` register, in document order. Where every condition holds, an
 * inversion is reported as found there; otherwise the first combination of conditions that
 * inverts the order gives the offender: the registration, made earliest, that first registers one
 * of Nave's names ahead of a sibling the contract places before it (a parent's first registration
 * placing all of its sublayers), named by the layer it writes, with the stylesheet that made it
 * and the conditions it sits under. A stylesheet that could not be read before all seven of Nave's
 * names were registered, where no condition holds, makes the order one the reader cannot tell.
 */
export function replayLayerOrder(
  entries: readonly LayerOrderEntry[],
  options: LayerOrderOptions = {},
): LayerOrder {
  return judgeEveryWorld(foundIn(entries, options))
}
