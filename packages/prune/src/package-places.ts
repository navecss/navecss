/**
 * Where a package is looked for through `node_modules`.
 */
import { existsSync } from 'node:fs'
import path from 'node:path'

/**
 * Each place the package `name` is looked for from `from`, in every directory up to the one that
 * holds it: the package's place in a `node_modules` that is there, and the `node_modules` of a
 * directory that has none, which one entry per directory covers whatever the package. `found` is
 * the place that holds it, `undefined` when none does.
 */
export function packagePlaces(
  from: string,
  name: string,
): { readonly found: string | undefined; readonly looked: readonly string[] } {
  const looked: string[] = []
  for (let directory = from; ; directory = path.dirname(directory)) {
    const modules = path.join(directory, 'node_modules')
    const candidate = path.join(modules, name)
    looked.push(existsSync(modules) ? candidate : modules)
    if (existsSync(candidate)) return { found: candidate, looked }
    if (path.dirname(directory) === directory) return { found: undefined, looked }
  }
}

/**
 * The directory whose `node_modules` holds the copy of the package `name` found at `found`, with
 * the separator at its end.
 */
function holderOf(found: string, name: string): string {
  return found.slice(0, -path.join('node_modules', name).length)
}

/**
 * The directory whose `node_modules` holds the nearest copy of the package `name` that can be found
 * from `from`, or `undefined` when none holds one.
 */
export function nearestHolder(from: string, name: string): string | undefined {
  const { found } = packagePlaces(from, name)
  return found === undefined ? undefined : path.resolve(holderOf(found, name))
}

/**
 * Each installed copy of the package `name` that can be found from `from`, the nearest first, with
 * the directory a lookup that gets to it starts from. When no further one is there, the last entry
 * has no `found`.
 * @yields {object} The copy, and where it was looked for.
 */
export function* packageCopies(
  from: string,
  name: string,
): Generator<ReturnType<typeof packagePlaces> & { readonly from: string }> {
  for (let directory = from; ;) {
    const places = packagePlaces(directory, name)
    yield { ...places, from: directory }
    if (places.found === undefined) return
    const holder = holderOf(places.found, name)
    directory = path.dirname(holder)
    if (directory === holder) return
  }
}
