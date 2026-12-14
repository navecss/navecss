/**
 * The worlds of a page's conditions. Each condition, compared as written, holds or does not, and
 * a stylesheet the page may not apply where it sits is a condition of its own; a registration
 * applies in a world where all of its conditions hold, and a stylesheet that could not be read
 * applies in every world. In each world a registration counts when its name is new there, and
 * registering a name registers its parent. The page is judged where every condition holds; when
 * that world holds, in the world of each pair of registrations that could invert, where exactly
 * their conditions hold, which is enough because any world that inverts through a pair keeps all
 * that pair's world keeps; and it cannot be told when the world where no condition holds cannot.
 * The number of worlds judged grows with the square of the registrations, never with 2^k.
 */
import type { Found, LayerOrder } from './layer-order-types.ts'

import { isPlacedBefore, judge, type Verdict } from './layer-order-contract.ts'

type LayerFound = Extract<Found, { kind: 'layer' }>

/**
 * A registration with its position in the page's list and the conditions it needs, as keys.
 */
interface Registration {
  readonly item: LayerFound
  readonly at: number
  readonly keys: ReadonlySet<string>
}

const TOKEN_LAYERS = new Set(['tokens.defaults', 'tokens.presets'])

/**
 * The conditions a registration needs, as keys: each written condition by its text, each entry
 * that may not apply by its position.
 */
const keysOf = (item: LayerFound): Set<string> =>
  new Set([
    ...item.conditions.map((condition) => `written ${condition}`),
    ...item.absent.map((entry) => `absent ${entry}`),
  ])

const isSubset = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean =>
  [...a].every((key) => b.has(key))

/**
 * The page's registrations, less each one that is never new: one whose name an earlier one
 * registers under a subset of its conditions.
 */
function registrationsOf(found: readonly Found[]): Registration[] {
  const kept: Registration[] = []
  for (const [at, item] of found.entries()) {
    if (item.kind !== 'layer') continue
    const keys = keysOf(item)
    const isShadowed = kept.some(
      (earlier) => earlier.item.name === item.name && isSubset(earlier.keys, keys),
    )
    if (!isShadowed) kept.push({ item, at, keys })
  }
  return kept
}

/**
 * The verdict of the world where `holds` says which registrations apply, its pair given by
 * positions in the page's list.
 */
function worldVerdict(found: readonly Found[], isApplied: (item: LayerFound) => boolean): Verdict {
  const registered = new Set<string>()
  const at: number[] = []
  const world = found.filter((item, index) => {
    if (item.kind === 'layer') {
      if (!isApplied(item) || registered.has(item.name)) return false
      registered.add(item.name)
      registered.add(item.name.split('.', 1)[0]!)
    }
    at.push(index)
    return true
  })
  const verdict = judge(world)
  return verdict.pair === undefined
    ? verdict
    : { result: verdict.result, pair: [at[verdict.pair[0]]!, at[verdict.pair[1]]!] }
}

/**
 * What the world where every condition holds says of `found`, judged alone: no other world is
 * read, and nothing is reported as some from another.
 */
export function judgeIn(
  found: readonly Found[],
  isApplied: (item: LayerFound) => boolean,
): LayerOrder {
  return worldVerdict(found, isApplied).result
}

/**
 * A memo of worlds, each named by its sorted keys.
 */
function worldsOf(found: readonly Found[]): (keys: ReadonlySet<string>) => Verdict {
  const memo = new Map<string, Verdict>()
  return (keys) => {
    const name = [...keys].toSorted((a, b) => a.localeCompare(b)).join('\n')
    let verdict = memo.get(name)
    if (verdict === undefined) {
      verdict = worldVerdict(found, (item) => isSubset(keysOf(item), keys))
      memo.set(name, verdict)
    }
    return verdict
  }
}

const isEarlier = (a: readonly [number, number], b: readonly [number, number]): boolean =>
  a[0] < b[0] || (a[0] === b[0] && a[1] < b[1])

/**
 * The inverting worlds of the pairs `earlier` makes with each of `later` that the contract places
 * before it.
 */
function inversionsFrom(
  earlier: Registration,
  later: readonly Registration[],
  worldOf: (keys: ReadonlySet<string>) => Verdict,
): Verdict[] {
  return later
    .filter((registration) => isPlacedBefore(registration.item.name, earlier.item.name))
    .map((registration) => worldOf(new Set([...earlier.keys, ...registration.keys])))
    .filter((verdict) => verdict.pair !== undefined)
}

/**
 * The first inverting world among the worlds of each pair that could invert, by the earlier then
 * the later registration of the pair that inverts it; `undefined` when none inverts.
 */
function firstInversion(
  registrations: readonly Registration[],
  worldOf: (keys: ReadonlySet<string>) => Verdict,
): Verdict | undefined {
  const inverting = registrations.flatMap((earlier, index) =>
    inversionsFrom(earlier, registrations.slice(index + 1), worldOf),
  )
  let first: Verdict | undefined
  for (const verdict of inverting)
    if (first?.pair === undefined || isEarlier(verdict.pair!, first.pair)) first = verdict
  return first
}

/**
 * Whether a world registers some of Nave's seven and not all, other than exactly the two token
 * layers.
 */
function isPartial({ count, registered }: LayerOrder): boolean {
  if (count !== 'some') return false
  return registered.length !== 2 || registered.some((name) => !TOKEN_LAYERS.has(name))
}

/**
 * Whether any world registers some of Nave's seven and not all, other than the two token layers.
 * The world where no condition holds and the world of each registration's own conditions are
 * enough: the sets that are not "some" are closed under union.
 */
function hasPartialWorld(
  registrations: readonly Registration[],
  worldOf: (keys: ReadonlySet<string>) => Verdict,
): boolean {
  const worlds = [new Set<string>(), ...registrations.map((registration) => registration.keys)]
  return worlds.some((keys) => isPartial(worldOf(keys).result))
}

/**
 * The verdict on `found` over every world of its conditions, with the count and the registered
 * names of the world where every condition holds.
 */
export function judgeEveryWorld(found: readonly Found[]): LayerOrder {
  const all = worldVerdict(found, () => true).result
  const registrations = registrationsOf(found)
  const worldOf = worldsOf(found)
  const finish = (result: LayerOrder): LayerOrder => {
    const { partial: _partial, ...rest } = result
    const counted = { ...rest, count: all.count, registered: all.registered }
    return hasPartialWorld(registrations, worldOf) ? { ...counted, partial: true } : counted
  }
  if (all.outcome === 'inverted') return finish(all)
  const first = firstInversion(registrations, worldOf)
  if (first !== undefined) return finish(first.result)
  const none = worldOf(new Set()).result
  return finish(
    none.outcome === 'cannot-tell'
      ? none
      : { outcome: 'holds', count: all.count, registered: all.registered },
  )
}
