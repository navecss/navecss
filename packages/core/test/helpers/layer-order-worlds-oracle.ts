/**
 * A brute-force reading of a page's layer order, written apart from the reader so the two can be
 * compared: it judges every one of the 2^k worlds a page's k conditions make, where the reader
 * judges only the few worlds that can decide the page. A case is generated from a seed as a list
 * of registrations, so the oracle reads the registrations themselves and the reader reads the CSS
 * they are written as; the cases are `layer-order-worlds-cases.ts`'s. Not a test file.
 */
import type { LayerOrder, LayerOrderEntry } from '../../src/collect.ts'

import { NAVE_NAMES } from './layer-order-mutants.ts'

/**
 * One `@layer` statement of a generated stylesheet: the names it registers, and the `@media`
 * queries it sits in, outermost first.
 */
export interface Statement {
  readonly names: readonly string[]
  readonly media: readonly string[]
}

/**
 * One stylesheet of a generated page: read, under a link's `media` value and possibly absent, or
 * a stylesheet the build could not read.
 */
export type CaseEntry =
  | {
      readonly isAbsent: boolean
      readonly kind: 'sheet'
      readonly media: string | undefined
      readonly statements: readonly Statement[]
      readonly stylesheet: string
    }
  | { readonly kind: 'unread'; readonly stylesheet: string }

export type Case = readonly CaseEntry[]

/**
 * One thing the page does, in document order: a registration with the conditions it sits under
 * (each a key; written ones also printed), or a stylesheet that could not be read.
 */
export type Event =
  | {
      readonly keys: readonly string[]
      readonly kind: 'layer'
      readonly name: string
      readonly printed: readonly string[]
      readonly stylesheet: string
    }
  | { readonly kind: 'unread'; readonly stylesheet: string }

const POSITIONS: Readonly<Record<string, readonly number[]>> = {
  tokens: [0],
  'tokens.defaults': [0, 0],
  'tokens.presets': [0, 1],
  reset: [1],
  atomic: [2],
  components: [3],
  'components.nave': [3, 0],
  'components.consumer': [3, 1],
  overrides: [4],
}

/**
 * Whether the contract puts `a` before `b`.
 */
function isBefore(a: string, b: string): boolean {
  const [x, y] = [POSITIONS[a]!, POSITIONS[b]!]
  for (let index = 0; index < Math.min(x.length, y.length); index += 1)
    if (x[index] !== y[index]) return x[index]! < y[index]!
  return false
}

/**
 * The events of a case, in document order. A name that is not one of Nave's is left out: it
 * never decides the order.
 */
export function eventsOf(page: Case): Event[] {
  return page.flatMap((entry, index): Event[] => {
    if (entry.kind === 'unread') return [{ kind: 'unread', stylesheet: entry.stylesheet }]
    const outer = entry.media === undefined ? [] : [entry.media]
    const absent = entry.isAbsent ? [`absent ${index}`] : []
    return entry.statements.flatMap((statement) => {
      const printed = [...outer, ...statement.media.map((query) => `@media ${query}`)]
      const keys = [...printed.map((text) => `written ${text}`), ...absent]
      return statement.names
        .filter((name) => Object.hasOwn(POSITIONS, name))
        .map((name) => ({
          kind: 'layer' as const,
          name,
          keys,
          printed,
          stylesheet: entry.stylesheet,
        }))
    })
  })
}

/**
 * The CSS entries a case is written as, which the reader takes.
 */
export function entriesOfCase(page: Case): LayerOrderEntry[] {
  return page.map((entry) => {
    if (entry.kind === 'unread') return { stylesheet: entry.stylesheet, unreadable: true }
    const css = entry.statements
      .map((statement) =>
        statement.media.reduceRight(
          (inner, query) => `@media ${query} { ${inner} }`,
          `@layer ${statement.names.join(', ')};`,
        ),
      )
      .join('\n')
    return {
      stylesheet: entry.stylesheet,
      css,
      ...(entry.media !== undefined && { conditions: [entry.media] }),
      ...(entry.isAbsent && { possiblyAbsent: true }),
    }
  })
}

interface WorldResult {
  readonly result: LayerOrder
  /**
   * The positions of the offender and of the first later registration placed before it.
   */
  readonly pair?: readonly [number, number]
  readonly seven: ReadonlySet<string>
}

/**
 * The events that apply in `world`: each registration whose keys all hold and whose name is new.
 */
function applied(events: readonly Event[], world: ReadonlySet<string>): [Event, number][] {
  const registered = new Set<string>()
  const out: [Event, number][] = []
  for (const [index, event] of events.entries()) {
    if (event.kind === 'layer') {
      if (event.keys.some((key) => !world.has(key)) || registered.has(event.name)) continue
      registered.add(event.name)
      registered.add(event.name.split('.', 1)[0]!)
    }
    out.push([event, index])
  }
  return out
}

/**
 * The first unread stylesheet seen before all seven names, as a position in `list`.
 */
function blindSpotOf(list: readonly [Event, number][]): number {
  const seen = new Set<string>()
  const at = list.findIndex(([event]) => {
    if (event.kind === 'layer') seen.add(event.name)
    return event.kind === 'unread' && NAVE_NAMES.some((name) => !seen.has(name))
  })
  return at === -1 ? list.length : at
}

/**
 * The count of a world that registers `size` of Nave's seven.
 */
function countOf(size: number): LayerOrder['count'] {
  if (size === 0) return 'none'
  return size === 7 ? 'all' : 'some'
}

/**
 * The verdict of one world, judged on its own.
 */
function judgeWorld(events: readonly Event[], world: ReadonlySet<string>): WorldResult {
  const list = applied(events, world)
  const registered = list
    .map(([event]) => event)
    .filter(
      (event) => event.kind === 'layer' && (NAVE_NAMES as readonly string[]).includes(event.name),
    )
    .map((event) => (event as Extract<Event, { kind: 'layer' }>).name)
  const counted = { count: countOf(registered.length), registered } as const
  const blind = blindSpotOf(list)
  const layers = list.slice(0, blind).filter(([event]) => event.kind === 'layer') as [
    Extract<Event, { kind: 'layer' }>,
    number,
  ][]
  for (const [index, [earlier, at]] of layers.entries()) {
    const later = layers.slice(index + 1).find(([event]) => isBefore(event.name, earlier.name))
    if (later === undefined) continue
    const conditions = earlier.printed.length > 0 ? { conditions: earlier.printed } : {}
    const result = {
      outcome: 'inverted' as const,
      ...counted,
      layer: earlier.name,
      stylesheet: earlier.stylesheet,
      ...conditions,
    }
    return { result, pair: [at, later[1]], seven: new Set(registered) }
  }
  const unread = list[blind]?.[0]
  const result: LayerOrder =
    unread === undefined
      ? { outcome: 'holds', ...counted }
      : { outcome: 'cannot-tell', ...counted, stylesheet: unread.stylesheet }
  return { result, seven: new Set(registered) }
}

/**
 * Every subset of `keys`.
 */
function everyWorld(keys: readonly string[]): ReadonlySet<string>[] {
  return Array.from(
    { length: 2 ** keys.length },
    (_, mask) => new Set(keys.filter((_key, bit) => (mask >> bit) & 1)),
  )
}

/**
 * Whether a world's set of Nave's seven is "some" in the sense the warning reads: not none, not
 * all, and not exactly the two token layers.
 */
function isPartialSet(seven: ReadonlySet<string>): boolean {
  if (seven.size === 0 || seven.size === 7) return false
  return !(seven.size === 2 && seven.has('tokens.defaults') && seven.has('tokens.presets'))
}

/**
 * Whether pair `a` comes before pair `b`, by the offender then the later registration.
 */
const isEarlier = (a: readonly [number, number], b: readonly [number, number]): boolean =>
  a[0] < b[0] || (a[0] === b[0] && a[1] < b[1])

/**
 * What a page reads as, judged over every world of its conditions.
 */
export function oracle(page: Case): LayerOrder {
  const events = eventsOf(page)
  const keys = [...new Set(events.flatMap((event) => (event.kind === 'layer' ? event.keys : [])))]
  const worlds = everyWorld(keys)
  const readings = worlds.map((world) => judgeWorld(events, world))
  const all = readings.at(-1)!
  const { count, registered } = all.result
  const partial = readings.some((reading) => isPartialSet(reading.seven))
    ? { partial: true as const }
    : {}
  const finish = (result: LayerOrder): LayerOrder => ({ ...result, count, registered, ...partial })
  if (all.result.outcome === 'inverted') return finish(all.result)
  let first: WorldResult | undefined
  for (const reading of readings)
    if (reading.pair && (first?.pair === undefined || isEarlier(reading.pair, first.pair)))
      first = reading
  if (first !== undefined) return finish(first.result)
  const none = readings[0]!
  return finish(
    none.result.outcome === 'cannot-tell' ? none.result : { outcome: 'holds', count, registered },
  )
}

/**
 * What the world where every condition holds says of a page, judged alone.
 */
export function allHeldOf(page: Case): LayerOrder {
  const events = eventsOf(page)
  const keys = new Set(events.flatMap((event) => (event.kind === 'layer' ? event.keys : [])))
  return judgeWorld(events, keys).result
}
