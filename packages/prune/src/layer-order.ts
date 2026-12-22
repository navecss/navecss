/**
 * The layer order check `next build` runs: for each App Router route, the stylesheets Next.js
 * lists for its root layout, its nested layouts and its page, in that order, are replayed by
 * core's layer order reader. A route whose layers are out of Nave's order stops the build, but
 * only when the list was read whole; a route the check cannot vouch for is named in a warning, one
 * warning per reason listing the routes. A build whose CSS holds Nave's atoms and where no App
 * Router route registers all seven of Nave's layers gets one warning, which says this is expected
 * when only the Pages Router loads Nave's CSS, and otherwise that the lists could not be read.
 * Under `uncheckedLayerOrder: 'error'`, every warning stops the build instead.
 */
import type { LayerOrder, LayerOrderEntry } from '@navecss/core/collect'

import { replayLayerOrder } from '@navecss/core/collect'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import type { ManifestEntry, RouteManifest } from './layer-order-manifests.ts'
import type { ListedRoutes } from './layer-order-stops.ts'

import {
  hasOwnManifest,
  hasPageManifest,
  isPageFile,
  readManifestFiles,
} from './layer-order-manifests.ts'
import { asStops, stopTwinsOf } from './layer-order-stops.ts'
import {
  nextExternalImport,
  nextInversion,
  nextMissingFile,
  nextOtherEntry,
  nextSomeLayers,
  nextUnreadableManifest,
  nextUnreadableVersion,
} from './layer-order-texts.ts'
import { builtStylesheets, hasAtomRules } from './output-check.ts'

/**
 * The mark an `@import` of another site's URL carries, and the one a file the build cannot find.
 */
const EXTERNAL = 'external'
const MISSING = 'missing'

const SCHEME = /^(?:[a-z][\d+.a-z-]*:|\/\/)/iu

/**
 * What the check prints: the messages that stop the build, and the warnings.
 */
export interface LayerOrderCheck {
  readonly stops: readonly string[]
  readonly warnings: readonly string[]
}

/**
 * What the build does with a route or file the check could not check: warn and go on, or stop.
 */
export type UncheckedLayerOrder = 'error' | 'warn'

type Reason = 'external' | 'missing' | 'other' | 'some'

/**
 * What the check says of one route: it stops the build with a message, it is listed under a
 * reason with what the listing shows beside it, or nothing.
 */
type Verdict =
  | { readonly kind: 'listed'; readonly label: string; readonly reason: Reason }
  | { readonly kind: 'pass' }
  | { readonly kind: 'stop'; readonly message: string }

/**
 * The reader's entries by file, so a stylesheet that many routes list is read once per check.
 */
type Reads = Map<string, LayerOrderEntry>

/**
 * The text of the file at `absolute`, or `undefined` when it is not a file the process can read: a
 * path that is absent, a directory, a name the system refuses (a NUL byte, one too long) or a
 * file it may not open.
 */
function textOf(absolute: string): string | undefined {
  try {
    return statSync(absolute, { throwIfNoEntry: false })?.isFile() === true
      ? readFileSync(absolute, 'utf8')
      : undefined
  } catch {
    return undefined
  }
}

/**
 * The reader's entry for one listed file: a path that is not a readable file in the build
 * directory is an unreadable stylesheet.
 */
function entryOfFile(file: string, built: string, reads: Reads): LayerOrderEntry {
  const known = reads.get(file)
  if (known !== undefined) return known
  const css = textOf(path.join(built, file))
  const entry: LayerOrderEntry =
    css === undefined
      ? { stylesheet: file, unreadable: true, mark: MISSING }
      : { stylesheet: file, css }
  reads.set(file, entry)
  return entry
}

/**
 * The stylesheets of the route's chain, in order, each once, as the reader's entries.
 */
function entriesOf(route: RouteManifest, built: string, reads: Reads): LayerOrderEntry[] {
  const files = [...new Set(route.chain.flatMap((entry) => entry.files))]
  return files.map((file) => entryOfFile(file, built, reads))
}

/**
 * The route's root layout: the first layout of its chain that lists a file, else the first that
 * exists on disk, else the App Router directory's own.
 */
function rootLayoutOf(route: RouteManifest, dir: string): string {
  const layouts = route.chain.filter((entry) => entry.entry.endsWith('/layout'))
  const listed = layouts.find((entry) => entry.files.length > 0)
  if (listed !== undefined) return listed.entry
  const extensions = ['.tsx', '.ts', '.jsx', '.js', '.mdx']
  const onDisk = layouts.find((entry) =>
    extensions.some((extension) => existsSync(path.join(dir, `${entry.entry}${extension}`))),
  )
  return (onDisk ?? layouts[0])?.entry ?? 'app/layout'
}

/**
 * The listing of a route under the reason the reader could not tell: another site's URL, or a
 * file the build does not hold.
 */
function cannotTell(result: Extract<LayerOrder, { outcome: 'cannot-tell' }>): Verdict {
  const reason = result.mark === EXTERNAL ? 'external' : 'missing'
  return { kind: 'listed', reason, label: result.stylesheet }
}

/**
 * What the check says of one route.
 */
function verdictOf(route: RouteManifest, dir: string, built: string, reads: Reads): Verdict {
  if (route.others.length > 0) {
    const entries = route.others.map((entry: ManifestEntry) => entry.entry)
    return { kind: 'listed', reason: 'other', label: entries.join(', ') }
  }
  const result = replayLayerOrder(entriesOf(route, built, reads), {
    readImport: (url) => ({ mark: SCHEME.test(url) ? EXTERNAL : MISSING }),
  })
  if (result.outcome === 'cannot-tell') return cannotTell(result)
  if (result.outcome === 'inverted' && result.count === 'all') {
    const { stylesheet, layer } = result
    const layout = rootLayoutOf(route, dir)
    const conditions = result.conditions ?? []
    return {
      kind: 'stop',
      message: nextInversion({ route: route.route, stylesheet, layer, layout, conditions }),
    }
  }
  if (result.outcome === 'inverted' || result.partial === true) {
    return { kind: 'listed', reason: 'some', label: '' }
  }
  return { kind: 'pass' }
}

/**
 * Whether a route registers all seven of Nave's layers where every condition holds.
 */
function isRegisteringAll(route: RouteManifest, built: string, reads: Reads): boolean {
  return replayLayerOrder(entriesOf(route, built, reads)).count === 'all'
}

/**
 * The version of the `next` the project resolves, or `unknown`.
 */
export function nextVersion(dir: string): string {
  try {
    const require = createRequire(path.join(dir, 'package.json'))
    const manifest = JSON.parse(readFileSync(require.resolve('next/package.json'), 'utf8')) as {
      version?: unknown
    }
    return typeof manifest.version === 'string' ? manifest.version : 'unknown'
  } catch {
    return 'unknown'
  }
}

/**
 * The routes to name: Next.js's own routes only when no route of the project's is there, so a
 * message about the project's root layout never also names `/_not-found`.
 */
function named<Item extends { readonly isBuiltIn: boolean }>(items: readonly Item[]): Item[] {
  const own = items.filter((item) => !item.isBuiltIn)
  return own.length > 0 ? own : [...items]
}

/**
 * A route the check lists under a reason, with what the listing shows beside it.
 */
type Listed = readonly { readonly label: string; readonly reason: Reason; readonly route: string }[]

/**
 * The routes each reason lists, as its text lists them, each once.
 */
function listedRoutesOf(listed: Listed): ListedRoutes {
  const routesOf = (reason: Reason, isLabelled: boolean): string[] =>
    listed
      .filter((item) => item.reason === reason)
      .map((item) => (isLabelled ? `${item.route} (${item.label})` : item.route))
      .filter((route, index, all) => all.indexOf(route) === index)
  return {
    some: routesOf('some', false),
    other: routesOf('other', true),
    external: routesOf('external', true),
    missing: routesOf('missing', true),
  }
}

/**
 * The warning of each reason that lists a route, in a fixed order.
 */
function warningsOf(listed: Listed, distDir: string): string[] {
  const { some, other, external, missing } = listedRoutesOf(listed)
  const warnings: string[] = []
  if (some.length > 0) warnings.push(nextSomeLayers(some))
  if (other.length > 0) warnings.push(nextOtherEntry(other))
  if (external.length > 0) warnings.push(nextExternalImport(external))
  if (missing.length > 0) warnings.push(nextMissingFile(missing, distDir))
  return warnings
}

/**
 * The files to name as unread. Under `uncheckedLayerOrder: 'error'` they are pages' files only:
 * those of the project's own that could not be read, and those from which no route was taken, in
 * path order. A route handler's file lists no page's stylesheets, so it stops nothing.
 */
function unreadOf(
  reading: { readonly routeless: readonly string[]; readonly unread: readonly string[] },
  uncheckedLayerOrder: UncheckedLayerOrder,
): string[] {
  if (uncheckedLayerOrder === 'warn') return [...reading.unread]
  return [...reading.unread.filter((file) => isPageFile(file)), ...reading.routeless].toSorted(
    (a, b) => a.localeCompare(b),
  )
}

/**
 * Checks the layer order of every App Router route the build wrote.
 * @param dir The project directory.
 * @param distDir The build directory, relative to the project.
 * @param uncheckedLayerOrder `'error'` stops the build on every route or file the check prints a
 * warning for, instead of warning, save that a manifest file that is not a page's is not named and
 * the build-level case applies only to a build that wrote a page's manifest.
 */
export function checkLayerOrder(
  dir: string,
  distDir: string,
  uncheckedLayerOrder: UncheckedLayerOrder = 'warn',
): LayerOrderCheck {
  const built = path.join(dir, distDir)
  const reading = readManifestFiles(dir, distDir)
  const { routes } = reading
  const unread = unreadOf(reading, uncheckedLayerOrder)
  const reads: Reads = new Map()
  const verdicts = routes.map((route) => ({ route, verdict: verdictOf(route, dir, built, reads) }))
  // A parallel-route slot reads as the route it is a slot of, so it can repeat that route's stop.
  const stops = [
    ...new Set(
      named(
        verdicts.flatMap(({ route, verdict }) =>
          verdict.kind === 'stop' ? [{ isBuiltIn: route.isBuiltIn, message: verdict.message }] : [],
        ),
      ).map((item) => item.message),
    ),
  ]
  const listed = verdicts.flatMap(({ route, verdict }) =>
    verdict.kind === 'listed' && !route.isBuiltIn ? [{ route: route.route, ...verdict }] : [],
  )
  const warnings = warningsOf(listed, distDir)
  const version = nextVersion(dir)
  // A manifest file of the project's own that could not be read gives no route to check, so it is
  // named whether or not another route registers all seven.
  if (unread.length > 0) warnings.push(nextUnreadableManifest(unread, distDir, version))
  // A build with no App Router route of the project's, a Pages Router app included, has no list
  // to read, so it gives no sign that the lists changed. A manifest that could not be run still
  // counts as one, since that is a sign they changed. Under `'error'` only a page's manifest does:
  // a route handler's lists no page's stylesheets.
  const hasLists = uncheckedLayerOrder === 'error' ? hasPageManifest : hasOwnManifest
  const isUnread =
    hasLists(dir, distDir) &&
    routes.every((route) => !isRegisteringAll(route, built, reads)) &&
    hasAtomRules(builtStylesheets(dir, distDir))
  if (isUnread) warnings.push(nextUnreadableVersion(version))
  if (uncheckedLayerOrder === 'warn') return { stops, warnings }
  const listedRoutes = listedRoutesOf(listed)
  return asStops(
    { stops, warnings },
    stopTwinsOf({ distDir, listed: listedRoutes, unread, version }),
  )
}
