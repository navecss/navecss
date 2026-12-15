/**
 * Nave's layer contract as positions, and the verdict on what a page registered. A page is
 * inverted when the order the browser computes among Nave's seven names and their parents
 * (`tokens`, `components`) is not the contract's. The browser places a top-level layer at its
 * first registration, which may be a sublayer's, and orders a parent's sublayers among themselves
 * at their own first registrations, so two names are compared as the siblings that contain them
 * are. A name of the consumer's own is never compared, so one registered first is lawful.
 */
import type { Found, LayerCount, LayerOrder } from './layer-order-types.ts'

/**
 * The verdict of one combination of conditions, with, when it is inverted, the positions in the
 * list judged of the offender and of the earliest later registration that first registers a
 * sibling the contract places before it.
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

/**
 * The parent of a sublayer's name, or `undefined` for a top-level name.
 */
const parentOf = (name: string): string | undefined =>
  name.includes('.') ? name.slice(0, name.indexOf('.')) : undefined

/**
 * Whether two names are siblings: both top-level, or both sublayers of one parent.
 */
const areSiblings = (a: string, b: string): boolean => a !== b && parentOf(a) === parentOf(b)

type LayerFound = Extract<Found, { kind: 'layer' }>

/**
 * Finds the offender and the first later registration it is judged against, as positions in the
 * list judged; `undefined` when the order holds.
 */
export type Inversion = (
  layers: readonly (readonly [LayerFound, number])[],
) => readonly [number, number] | undefined

/**
 * The names a registration first registers, given those already placed: its parent when that is
 * new, then the name itself.
 */
function placedBy(name: string, placed: ReadonlySet<string>): string[] {
  const parent = parentOf(name)
  return [...(parent === undefined ? [] : [parent]), name].filter((each) => !placed.has(each))
}

/**
 * The positions of the offender, the registration made earliest that first registers a name ahead
 * of a sibling the contract places before it, and of the earliest later registration that first
 * registers such a sibling; `undefined` when the order holds. Each layer is given with its
 * position in the list judged. A top-level name takes its place at its first registration, its own
 * or a sublayer's, and a sublayer at its own, so each registration is read for the names it
 * places, and the siblings among them are compared.
 */
const inversionOf: Inversion = (layers) => {
  const placeOf = new Map<string, number>()
  const placedAt = layers.map(([layer], index) => {
    const names = placedBy(layer.name, new Set(placeOf.keys()))
    for (const name of names) placeOf.set(name, index)
    return names
  })
  let pair: readonly [number, number] | undefined
  for (let index = layers.length - 1; index >= 0; index -= 1) {
    const later = earliestRival(placedAt[index]!, placeOf, index)
    if (later !== undefined) pair = [layers[index]![1], layers[later]![1]]
  }
  return pair
}

/**
 * The position of the earliest registration after `index` that first registers a sibling the
 * contract places before one of `names`, which the registration at `index` first registers.
 */
function earliestRival(
  names: readonly string[],
  placeOf: ReadonlyMap<string, number>,
  index: number,
): number | undefined {
  const places = [...placeOf].filter(([, at]) => at > index)
  const rivals = names.flatMap((name) =>
    places.filter(([other]) => areSiblings(other, name) && isPlacedBefore(other, name)),
  )
  return rivals.length === 0 ? undefined : Math.min(...rivals.map(([, at]) => at))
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
export function judgeBy(found: readonly Found[], invert: Inversion): Verdict {
  const counted = countOf(found)
  const blind = firstBlindSpot(found)
  const layers = found
    .slice(0, blind)
    .flatMap((item, at) => (item.kind === 'layer' ? [[item, at] as const] : []))
  const pair = invert(layers)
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
    return {
      result: {
        outcome: 'cannot-tell',
        ...counted,
        stylesheet: unread.stylesheet,
        ...(unread.mark !== undefined && { mark: unread.mark }),
      },
    }
  return { result: { outcome: 'holds', ...counted } }
}

/**
 * The verdict on `found`, each registration new, by the order the browser computes.
 */
export const judge = (found: readonly Found[]): Verdict => judgeBy(found, inversionOf)
