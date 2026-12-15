/**
 * The order the browser computes among the contract's names, read from a list of registrations by
 * their first registrations and compared pair by pair: written apart from the reader, which
 * walks the registrations once. Not a test file.
 */

export const POSITIONS: Readonly<Record<string, readonly number[]>> = {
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
 * The name `name` sits under in the contract's tree, or `undefined` for a top-level name.
 */
const parentOf = (name: string): string | undefined => name.split('.').slice(0, -1)[0]

/**
 * Whether `name` is `ancestor` or one of its sublayers.
 */
const isWithin = (name: string, ancestor: string): boolean =>
  name === ancestor || name.startsWith(`${ancestor}.`)

/**
 * Whether the contract puts `a` before `b`, where two names are siblings.
 */
function isBefore(a: string, b: string): boolean {
  const [x, y] = [POSITIONS[a]!, POSITIONS[b]!]
  return x.at(-1)! < y.at(-1)!
}

/**
 * A registration of a generated page: the name it writes.
 */
interface Registration {
  readonly name: string
}

/**
 * The names of the contract, and the first registration of each in `layers`: where the name or
 * one of its sublayers is first registered. That is the browser's place for a top-level name and
 * for a sublayer alike, since a sublayer has no sublayers of its own.
 */
function firstRegistrations(
  layers: readonly (readonly [Registration, number])[],
): Map<string, number> {
  const first = new Map<string, number>()
  for (const name of Object.keys(POSITIONS)) {
    const at = layers.find(([event]) => isWithin(event.name, name))?.[1]
    if (at !== undefined) first.set(name, at)
  }
  return first
}

/**
 * The offender of a world and the registration it is judged against, as positions in the page's
 * events: the earliest registration that first registers a name ahead of a sibling the contract
 * places before it, and the earliest first registration of such a sibling.
 */
export function offenderOf(
  layers: readonly (readonly [Registration, number])[],
): readonly [number, number] | undefined {
  const first = firstRegistrations(layers)
  for (const [, at] of layers) {
    const rivals = [...first].flatMap(([name, place]) =>
      place === at
        ? [...first]
            .filter(
              ([other, later]) =>
                later > at && parentOf(other) === parentOf(name) && isBefore(other, name),
            )
            .map(([, later]) => later)
        : [],
    )
    if (rivals.length > 0) return [at, Math.min(...rivals)]
  }
  return undefined
}
