/**
 * Reads, for each App Router route of a build, the stylesheets Next.js lists for it. Next.js
 * writes them into `server/app/<route>/page_client-reference-manifest.js`, a script that sets
 * `globalThis.__RSC_MANIFEST[<route>/page]`, whose `entryCSSFiles` maps each entry (a layout, the
 * page, a boundary) to the files it loads. Next.js does not document these files: their key shape
 * differs by bundler (webpack names an entry by its absolute path, Turbopack by its path below
 * Turbopack's root, after `[project]/`) and can change in any release, which is why the check that
 * reads them fails only on a list it read whole.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { readManifests } from './layer-order-manifest-data.ts'

const MANIFEST_SUFFIX = '_client-reference-manifest.js'

/**
 * The kinds of entry a route's chain is made of. Any other kind is a boundary, a template or a
 * slot, whose stylesheets Next.js may link elsewhere.
 */
const CHAIN_KINDS = new Set(['layout', 'page'])

/**
 * One entry of a route's manifest: the entry, project-relative and without its extension, such as
 * `app/shop/layout`, and the files it lists, relative to the build directory.
 */
export interface ManifestEntry {
  readonly entry: string
  readonly files: readonly string[]
}

/**
 * What a route's manifest lists for it.
 */
export interface RouteManifest {
  /**
   * The route as a URL path, route groups and slots left out, such as `/shop`.
   */
  readonly route: string
  /**
   * Whether Next.js made the route itself, such as `/_not-found`.
   */
  readonly isBuiltIn: boolean
  /**
   * The route's root layout, its layouts and its page, in that order, each with what it lists:
   * nothing for an entry the manifest does not name.
   */
  readonly chain: readonly ManifestEntry[]
  /**
   * The route's other entries that list a file none of the chain lists: a template, a loading,
   * error or not-found boundary, a parallel-route slot.
   */
  readonly others: readonly ManifestEntry[]
}

/**
 * Every manifest file under `directory`, in path order.
 */
function manifestFiles(directory: string): string[] {
  if (!existsSync(directory)) return []
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(MANIFEST_SUFFIX))
    .map((entry) => path.join(entry.parentPath, entry.name))
    .toSorted((a, b) => a.localeCompare(b))
}

/**
 * The manifests a file sets, keyed by the page's path such as `/shop/page`, or none when the file
 * cannot be read. The file is read as data and never run.
 */
function manifestsIn(file: string): Record<string, unknown> {
  try {
    return readManifests(readFileSync(file, 'utf8'))
  } catch {
    return {}
  }
}

/**
 * The files an entry lists, relative to the build directory. An item with no path this reads is
 * kept as a name the build directory does not hold, so the list is not read as whole.
 */
function filesOf(list: unknown): string[] {
  if (!Array.isArray(list)) return []
  return list.map((item: unknown) => {
    const file = typeof item === 'string' ? item : (item as { path?: unknown } | null)?.path
    return typeof file === 'string' ? file : `(an item with no path: ${JSON.stringify(item)})`
  })
}

/**
 * The project's App Router directory, project-relative: `app`, or `src/app` when there is no
 * `app`, as Next.js looks for them.
 */
function appDirectoryOf(dir: string): string {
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
 * The URL path of a page's directory: route groups and slots are not part of it.
 */
function routeOf(segments: readonly string[]): string {
  const kept = segments.filter((segment) => !/^\(.*\)$/u.test(segment) && !segment.startsWith('@'))
  return `/${kept.join('/')}`
}

/**
 * Whether `directory` is `parent` or inside it.
 */
function isWithin(directory: string, parent: string): boolean {
  return directory === parent || directory.startsWith(`${parent}/`)
}

/**
 * Whether the entry is one of the route's own, other than its layouts and page: a boundary or
 * template of the page's directory or one above it, or anything in a slot of one of those.
 */
function isOwnOther(entry: string, pageDirectory: string): boolean {
  const segments = entry.split('/')
  const slot = segments.findIndex((segment) => segment.startsWith('@'))
  if (slot !== -1) return isWithin(pageDirectory, segments.slice(0, slot).join('/'))
  const kind = segments.at(-1) ?? ''
  return !CHAIN_KINDS.has(kind) && isWithin(pageDirectory, segments.slice(0, -1).join('/'))
}

/**
 * The route one manifest describes, read from its key and the entries it lists.
 */
function routeFrom(
  key: string,
  manifest: unknown,
  place: { readonly appDirectory: string; readonly dir: string },
): RouteManifest | undefined {
  if (!key.endsWith('/page')) return undefined
  const pageSegments = key.slice(1, -'/page'.length).split('/').filter(Boolean)
  const pageDirectory = [place.appDirectory, ...pageSegments].join('/')
  const listed = new Map<string, string[]>()
  const byKey = (manifest as { entryCSSFiles?: unknown } | null)?.entryCSSFiles
  if (byKey !== null && typeof byKey === 'object') {
    for (const [name, list] of Object.entries(byKey)) {
      const entry = entryOf(name, place.dir, place.appDirectory)
      if (entry !== undefined) listed.set(entry, filesOf(list))
    }
  }
  const chainNames = [
    ...[[], ...pageSegments.map((_, index) => pageSegments.slice(0, index + 1))].map((segments) =>
      [place.appDirectory, ...segments, 'layout'].join('/'),
    ),
    `${pageDirectory}/page`,
  ]
  const chain = chainNames.map((entry) => ({ entry, files: listed.get(entry) ?? [] }))
  const chained = new Set(chain.flatMap((entry) => entry.files))
  const others = [...listed]
    .filter(([entry]) => !chainNames.includes(entry) && isOwnOther(entry, pageDirectory))
    .map(([entry, files]) => ({ entry, files: files.filter((file) => !chained.has(file)) }))
    .filter((entry) => entry.files.length > 0)
  const route = routeOf(pageSegments)
  return { route, isBuiltIn: pageSegments[0]?.startsWith('_') === true, chain, others }
}

/**
 * Whether the build wrote a manifest for a route of the project's own, one Next.js did not make
 * itself, whether or not the manifest could be read.
 * @param dir The project directory.
 * @param distDir The build directory, relative to the project.
 */
export function hasOwnManifest(dir: string, distDir: string): boolean {
  const app = path.join(dir, distDir, 'server/app')
  return manifestFiles(app).some((file) => !path.relative(app, file).startsWith('_'))
}

/**
 * Every App Router route the build wrote a manifest for, in path order of the manifests.
 * @param dir The project directory.
 * @param distDir The build directory, relative to the project.
 */
export function routeManifests(dir: string, distDir: string): RouteManifest[] {
  const appDirectory = appDirectoryOf(dir)
  const routes: RouteManifest[] = []
  const files = manifestFiles(path.join(dir, distDir, 'server/app'))
  for (const file of files) {
    const manifests = Object.entries(manifestsIn(file))
    for (const [key, manifest] of manifests) {
      const route = routeFrom(key, manifest, { dir, appDirectory })
      if (route !== undefined) routes.push(route)
    }
  }
  return routes
}
