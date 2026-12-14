/**
 * Nave's layer contract as positions, and the verdict on what a page registered. A page is
 * inverted when the order it registers among Nave's seven names and their parents (`tokens`,
 * `components`) is not the contract's. A name of the consumer's own is never compared, so one
 * registered first is lawful.
 */
import type { Found, LayerCount, LayerOrder } from './layer-order-types.ts'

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
 * Nave's seven layer names, in the contract's order.
 */
export const NAVE_LAYERS: readonly string[] = POSITIONS.keys()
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
function isPlacedBefore(earlier: string, later: string): boolean {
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
 * The offender: the registration made earliest among those that precede a name the contract
 * places before them, or `undefined` when the order holds.
 */
function offenderOf(layers: readonly LayerFound[]): LayerFound | undefined {
  return layers.find((earlier, index) =>
    layers.slice(index + 1).some((later) => isPlacedBefore(later.name, earlier.name)),
  )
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
 * The verdict on what a page registered, in the order it did. Only what came before the first
 * stylesheet it could not read is judged, since that one may have registered anything; an
 * inversion found there stands whatever follows it.
 */
export function judge(found: readonly Found[]): LayerOrder {
  const counted = countOf(found)
  const blind = firstBlindSpot(found)
  const layers = found.slice(0, blind).filter((item): item is LayerFound => item.kind === 'layer')
  const offender = offenderOf(layers)
  if (offender) {
    const { name, stylesheet, conditions } = offender
    return {
      outcome: 'inverted',
      ...counted,
      layer: name,
      stylesheet,
      ...(conditions.length > 0 && { conditions }),
    }
  }
  const unread = found[blind]
  if (unread?.kind === 'unreadable')
    return { outcome: 'cannot-tell', ...counted, stylesheet: unread.stylesheet }
  return { outcome: 'holds', ...counted }
}
