/**
 * The folders of `node_modules/` that webpack takes for a package. It goes by the name and the
 * version in the `package.json` there, and reads no other file of one.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

export const MODULES = 'node_modules'

/**
 * A part of a package's name as webpack reads it from a path, a scope's with its `@`.
 */
const PACKAGE_NAME_PART = /^@?[^.@][^@]*$/u

/**
 * The folder of `node_modules/` that holds `directory`, or is it, and that webpack takes for a
 * package: `<name>/` or `@<scope>/<name>/`. Webpack starts at the first `node_modules/` of the path
 * and goes on to the one inside a package when there is one. A name that starts with a dot, or that
 * has an `@` further on, is no package's: webpack reads such a folder like any other, as it does a
 * store's `node_modules/.pnpm/`.
 */
export function packageFolderOf(directory: string): string | undefined {
  const segments = directory.split(path.sep)
  let start = segments.indexOf(MODULES) + 1
  while (start > 0) {
    const end = start + (segments[start]?.startsWith('@') ? 2 : 1)
    const name = segments.slice(start, end)
    if (name.length < end - start || name.some((part) => !PACKAGE_NAME_PART.test(part))) break
    // What is in the `node_modules/` of a package, and in none of its packages, is the outer one's.
    if (segments[end] !== MODULES || end + 1 === segments.length) {
      return segments.slice(0, end).join(path.sep)
    }
    start = end + 1
  }
  return undefined
}

/**
 * Whether the `package.json` in `folder` gives a name.
 */
function hasPackageName(folder: string): boolean {
  try {
    const manifest = JSON.parse(readFileSync(path.join(folder, 'package.json'), 'utf8')) as {
      readonly name?: unknown
    }
    return Boolean(manifest.name)
  } catch {
    return false
  }
}

/**
 * Whether webpack takes a folder that holds `file` for a package and finds no name for it, so that
 * nothing tells it of an edit there. `named` keeps what was found, by folder.
 */
export function isUnreadByWebpack(file: string, named: Map<string, boolean>): boolean {
  const folder = packageFolderOf(path.dirname(file))
  if (folder === undefined) return false
  const isNamed = named.get(folder) ?? hasPackageName(folder)
  named.set(folder, isNamed)
  return !isNamed
}
