/**
 * Where webpack starts the `paths` of a config chain that has no `baseUrl`. From 16.3 on, Next.js
 * asks TypeScript which `paths` are in effect, and then walks the `extends` chain a second time for
 * the directory they start from, where it looks for a package with Node's `require.resolve`. The
 * second walk can miss a config TypeScript takes, such as `next.json` with a `next.js` beside it,
 * which Node takes first. Next.js says nothing, and starts the `paths` from another directory.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { ResolverFactory } from 'oxc-resolver'

import { isFile } from './config-extends.ts'
import { nearestHolder } from './package-places.ts'
import { packageNameOfSpecifier } from './packages.ts'

/**
 * The file an `extends` value that names a package leads to from `directory` in the second walk.
 */
export type FindStartConfig = (directory: string, value: string) => string | undefined

/**
 * What a `package.json` says of the config of its package.
 */
interface ConfigManifest {
  readonly exports?: unknown
  readonly tsconfig?: unknown
}

/**
 * The `package.json` in `file`, or `undefined` when it cannot be read.
 */
function readManifest(file: string): ConfigManifest | undefined {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as ConfigManifest
  } catch {
    return undefined
  }
}

/**
 * Finds the config a package provides as the second walk does: for a package named alone, what its
 * `exports` give, else its `tsconfig` field, else its `tsconfig.json`; and then what `require` finds
 * under the value. Only a JSON file counts. A package is found through a `node_modules` alone, and
 * not by its own name from inside it, where the resolver would take it. What it reads is kept, so
 * each read of a chain makes its own.
 */
export function createStartConfigFinder(): FindStartConfig {
  const node = new ResolverFactory({
    conditionNames: ['node', 'require', 'module-sync', 'node-addons'],
    extensions: ['.js', '.json', '.node'],
    mainFields: ['main'],
  })
  const find = (directory: string, value: string): string | undefined => {
    const from = nearestHolder(directory, packageNameOfSpecifier(value))
    if (from === undefined) return undefined
    const { path: file } = node.sync(from, value)
    return file?.endsWith('.json') === true ? file : undefined
  }
  const findInPackage = (directory: string, name: string): string | undefined => {
    const file = find(directory, `${name}/package.json`)
    const manifest = file === undefined ? undefined : readManifest(file)
    if (file === undefined || manifest === undefined) return undefined
    const exported = manifest.exports === undefined ? undefined : find(directory, name)
    if (exported !== undefined) return exported
    const field = typeof manifest.tsconfig === 'string' ? manifest.tsconfig : 'tsconfig.json'
    const named = path.resolve(path.dirname(file), field)
    return [named, `${named}.json`].find((one) => isFile(one))
  }
  return (directory, value) => {
    const isPackage = packageNameOfSpecifier(value) === value
    return (
      (isPackage ? findInPackage(directory, value) : undefined) ??
      find(directory, value) ??
      find(directory, `${value}/tsconfig.json`)
    )
  }
}
