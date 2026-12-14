/**
 * The layer order reader: given a page's stylesheets in the order the page loads them, it replays
 * the layers they register and says whether Nave's order holds. It reads only syntax, never the
 * bytes of the order statement, and evaluates no condition: a `@layer` under `@media` or
 * `@supports` counts even where its condition is false, so it can call inverted a page whose order
 * holds in the browser. Nothing here reaches a browser bundle: it runs in Node, at build time.
 */
import type { LayerOrder, LayerOrderEntry, LayerOrderOptions } from './layer-order-types.ts'

import { judge } from './layer-order-contract.ts'
import { readText, type Replay } from './layer-order-walk.ts'

/**
 * Replays the layers `entries` register, in document order. An inversion is reported with the
 * layer registered earliest among those that precede a name of Nave's the contract places before
 * them, the stylesheet that registered it and the conditions it sits under. A stylesheet that
 * could not be read before all seven of Nave's names were registered makes the order one the
 * reader cannot tell, unless an inversion was already found ahead of it.
 */
export function replayLayerOrder(
  entries: readonly LayerOrderEntry[],
  options: LayerOrderOptions = {},
): LayerOrder {
  const replay: Replay = { found: [], registered: new Set(), options, anonymous: 0 }
  for (const entry of entries) {
    if (!('css' in entry)) {
      replay.found.push({ kind: 'unreadable', stylesheet: entry.stylesheet })
      continue
    }
    readText(replay, entry.css, {
      prefix: [],
      conditions: entry.conditions ?? [],
      stylesheet: entry.stylesheet,
      chain: [entry.stylesheet],
    })
  }
  return judge(replay.found)
}
