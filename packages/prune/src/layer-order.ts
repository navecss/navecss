/**
 * The layer order check `next build` runs: for each App Router route, the stylesheets Next.js
 * lists for its root layout, its nested layouts and its page, in that order, are replayed by
 * core's layer order reader. A route whose layers are out of Nave's order stops the build, but
 * only when the list was read whole; a route the check cannot vouch for is named in a warning, one
 * warning per reason listing the routes. A build whose CSS holds Nave's atoms and where no route
 * registers all seven of Nave's layers gets one warning that the lists could not be read.
 */
import type { LayerOrder, LayerOrderEntry } from '@navecss/core/collect'

import { replayLayerOrder } from '@navecss/core/collect'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

import type { ManifestEntry, RouteManifest } from './layer-order-manifests.ts'

import { hasOwnManifest, routeManifests } from './layer-order-manifests.ts'
import {
  nextExternalImport,
  nextInversion,
  nextMissingFile,
  nextOtherEntry,
  nextSomeLayers,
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
 * The stylesheets of the route's chain, in order, each once, as the reader's entries: a file the
 * build directory does not hold is an unreadable stylesheet.
 */
function entriesOf(route: RouteManifest, built: string): LayerOrderEntry[] {
  const files = [...new Set(route.chain.flatMap((entry) => entry.files))]
  return files.map((file) => {
    const absolute = path.join(built, file)
    return existsSync(absolute)
      ? { stylesheet: file, css: readFileSync(absolute, 'utf8') }
      : { stylesheet: file, unreadable: true, mark: MISSING }
  })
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
function verdictOf(route: RouteManifest, dir: string, built: string): Verdict {
  if (route.others.length > 0) {
    const entries = route.others.map((entry: ManifestEntry) => entry.entry)
    return { kind: 'listed', reason: 'other', label: entries.join(', ') }
  }
  const result = replayLayerOrder(entriesOf(route, built), {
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
function isRegisteringAll(route: RouteManifest, built: string): boolean {
  return replayLayerOrder(entriesOf(route, built)).count === 'all'
}

/**
 * The version of the `next` the project resolves, or `unknown`.
 */
function nextVersion(dir: string): string {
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
 * The warning of each reason that lists a route, in a fixed order.
 */
function warningsOf(
  listed: readonly { readonly label: string; readonly reason: Reason; readonly route: string }[],
  distDir: string,
): string[] {
  const routesOf = (reason: Reason, isLabelled: boolean): string[] =>
    listed
      .filter((item) => item.reason === reason)
      .map((item) => (isLabelled ? `${item.route} (${item.label})` : item.route))
  const warnings: string[] = []
  const some = routesOf('some', false)
  if (some.length > 0) warnings.push(nextSomeLayers(some))
  const other = routesOf('other', true)
  if (other.length > 0) warnings.push(nextOtherEntry(other))
  const external = routesOf('external', true)
  if (external.length > 0) warnings.push(nextExternalImport(external))
  const missing = routesOf('missing', true)
  if (missing.length > 0) warnings.push(nextMissingFile(missing, distDir))
  return warnings
}

/**
 * Checks the layer order of every App Router route the build wrote.
 * @param dir The project directory.
 * @param distDir The build directory, relative to the project.
 */
export function checkLayerOrder(dir: string, distDir: string): LayerOrderCheck {
  const built = path.join(dir, distDir)
  const routes = routeManifests(dir, distDir)
  const verdicts = routes.map((route) => ({ route, verdict: verdictOf(route, dir, built) }))
  const stops = named(
    verdicts.flatMap(({ route, verdict }) =>
      verdict.kind === 'stop' ? [{ isBuiltIn: route.isBuiltIn, message: verdict.message }] : [],
    ),
  ).map((item) => item.message)
  const listed = verdicts.flatMap(({ route, verdict }) =>
    verdict.kind === 'listed' && !route.isBuiltIn ? [{ route: route.route, ...verdict }] : [],
  )
  const warnings = warningsOf(listed, distDir)
  // A build with no App Router route of the project's, a Pages Router app included, has no list
  // to read, so it gives no sign that the lists changed. A manifest that could not be run still
  // counts as one, since that is a sign they changed.
  const isUnread =
    hasOwnManifest(dir, distDir) &&
    routes.every((route) => !isRegisteringAll(route, built)) &&
    hasAtomRules(builtStylesheets(dir, distDir))
  if (isUnread) warnings.push(nextUnreadableVersion(nextVersion(dir)))
  return { stops, warnings }
}
