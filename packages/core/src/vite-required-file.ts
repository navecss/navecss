/**
 * The file Node's `require()` loads for a specifier from a module: what a `createRequire()` take
 * reaches at run time, under the `require` conditions, which can differ from the file Vite's
 * resolver picks under the `import` ones.
 */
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
 * Whether `require()` in `from` loads `file` for `specifier`.
 */
export function isRequiredAs(specifier: string, from: string, file: string): boolean {
  const required = requiredFileOf(specifier, from)
  return required?.replaceAll('\\', '/') === file.replaceAll('\\', '/')
}
