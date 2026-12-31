/**
 * Reads, for each App Router route of a build, the stylesheets Next.js lists for it. Next.js
 * writes them into `server/app/<route>/page_client-reference-manifest.js`, a script that sets
 * `globalThis.__RSC_MANIFEST[<route>/page]`, whose `entryCSSFiles` maps each entry (a layout, the
 * page, a boundary) to the files it loads. Next.js does not document these files: their key shape
 * differs by bundler (webpack names an entry by its absolute path, Turbopack by the path of the file
 * it leads to below Turbopack's root, after `[project]/`) and can change in any release, which is why
 * the check that reads them fails only on a list it read whole.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import type { Place } from './layer-order-manifest-lists.ts'

import { compareText } from './compare-text.ts'
import { readManifests } from './layer-order-manifest-data.ts'
import { appDirectoryOf, listedIn, sharedEntries } from './layer-order-manifest-lists.ts'
import { urlSegments } from './layer-order-shown.ts'

const MANIFEST_SUFFIX = '_client-reference-manifest.js'

/**
 * The kinds of entry a route's chain is made of. Any other kind is a boundary, a template or a
 * slot, whose stylesheets Next.js may link elsewhere.
 */
const CHAIN_KINDS = new Set(['layout', 'page'])

/**
 * One entry of a route's manifest: the entry, project-relative and without its page extension, such
 * as `app/shop/layout`, and the files it lists, relative to the build directory.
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
    .toSorted(compareText)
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
 * The URL path of a page's directory: route groups and slots are not part of it.
 */
function routeOf(segments: readonly string[]): string {
  return `/${urlSegments(segments).join('/')}`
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
 * The route one page's manifest describes, read from its key and the entries it lists, or
 * `undefined` when its lists have a shape this does not read.
 */
function routeFrom(key: string, manifest: unknown, place: Place): RouteManifest | undefined {
  const pageSegments = key.slice(1, -'/page'.length).split('/').filter(Boolean)
  const pageDirectory = [place.appDirectory, ...pageSegments].join('/')
  const listed = listedIn(manifest, place, pageDirectory)
  if (listed === undefined) return undefined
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
function isPageFile(file: string): boolean {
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
 * What the build's manifest files gave: every route they describe, and each page's manifest file of
 * the project's own from which no route was taken, by its path below the build directory: one that
 * could not be read as data, one whose lists have a shape this does not read, or one that names no
 * page. A route handler's file, and one of a page Next.js made itself, is never among them.
 */
export interface ManifestReading {
  readonly routes: RouteManifest[]
  readonly unread: string[]
}

/**
 * The routes a manifest file describes, or none when it cannot be read as data or a page's lists in
 * it have a shape this does not read: a file is read whole or not at all.
 */
function routesIn(file: string, place: Place): RouteManifest[] {
  const pages = Object.entries(manifestsIn(file) ?? {}).filter(([key]) => key.endsWith('/page'))
  const routes = pages.map(([key, manifest]) => routeFrom(key, manifest, place))
  return routes.every((route) => route !== undefined) ? routes : []
}

/**
 * Reads every manifest file the build wrote, each once.
 * @param dir The project directory.
 * @param distDir The build directory, relative to the project.
 * @param pageExtensions The config's `pageExtensions`, absent when it sets none.
 */
export function readManifestFiles(
  dir: string,
  distDir: string,
  pageExtensions?: readonly string[],
): ManifestReading {
  const appDirectory = appDirectoryOf(dir)
  const shared = sharedEntries(dir, appDirectory, pageExtensions)
  const place = { appDirectory, dir, pageExtensions, ...shared }
  const app = path.join(dir, distDir, 'server/app')
  const reading: ManifestReading = { routes: [], unread: [] }
  for (const file of manifestFiles(app)) {
    const routes = routesIn(file, place)
    reading.routes.push(...routes)
    if (routes.length === 0 && isOwnFile(app, file) && isPageFile(file)) {
      reading.unread.push(path.relative(path.join(dir, distDir), file).split(path.sep).join('/'))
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
