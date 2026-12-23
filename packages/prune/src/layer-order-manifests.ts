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
   * The route's other entries that list a file, each with every file it lists, those the chain
   * lists too included: a template, a loading, error or not-found boundary, a parallel-route slot.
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
 * The manifests a file sets, keyed by the page's path such as `/shop/page`. The file is read as
 * data and never run. A file that cannot be read, because it cannot be opened or because its shape
 * is not one the reader takes, gives `undefined`, so the caller can report it by name instead of
 * dropping its routes without a word.
 */
function manifestsIn(file: string): Record<string, unknown> | undefined {
  try {
    return readManifests(readFileSync(file, 'utf8'))
  } catch {
    return undefined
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
  const others = [...listed]
    .filter(([entry]) => !chainNames.includes(entry) && isOwnOther(entry, pageDirectory))
    .map(([entry, files]) => ({ entry, files }))
    .filter((entry) => entry.files.length > 0)
  const route = routeOf(pageSegments)
  return { route, isBuiltIn: pageSegments[0]?.startsWith('_') === true, chain, others }
}

/**
 * Whether a manifest file is one of the project's own routes, not one Next.js made itself: its
 * path below `server/app` does not start with `_`.
 */
function isOwnFile(app: string, file: string): boolean {
  return !path.relative(app, file).startsWith('_')
}

/**
 * Whether a manifest file is a page's, by its name. Next.js also writes one for a route handler,
 * `route_client-reference-manifest.js`, which lists no page's stylesheets.
 * @param file The file's path, or its name.
 */
export function isPageFile(file: string): boolean {
  return path.basename(file) === `page${MANIFEST_SUFFIX}`
}

/**
 * Whether the build wrote a page's manifest for a route of the project's own, whether or not it
 * could be read.
 * @param dir The project directory.
 * @param distDir The build directory, relative to the project.
 */
export function hasPageManifest(dir: string, distDir: string): boolean {
  const app = path.join(dir, distDir, 'server/app')
  return manifestFiles(app).some((file) => isOwnFile(app, file) && isPageFile(file))
}

/**
 * Whether the build wrote a manifest for a route of the project's own, one Next.js did not make
 * itself, whether or not the manifest could be read.
 * @param dir The project directory.
 * @param distDir The build directory, relative to the project.
 */
export function hasOwnManifest(dir: string, distDir: string): boolean {
  const app = path.join(dir, distDir, 'server/app')
  return manifestFiles(app).some((file) => isOwnFile(app, file))
}

/**
 * What the build's manifest files gave: every route they describe, and the manifest files of the
 * project's own that could not be read as data, for any reason, by their path below the build
 * directory. `routeless` names, the same way, each page's manifest file of the project's own that
 * was read as data and from which no route was taken.
 */
export interface ManifestReading {
  readonly routes: RouteManifest[]
  readonly unread: string[]
  readonly routeless: string[]
}

/**
 * Reads every manifest file the build wrote, each once.
 * @param dir The project directory.
 * @param distDir The build directory, relative to the project.
 */
export function readManifestFiles(dir: string, distDir: string): ManifestReading {
  const appDirectory = appDirectoryOf(dir)
  const app = path.join(dir, distDir, 'server/app')
  const reading: ManifestReading = { routes: [], unread: [], routeless: [] }
  const named = (file: string): string =>
    path.relative(path.join(dir, distDir), file).split(path.sep).join('/')
  for (const file of manifestFiles(app)) {
    const manifests = manifestsIn(file)
    if (manifests === undefined) {
      if (isOwnFile(app, file)) {
        reading.unread.push(named(file))
      }
      continue
    }
    const taken = reading.routes.length
    for (const [key, manifest] of Object.entries(manifests)) {
      const route = routeFrom(key, manifest, { dir, appDirectory })
      if (route !== undefined) reading.routes.push(route)
    }
    if (reading.routes.length === taken && isOwnFile(app, file) && isPageFile(file)) {
      reading.routeless.push(named(file))
    }
  }
  return reading
}

/**
 * The page's entry of a route, and whether it is a slot's page.
 */
const pageOf = ({ chain }: RouteManifest): string => chain.at(-1)!.entry
const isSlotPage = (route: RouteManifest): boolean => pageOf(route).includes('/@')

/**
 * The routes to judge. Next.js writes a slot's page a manifest of its own, which does not list the
 * page it is shown beside. It is set aside when a manifest was read for a page outside any slot
 * with the same URL, at or below the folder that holds the slot: that manifest lists the slot too.
 */
export function judgedRoutes(routes: readonly RouteManifest[]): RouteManifest[] {
  const pages = routes.filter((route) => !isSlotPage(route))
  const isShownBeside = (slot: RouteManifest): boolean =>
    pages.some(
      (page) =>
        page.route === slot.route &&
        isOwnOther(pageOf(slot), pageOf(page).slice(0, -'/page'.length)),
    )
  return routes.filter((route) => !isSlotPage(route) || !isShownBeside(route))
}

/**
 * Every App Router route the build wrote a manifest for, in path order of the manifests.
 * @param dir The project directory.
 * @param distDir The build directory, relative to the project.
 */
export function routeManifests(dir: string, distDir: string): RouteManifest[] {
  return readManifestFiles(dir, distDir).routes
}
