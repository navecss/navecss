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
 * Judges the registrations of one world, each new there, in the order they were made.
 */
type Judging = (world: readonly Found[]) => Verdict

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
 * The conditions a registration needs, as keys: each written condition by its text, and each one
 * never printed by the key the walk gave it.
 */
const keysOf = (item: LayerFound): Set<string> =>
  new Set([...item.conditions.map((condition) => `written ${condition}`), ...item.unprinted])

const isSubset = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean =>
  [...a].every((key) => b.has(key))

/**
 * Orders two keys by their code units, which names a set of keys the same however it was built.
 */
const byCodeUnits = (a: string, b: string): number => (a < b ? -1 : Number(a > b))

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
 * The verdict of the world where `isApplied` says which of `items` apply, its pair given by
 * positions in the page's list. Each item is given with its position there, in the page's order.
 */
function worldVerdict(
  items: readonly (readonly [Found, number])[],
  isApplied: (item: LayerFound) => boolean,
  judging: Judging,
): Verdict {
  const registered = new Set<string>()
  const at: number[] = []
  const world: Found[] = []
  for (const [item, index] of items) {
    if (item.kind === 'layer') {
      if (!isApplied(item) || registered.has(item.name)) continue
      registered.add(item.name)
      registered.add(item.name.split('.', 1)[0]!)
    }
    at.push(index)
    world.push(item)
  }
  const verdict = judging(world)
  return verdict.pair === undefined
    ? verdict
    : { result: verdict.result, pair: [at[verdict.pair[0]]!, at[verdict.pair[1]]!] }
}

/**
 * What the world where every condition holds says of `found`, judged alone: no other world is
 * read, and nothing is reported as some from another. `judging` is the rule that reads one world,
 * so a scratch reader can differ from the real one in that rule alone.
 */
export function judgeIn(
  found: readonly Found[],
  isApplied: (item: LayerFound) => boolean,
  judging: Judging = judge,
): LayerOrder {
  return worldVerdict(
    found.map((item, at) => [item, at] as const),
    isApplied,
    judging,
  ).result
}

/**
 * A memo of worlds, each named by its sorted keys. A world is judged on the page's registrations
 * less those that are never new, and its first stylesheet that could not be read, which give the
 * verdict the whole page gives there: a registration never new is never counted, and only the
 * first unreadable stylesheet can come before all seven names. They are found through the keys
 * each needs, so a world reads only what may apply in it.
 */
function worldsOf(
  found: readonly Found[],
  registrations: readonly Registration[],
  judging: Judging,
): (keys: ReadonlySet<string>) => Verdict {
  const unread = found.findIndex((item) => item.kind === 'unreadable')
  const always: (readonly [Found, number])[] = unread === -1 ? [] : [[found[unread]!, unread]]
  const byKey = new Map<string, Registration[]>()
  for (const registration of registrations) {
    const [first] = registration.keys
    if (first === undefined) always.push([registration.item, registration.at])
    else byKey.set(first, [...(byKey.get(first) ?? []), registration])
  }
  const memo = new Map<string, Verdict>()
  return (keys) => {
    const name = JSON.stringify([...keys].toSorted(byCodeUnits))
    let verdict = memo.get(name)
    if (verdict === undefined) {
      const items = [...keys]
        .flatMap((key) => byKey.get(key) ?? [])
        .filter((registration) => isSubset(registration.keys, keys))
        .map((registration) => [registration.item, registration.at] as const)
      verdict = worldVerdict(
        [...always, ...items].toSorted((a, b) => a[1] - b[1]),
        () => true,
        judging,
      )
      memo.set(name, verdict)
    }
    return verdict
  }
}

const isEarlier = (a: readonly [number, number], b: readonly [number, number]): boolean =>
  a[0] < b[0] || (a[0] === b[0] && a[1] < b[1])

/**
 * Of two verdicts, the one that inverts by the earlier pair, `first` on a tie; `undefined` when
 * neither inverts.
 */
function earliestOf(first: Verdict | undefined, next: Verdict | undefined): Verdict | undefined {
  if (next?.pair === undefined) return first
  return first === undefined || isEarlier(next.pair, first.pair!) ? next : first
}

/**
 * The first inverting world among the worlds of the pairs `earlier` makes with each of `later`
 * that could invert.
 */
function inversionWith(
  earlier: Registration,
  later: readonly Registration[],
  worldOf: (keys: ReadonlySet<string>) => Verdict,
): Verdict | undefined {
  const inverting = later.filter((next) => isPlacedBefore(next.item.name, earlier.item.name))
  let first: Verdict | undefined
  for (const next of inverting)
    first = earliestOf(first, worldOf(new Set([...earlier.keys, ...next.keys])))
  return first
}

/**
 * The first inverting world among the worlds of each pair that could invert, by the earlier then
 * the later registration of the pair that inverts it; `undefined` when none inverts.
 */
function firstInversion(
  registrations: readonly Registration[],
  worldOf: (keys: ReadonlySet<string>) => Verdict,
): Verdict | undefined {
  let first: Verdict | undefined
  for (const [index, earlier] of registrations.entries()) {
    const later = registrations.slice(index + 1)
    first = earliestOf(first, inversionWith(earlier, later, worldOf))
  }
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
 * names of the world where every condition holds. `judging` is as in `judgeIn`.
 */
export function judgeEveryWorld(found: readonly Found[], judging: Judging = judge): LayerOrder {
  const all = judgeIn(found, () => true, judging)
  const registrations = registrationsOf(found)
  const worldOf = worldsOf(found, registrations, judging)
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
