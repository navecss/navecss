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
