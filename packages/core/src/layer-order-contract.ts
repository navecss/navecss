/**
 * Nave's layer contract as positions, and the verdict on what a page registered. A page is
 * inverted when the order it registers among Nave's seven names and their parents (`tokens`,
 * `components`) is not the contract's. A name of the consumer's own is never compared, so one
 * registered first is lawful.
 */
import type { Found, LayerCount, LayerOrder } from './layer-order-types.ts'

/**
 * The verdict of one combination of conditions, with, when it is inverted, the positions in the
 * list judged of the offender and of the first later registration the contract places before it.
 */
export interface Verdict {
  readonly result: LayerOrder
  readonly pair?: readonly [number, number]
}

/**
 * Each name of the contract with its position: a top-level position, then a position among its
 * parent's sublayers.
 */
const POSITIONS: ReadonlyMap<string, readonly number[]> = new Map([
  ['atomic', [2]],
  ['components', [3]],
  ['components.consumer', [3, 1]],
  ['components.nave', [3, 0]],
  ['overrides', [4]],
  ['reset', [1]],
  ['tokens', [0]],
  ['tokens.defaults', [0, 0]],
  ['tokens.presets', [0, 1]],
])

/**
 * Nave's seven layer names, in alphabetical order.
 */
const NAVE_LAYERS: readonly string[] = POSITIONS.keys()
  .filter((name) => name !== 'tokens' && name !== 'components')
  .toArray()

/**
 * Whether `name` is one of Nave's seven names or their parents.
 */
export function isNaveName(name: string): boolean {
  return POSITIONS.has(name)
}

/**
 * Whether the contract places `earlier` before `later`, where neither contains the other.
 */
export function isPlacedBefore(earlier: string, later: string): boolean {
  const first = POSITIONS.get(earlier)!
  const second = POSITIONS.get(later)!
  const shared = Math.min(first.length, second.length)
  for (let index = 0; index < shared; index += 1) {
    if (first[index] !== second[index]) return first[index]! < second[index]!
  }
  return false
}

type LayerFound = Extract<Found, { kind: 'layer' }>

/**
 * The positions of the offender, the registration made earliest among those that precede a name
 * the contract places before them, and of the first such later registration; `undefined` when the
 * order holds. Each layer is given with its position in the list judged. One pass from the end
 * keeps where each name is next registered, so the first later registration each layer precedes
 * is found among the few names there are.
 */
function inversionOf(
  layers: readonly (readonly [LayerFound, number])[],
): readonly [number, number] | undefined {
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
 * The names of Nave's seven among `found`, in registration order, and how many there are.
 */
function countOf(found: readonly Found[]): { count: LayerCount; registered: string[] } {
  const registered = found
    .filter((item) => item.kind === 'layer' && NAVE_LAYERS.includes(item.name))
    .map((item) => (item as LayerFound).name)
  if (registered.length === 0) return { count: 'none', registered }
  return { count: registered.length === NAVE_LAYERS.length ? 'all' : 'some', registered }
}

/**
 * The index in `found` of the first stylesheet that could not be read before all seven names
 * were registered, or `found.length` when there is none.
 */
function firstBlindSpot(found: readonly Found[]): number {
  const seen = new Set<string>()
  for (const [index, item] of found.entries()) {
    if (item.kind === 'layer') seen.add(item.name)
    else if (NAVE_LAYERS.some((name) => !seen.has(name))) return index
  }
  return found.length
}

/**
 * The verdict on what a page registered in one combination of its conditions, each registration
 * new there, in the order it was made. Only what came before the first stylesheet it could not
 * read is judged, since that one may have registered anything; an inversion found there stands
 * whatever follows it.
 */
export function judge(found: readonly Found[]): Verdict {
  const counted = countOf(found)
  const blind = firstBlindSpot(found)
  const layers = found
    .slice(0, blind)
    .flatMap((item, at) => (item.kind === 'layer' ? [[item, at] as const] : []))
  const pair = inversionOf(layers)
  if (pair) {
    const { name, stylesheet, conditions } = found[pair[0]] as LayerFound
    const result: LayerOrder = {
      outcome: 'inverted',
      ...counted,
      layer: name,
      stylesheet,
      ...(conditions.length > 0 && { conditions }),
    }
    return { result, pair }
  }
  const unread = found[blind]
  if (unread?.kind === 'unreadable')
    return { result: { outcome: 'cannot-tell', ...counted, stylesheet: unread.stylesheet } }
  return { result: { outcome: 'holds', ...counted } }
}
