/**
 * Reads the stylesheet lists of one page's manifest: `entryCSSFiles`, which maps each entry (a
 * layout, the page, a boundary) to the files it loads. Next.js does not document it, and a release
 * can change its shape, so a value this does not know is told from a page with no stylesheet: the
 * first is a list the check could not read, the second a page with no CSS.
 */
import { existsSync } from 'node:fs'
import path from 'node:path'

/**
 * The files an entry lists, relative to the build directory. An item with no path this reads is
 * kept as a name the build directory does not hold, so the list is not read as whole.
 */
function filesOf(list: readonly unknown[]): string[] {
  return list.map((item: unknown) => {
    const file = typeof item === 'string' ? item : (item as { path?: unknown } | null)?.path
    return typeof file === 'string' ? file : `(an item with no path: ${JSON.stringify(item)})`
  })
}

/**
 * The project's App Router directory, project-relative: `app`, or `src/app` when there is no
 * `app`, as Next.js looks for them.
 */
export function appDirectoryOf(dir: string): string {
  return existsSync(path.join(dir, 'app')) || !existsSync(path.join(dir, 'src/app'))
    ? 'app'
    : 'src/app'
}

/**
 * The entry a manifest key names, project-relative with `/` separators, or `undefined` for a key
 * outside the App Router directory (Next.js's own `not-found` and `global-error`, the project
 * itself). A Turbopack key is relative to a directory holding the project, so each of the
 * project's ancestors is tried, farthest first: a far one lands inside the app directory only when
 * the key spells the whole path, while a near one can land there by the project's own path.
 */
function entryOf(key: string, dir: string, appDirectory: string): string | undefined {
  const absoluteApp = path.join(dir, appDirectory)
  const inside = (absolute: string): string | undefined => {
    const relative = path.relative(absoluteApp, absolute)
    if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) return undefined
    return `${appDirectory}/${relative.split(path.sep).join('/')}`
  }
  if (!key.startsWith('[project]/')) return path.isAbsolute(key) ? inside(key) : undefined
  const below = key.slice('[project]/'.length)
  const roots = [dir]
  while (path.dirname(roots.at(-1)!) !== roots.at(-1)) roots.push(path.dirname(roots.at(-1)!))
  for (const root of roots.toReversed()) {
    const entry = inside(path.join(root, below))
    if (entry !== undefined) return entry
  }
  return undefined
}

/**
 * Where a page's manifest is read for: the project, its App Router directory and the config's
 * `pageExtensions`, absent when it sets none.
 */
export interface Place {
  readonly appDirectory: string
  readonly dir: string
  readonly pageExtensions?: readonly string[] | undefined
}

/**
 * The entry without what a page extension leaves of itself in its key. Next.js drops only what
 * follows a file's last dot, so with `page.jsx` in `pageExtensions` it keys `app/layout.page.jsx`
 * as `app/layout.page`, which is the layout `app/layout`. An entry with any other ending is kept.
 */
function withoutExtension(entry: string, pageExtensions: readonly string[]): string {
  const { dir, base } = path.posix.parse(entry)
  const [name = '', ...rest] = base.split('.')
  const isLeft = pageExtensions.some(
    (extension) => extension.includes('.') && path.posix.parse(extension).name === rest.join('.'),
  )
  return isLeft ? `${dir}/${name}` : entry
}

/**
 * Whether a value maps each key to a list, as `entryCSSFiles` does.
 */
function isListed(value: unknown): value is Readonly<Record<string, readonly unknown[]>> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  return Object.values(value).every((list) => Array.isArray(list))
}

/**
 * The entries of the App Router directory that a page's manifest lists, each with its files, or
 * `undefined` when the lists have a shape this does not read: `entryCSSFiles` does not map each key
 * to a list, or some key lists a file and no key names an entry of that directory. With no file
 * listed, that last shape cannot be told from a page with no CSS, so it is read as one.
 * @param manifest The page's manifest, as data.
 * @param place Where the project and its App Router directory are, and its page extensions.
 */
export function listedIn(manifest: unknown, place: Place): Map<string, string[]> | undefined {
  const byKey = (manifest as { entryCSSFiles?: unknown } | null)?.entryCSSFiles
  if (!isListed(byKey)) return undefined
  const listed = new Map<string, string[]>()
  for (const [key, list] of Object.entries(byKey)) {
    const entry = entryOf(key, place.dir, place.appDirectory)
    if (entry === undefined) continue
    listed.set(withoutExtension(entry, place.pageExtensions ?? []), filesOf(list))
  }
  const isListing = Object.values(byKey).some((list) => list.length > 0)
  return isListing && listed.size === 0 ? undefined : listed
}
