/**
 * How a route's stylesheets are read as one list, those of its other entries included: a template,
 * a boundary, a parallel-route slot, or any entry that is neither a layout nor the page. Where
 * Next.js links such a stylesheet is known only in part: never ahead of the layouts at or above the
 * entry's own segment. So one that registers a name of Nave's, or that the build cannot read,
 * stands right after those layouts as a stylesheet that cannot be read: a route out of order before
 * that place is out of order wherever the stylesheet is linked, and one that registers all seven
 * before it is in order wherever it is. In between, the route is listed with the entry.
 */
import type { LayerOrder, LayerOrderEntry } from '@navecss/core/collect'

import { replayLayerOrder } from '@navecss/core/collect'
import { readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import type { ManifestEntry, RouteManifest } from './layer-order-manifests.ts'

/**
 * The marks of a stylesheet that cannot be read: an `@import` of another site's URL, a file the
 * build cannot find, and the stand-in of an entry that is neither a layout nor the page.
 */
export const EXTERNAL = 'external'
const MISSING = 'missing'
const OTHER = 'other'

const SCHEME = /^(?:[a-z][\d+.a-z-]*:|\/\/)/iu

const READING = {
  readImport: (url: string) => ({ mark: SCHEME.test(url) ? EXTERNAL : MISSING }),
}

/**
 * The files Next.js links only once something went wrong, so an ordinary load never has them.
 */
const FAILURE_KINDS: ReadonlySet<string> = new Set([
  'error',
  'forbidden',
  'global-error',
  'not-found',
  'unauthorized',
])

/**
 * The build's stylesheets by the file a manifest lists, each read once per check.
 */
export interface Stylesheets {
  /**
   * The reader's entry for a file: a path that is not a readable file in the build directory is an
   * unreadable stylesheet.
   */
  readonly entryOf: (file: string) => LayerOrderEntry
  /**
   * Whether a file registers one of the seven names or a parent of one, under any condition, or
   * cannot be read whole.
   */
  readonly isRegistering: (file: string) => boolean
}

/**
 * The text of the file at `absolute`, or `undefined` when it is not a file the process can read: a
 * path that is absent, a directory, a name the system refuses (a NUL byte, one too long) or a
 * file it may not open.
 */
function textOf(absolute: string): string | undefined {
  try {
    return statSync(absolute, { throwIfNoEntry: false })?.isFile() === true
      ? readFileSync(absolute, 'utf8')
      : undefined
  } catch {
    return undefined
  }
}

/**
 * The answers of `read` by file, each asked for once.
 */
function remembered<Answer>(read: (file: string) => Answer): (file: string) => Answer {
  const known = new Map<string, Answer>()
  return (file) => {
    const answer = known.has(file) ? known.get(file)! : read(file)
    known.set(file, answer)
    return answer
  }
}

/**
 * The stylesheets of one check.
 * @param built The build directory.
 */
export function stylesheetsIn(built: string): Stylesheets {
  const entryOf = remembered((file): LayerOrderEntry => {
    const css = textOf(path.join(built, file))
    return css === undefined
      ? { stylesheet: file, unreadable: true, mark: MISSING }
      : { stylesheet: file, css }
  })
  // `overrides` is last in the contract, so after it any other name, and a parent of one, which the
  // count leaves out, is out of order.
  const last = { stylesheet: '', css: '@layer overrides;' }
  const isRegistering = remembered((file): boolean => {
    const entry = entryOf(file)
    return (
      replayLayerOrder([entry]).count !== 'none' ||
      replayLayerOrder([last, entry]).outcome !== 'holds'
    )
  })
  return { entryOf, isRegistering }
}

/**
 * Whether stylesheets register all seven in order, under no condition: one that cannot be read then
 * changes nothing after them.
 */
function isSettled(entries: readonly LayerOrderEntry[]): boolean {
  return replayLayerOrder([...entries, { stylesheet: '', unreadable: true }]).outcome === 'holds'
}

/**
 * The stylesheets of each entry of the route's chain, a file only where it is listed first.
 */
function chainOf(route: RouteManifest, { entryOf }: Stylesheets): LayerOrderEntry[][] {
  const seen = new Set<string>()
  return route.chain.map(({ files }) => {
    const own = [...new Set(files).difference(seen)]
    for (const file of own) seen.add(file)
    return own.map((file) => entryOf(file))
  })
}

/**
 * An entry that can change the route's order, as one stylesheet that cannot be read.
 */
interface Placed {
  /**
   * How many entries of the chain come before it: the layouts at or above its own segment.
   */
  readonly after: number
  readonly isOnFailure: boolean
  readonly name: string
  readonly standIn: LayerOrderEntry
}

/**
 * The place of the slot folder in an entry's path, or -1 for an entry outside a slot.
 */
function slotOf(segments: readonly string[]): number {
  return segments.findIndex((segment) => segment.startsWith('@'))
}

/**
 * How many layouts of the chain are at or above the entry's own segment. A slot belongs to the
 * segment of the directory that holds its `@` folder. Outside a slot, `slotOf` gives -1, which drops
 * the file's own name.
 */
function layoutsAbove(entry: string, route: RouteManifest): number {
  const segments = entry.split('/')
  const own = `${segments.slice(0, slotOf(segments)).join('/')}/`
  return route.chain.filter(
    ({ entry: name }) =>
      name.endsWith('/layout') && own.startsWith(name.slice(0, -'layout'.length)),
  ).length
}

/**
 * Whether the entry is a failure's file: one of a segment, since a slot's is linked with the slot.
 */
function isOnFailure(entry: string): boolean {
  const segments = entry.split('/')
  return slotOf(segments) === -1 && FAILURE_KINDS.has(segments.at(-1)!)
}

/**
 * What stands for the entry: its own stylesheet that cannot be read, when that one comes before
 * they register all seven, else one that names the entry.
 */
function standInOf(name: string, entries: readonly LayerOrderEntry[]): LayerOrderEntry {
  const own = replayLayerOrder(entries, READING)
  return own.outcome === 'cannot-tell'
    ? { stylesheet: own.stylesheet, unreadable: true, mark: own.mark ?? MISSING }
    : { stylesheet: name, unreadable: true, mark: OTHER }
}

/**
 * The entries of the route that can change its order. A stylesheet a layout above the entry lists
 * is that layout's. An entry with none that registers a name changes nothing, nor does one that
 * registers all seven by itself where the chain does too, or registers no name.
 */
function placedOf(route: RouteManifest, sheets: Stylesheets): Placed[] {
  const chained = route.chain.flatMap((entry) => entry.files)
  const isSafeChain = (): boolean =>
    chained.every((file) => !sheets.isRegistering(file)) || isSettled(chainOf(route, sheets).flat())
  return route.others.flatMap(({ entry: name, files }: ManifestEntry) => {
    const after = layoutsAbove(name, route)
    const above = new Set(route.chain.slice(0, after).flatMap((entry) => entry.files))
    const own = [...new Set(files).difference(above)]
    if (own.every((file) => !sheets.isRegistering(file))) return []
    const entries = own.map((file) => sheets.entryOf(file))
    if (isSettled(entries) && isSafeChain()) return []
    return [{ after, isOnFailure: isOnFailure(name), name, standIn: standInOf(name, entries) }]
  })
}

/**
 * The order of the chain with the given entries in their places.
 */
function orderOf(
  chain: readonly (readonly LayerOrderEntry[])[],
  placed: readonly Placed[],
): LayerOrder {
  const at = (count: number): LayerOrderEntry[] =>
    placed.filter((entry) => entry.after === count).map((entry) => entry.standIn)
  const placedChain = chain.flatMap((entries, index) => [...entries, ...at(index + 1)])
  const all = [...at(0), ...placedChain]
  const order = replayLayerOrder(all, READING)
  if (placed.length === 0 || order.outcome !== 'inverted' || order.count === 'all') return order
  // What was read is out of order and is not all seven, so the first stylesheet not read decides.
  const unread = all.map((entry) => replayLayerOrder([entry], READING))
  return unread.find((alone) => alone.outcome === 'cannot-tell') ?? order
}

/**
 * The order of the chain with the given entries in their places, or, when an ordinary load, which
 * links no failure's file, already shows it out of order, that.
 */
function judge(
  chain: readonly (readonly LayerOrderEntry[])[],
  placed: readonly Placed[],
): LayerOrder {
  const linked = placed.filter((entry) => !entry.isOnFailure)
  const onLoad = orderOf(chain, linked)
  const isStop = onLoad.outcome === 'inverted' && onLoad.count === 'all'
  return isStop || linked.length === placed.length ? onLoad : orderOf(chain, placed)
}

const isOther = (order: LayerOrder): boolean =>
  order.outcome === 'cannot-tell' && order.mark === OTHER

/**
 * The order of one route.
 */
export interface RouteOrder {
  readonly order: LayerOrder
  /**
   * When the order depends on where an entry's stylesheet is linked, each entry it would depend on
   * with that entry alone; otherwise none.
   */
  readonly undecided: readonly string[]
}

/**
 * Reads the order of a route's stylesheets.
 */
export function routeOrderOf(route: RouteManifest, sheets: Stylesheets): RouteOrder {
  const chain = chainOf(route, sheets)
  const placed = placedOf(route, sheets)
  const order = judge(chain, placed)
  if (order.outcome !== 'cannot-tell' || !isOther(order)) return { order, undecided: [] }
  const alone = placed.filter((entry) => isOther(judge(chain, [entry])))
  // Two entries can leave a route undecided that neither does alone: the first is then named.
  const undecided = alone.length > 0 ? alone.map((entry) => entry.name) : [order.stylesheet]
  return { order, undecided }
}

/**
 * Whether the route's stylesheets, its other entries' included, register all seven of Nave's
 * layers where every condition holds.
 */
export function isRegisteringAll(route: RouteManifest, { entryOf }: Stylesheets): boolean {
  const files = new Set([...route.chain, ...route.others].flatMap((entry) => entry.files))
  return replayLayerOrder([...files].map((file) => entryOf(file))).count === 'all'
}
