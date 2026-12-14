/**
 * The file Node's `require()` loads for a specifier from a module: what a `createRequire()` take
 * reaches at run time, under the `require` conditions, which can differ from the file Vite's
 * resolver picks under the `import` ones.
 */
import { realpathSync } from 'node:fs'
import { createRequire } from 'node:module'

/**
 * The file `createRequire()` in `from` loads for `specifier`, or `undefined` when `require()`
 * resolves it to none from there (the path is not absolute, the package is not installed, or its
 * `exports` map has no entry the `require` conditions match).
 */
export function requiredFileOf(specifier: string, from: string): string | undefined {
  try {
    return createRequire(from).resolve(specifier)
  } catch {
    return undefined
  }
}

/**
 * `file` with every link in its path followed, or `file` itself where it cannot be read.
 */
function realPathOf(file: string): string {
  try {
    return realpathSync(file)
  } catch {
    return file
  }
}

/**
 * Whether `require()` in `from` loads `file` for `specifier`. Node names the real path of the file
 * it loads, while the path of `file` can run through a link (Vite names it so under
 * `resolve.preserveSymlinks`), so the two are compared by their real paths.
 */
export function isRequiredAs(specifier: string, from: string, file: string): boolean {
  const required = requiredFileOf(specifier, from)
  if (required === undefined) return false
  return realPathOf(required).replaceAll('\\', '/') === realPathOf(file).replaceAll('\\', '/')
}
