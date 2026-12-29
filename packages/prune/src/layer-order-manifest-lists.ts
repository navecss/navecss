/**
 * Reads the stylesheet lists of one page's manifest: `entryCSSFiles`, which maps each entry (a
 * layout, the page, a boundary) to the files it loads. Next.js does not document it, and a release
 * can change its shape, so a value this does not know is told from a page with no stylesheet: the
 * first is a list the check could not read, the second a page with no CSS.
 */
import { existsSync } from 'node:fs'
import path from 'node:path'

import { findEntries } from './entries.ts'
import { shownWith } from './layer-order-shown.ts'
import { realFileOf } from './source-files.ts'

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

const TURBOPACK_ROOT = '[project]/'

/**
 * The paths a Turbopack key can stand for. It is relative to a directory holding the project, so
 * each of the project's ancestors is tried, farthest first: a far one lands inside the app directory
 * only when the key spells the whole path, while a near one can land there by the project's own
 * path.
 */
function pathsOf(key: string, dir: string): string[] {
  const roots = [dir]
  while (path.dirname(roots.at(-1)!) !== roots.at(-1)) roots.push(path.dirname(roots.at(-1)!))
  return roots.toReversed().map((root) => path.join(root, key.slice(TURBOPACK_ROOT.length)))
}

/**
 * A file's path without what follows its last dot, as Next.js writes it in a key.
 */
function keyPathOf(file: string): string {
  const { dir, name } = path.parse(file)
  return path.join(dir, name)
}

/**
 * The App Router entries of a project, each project-relative.
 */
interface AppEntries {
  readonly entries: readonly string[]
  /**
   * The entries that share a file through a symbolic link, as Next.js writes each in a key, by the
   * path of that file as Turbopack writes it: a linked entry is keyed there by the file it leads
   * to, whose own path counts only when it is an entry too. A file no link leads to is left out.
   */
  readonly shared: ReadonlyMap<string, readonly string[]>
}

/**
 * Finds the App Router entries, and those that share a file.
 * @param dir The project directory.
 * @param appDirectory The App Router directory, project-relative.
 * @param pageExtensions The config's `pageExtensions`, absent when it sets none.
 */
export function sharedEntries(
  dir: string,
  appDirectory: string,
  pageExtensions?: readonly string[],
): AppEntries {
  const app = path.join(dir, appDirectory, path.sep)
  const files = findEntries(dir, pageExtensions).files.filter((file) => file.startsWith(app))
  const sharing = Map.groupBy(files, (file) => keyPathOf(realFileOf(file)))
  const shared = new Map<string, string[]>()
  for (const [key, entries] of sharing) {
    const keys = entries.map((file) => keyPathOf(file))
    if (keys.every((own) => own === key)) continue
    shared.set(
      key,
      keys.map((own) => path.relative(dir, own).split(path.sep).join('/')),
    )
  }
  const entries = files.map((file) =>
    withoutExtension(
      path.relative(dir, keyPathOf(file)).split(path.sep).join('/'),
      pageExtensions ?? [],
    ),
  )
  return { entries, shared }
}

/**
 * The entry a manifest key names, project-relative with `/` separators, or `undefined` for a key
 * outside the App Router directory (Next.js's own `not-found` and `global-error`, the project
 * itself).
 */
function entryOf(key: string, dir: string, appDirectory: string): string | undefined {
  const absoluteApp = path.join(dir, appDirectory)
  const inside = (absolute: string): string | undefined => {
    const relative = path.relative(absoluteApp, absolute)
    if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) return undefined
    return `${appDirectory}/${relative.split(path.sep).join('/')}`
  }
  if (!key.startsWith(TURBOPACK_ROOT)) return path.isAbsolute(key) ? inside(key) : undefined
  return pathsOf(key, dir)
    .map((file) => inside(file))
    .find((entry) => entry !== undefined)
}

/**
 * Where a page's manifest is read for: the project, its App Router directory and the config's
 * `pageExtensions`, absent when it sets none.
 */
export interface Place extends AppEntries {
  readonly appDirectory: string
  readonly dir: string
  readonly pageExtensions?: readonly string[] | undefined
}

/**
 * Every entry a manifest key can stand for: each one that shares the file, for a Turbopack key
 * whose file a linked entry leads to, and otherwise the one the key names, when it names one.
 */
function entriesOf(key: string, { appDirectory, dir, shared }: Place): readonly string[] {
  const paths = key.startsWith(TURBOPACK_ROOT) ? pathsOf(key, dir) : []
  const sharing = paths.map((file) => shared.get(file)).find((entries) => entries !== undefined)
  if (sharing !== undefined) return sharing
  const entry = entryOf(key, dir, appDirectory)
  return entry === undefined ? [] : [entry]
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
 * @param place Where the project and its App Router directory are, its page extensions and its
 * entries.
 * @param pageDirectory The directory of the page the manifest is of, project-relative.
 */
export function listedIn(
  manifest: unknown,
  place: Place,
  pageDirectory: string,
): Map<string, string[]> | undefined {
  const byKey = (manifest as { entryCSSFiles?: unknown } | null)?.entryCSSFiles
  if (!isListed(byKey)) return undefined
  const listed = new Map<string, string[]>()
  for (const [key, list] of Object.entries(byKey)) {
    const entries = entriesOf(key, place).map((entry) =>
      withoutExtension(entry, place.pageExtensions ?? []),
    )
    const shown = shownWith(entries, `${pageDirectory}/page`, place.entries)
    for (const entry of shown) listed.set(entry, filesOf(list))
  }
  const isListing = Object.values(byKey).some((list) => list.length > 0)
  return isListing && listed.size === 0 ? undefined : listed
}
