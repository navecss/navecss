/**
 * The version of Next.js a project has, and what depends on it when webpack reads the config.
 */
import { readFileSync } from 'node:fs'
import { findPackageJSON } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

/**
 * Where webpack starts the `paths` of a config that has no `baseUrl`: the directory of the config
 * that sets them, or the project directory.
 */
export type PathsStart = 'config' | 'project'

/**
 * The version of the `next` in the nearest `node_modules` at or above `dir`, or `unknown`. A copy
 * that only `NODE_PATH` leads to is not the project's, so it does not count.
 */
export function nextVersion(dir: string): string {
  try {
    const file = findPackageJSON('next', pathToFileURL(path.join(dir, 'package.json')))
    const manifest = JSON.parse(readFileSync(file ?? '', 'utf8')) as { version?: unknown }
    return typeof manifest.version === 'string' ? manifest.version : 'unknown'
  } catch {
    return 'unknown'
  }
}

/**
 * Where webpack starts `paths` with no `baseUrl` in the Next.js of the project in `dir`: from the
 * project before 16.2.12, and from the config that sets them since. Both, for a version that cannot
 * be read, and for a prerelease of 16.3 or earlier, which can have either.
 */
export function pathsStartsOf(dir: string): readonly PathsStart[] {
  const parts = /^(\d+)\.(\d+)\.(\d+)(-)?/u.exec(nextVersion(dir))
  if (parts === null) return ['project', 'config']
  const [major = 0, minor = 0, patch = 0] = parts.slice(1, 4).map(Number)
  const isAfter = (than: readonly [number, number, number]): boolean =>
    (major - than[0] || minor - than[1] || patch - than[2]) >= 0
  if (parts[4] !== undefined && !isAfter([16, 4, 0])) return ['project', 'config']
  return [isAfter([16, 2, 12]) ? 'config' : 'project']
}
