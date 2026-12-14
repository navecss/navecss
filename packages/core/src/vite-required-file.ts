/**
 * The file Node's `require()` loads for a specifier from a module: what a `createRequire()` take
 * reaches at run time, under the `require` conditions, which can differ from the file Vite's
 * resolver picks under the `import` ones.
 */
import { realpathSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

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
 * Whether two paths are the same one, however their separators are written and whatever the case
 * of a drive letter. A backslash is a separator only where `host` says it is: on POSIX it is a
 * character of a file name. `host` is the path module to resolve with.
 */
export function isSamePath(
  first: string,
  second: string,
  host: Pick<typeof path, 'resolve' | 'sep'> = path,
): boolean {
  const keyOf = (value: string): string => {
    const resolved = host.resolve(value)
    return (host.sep === '\\' ? resolved.replaceAll('\\', '/') : resolved).replace(
      /^[a-z]:/u,
      (drive) => drive.toUpperCase(),
    )
  }
  return keyOf(first) === keyOf(second)
}

/**
 * Whether `file` lies inside `directory`, both by their real paths, so a link in either is
 * followed, and not under a `node_modules` folder of it, which holds another package's files.
 */
export function isInsideDirectory(file: string, directory: string): boolean {
  const relative = path.relative(realPathOf(directory), realPathOf(file))
  const isOutside = relative === '..' || relative.startsWith(`..${path.sep}`)
  if (relative === '' || isOutside || path.isAbsolute(relative)) return false
  return !relative.split(path.sep).includes('node_modules')
}

/**
 * Whether `require()` in `from` loads `file` for `specifier`. Node names the real path of the file
 * it loads, while the path of `file` can run through a link (Vite names it so under
 * `resolve.preserveSymlinks`), so the two are compared by their real paths.
 */
export function isRequiredAs(specifier: string, from: string, file: string): boolean {
  const required = requiredFileOf(specifier, from)
  if (required === undefined) return false
  return isSamePath(realPathOf(required), realPathOf(file))
}
