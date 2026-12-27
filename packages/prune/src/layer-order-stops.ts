/**
 * What the layer order check `next build` runs prints under `uncheckedLayerOrder: 'error'`: each
 * warning of the check as a reason the build stops, with the warning's fix, and the stops of the
 * paths on which the check reads nothing. Every warning the check prints goes through `asStops`,
 * so a reason added later stops the build too.
 */
import type { LayerOrderCheck } from './layer-order.ts'

import {
  NEXT_RECIPE,
  nextExternalImport,
  nextMissingFile,
  nextOtherEntry,
  nextSomeLayers,
  nextUnreadableManifest,
  nextUnreadableVersion,
  PRUNE_LAYER_ORDER,
  routesOf,
} from './layer-order-texts.ts'

/**
 * What a stop under `uncheckedLayerOrder: 'error'` says in place of the warning's own sentence that
 * the build stops only on a list it read whole, which that option makes false.
 */
const CHECKS_WHOLE =
  "Next.js does not document the files that list an App Router route's stylesheets, so the build checks the order only on a list it read whole."

/**
 * The clause a stop under `uncheckedLayerOrder: 'error'` opens with, after `withNave(): `.
 */
const STOPS = "with uncheckedLayerOrder: 'error', the build stops because"

/**
 * Next, under `uncheckedLayerOrder: 'error'`: `nextSomeLayers` as a reason the build stops.
 */
export function nextSomeLayersStop(routes: readonly string[]): string {
  return `withNave(): ${STOPS} the layer order was not checked on ${routesOf(routes)}. Their stylesheets, as Next.js lists them, register some of Nave's seven layers and not all, and a list like that may not be whole. ${CHECKS_WHOLE} Make @navecss/core/layers the first import of each one's root layout: the order then holds, and the build checks it. See "Layer order" in the @navecss/prune README: ${PRUNE_LAYER_ORDER}`
}

/**
 * Next, under `uncheckedLayerOrder: 'error'`: `nextOtherEntry` as a reason the build stops.
 */
export function nextOtherEntryStop(routes: readonly string[]): string {
  return `withNave(): ${STOPS} the layer order was not checked on ${routesOf(routes)}. Each entry beside a route is neither a layout nor the page, and has a stylesheet that registers one of Nave's layers (a bare @layer tokens or @layer components counts). The layouts above that entry, if any, do not register all seven first, outside any condition, so the order can depend on where Next.js links that stylesheet, which the build cannot read. Make @navecss/core/layers the first import of each route's root layout. If the entry is above the root layout, as app/template is above app/(shop)/layout, open that stylesheet with @import url('@navecss/core/layers'); too. The stylesheet then cannot change the order, and the build checks the route. See "Layer order" in the @navecss/prune README: ${PRUNE_LAYER_ORDER}`
}

/**
 * Next, under `uncheckedLayerOrder: 'error'`: `nextExternalImport` as a reason the build stops.
 */
export function nextExternalImportStop(routes: readonly string[]): string {
  return `withNave(): ${STOPS} the layer order was not checked on ${routesOf(routes)}. Each imports a stylesheet from another site with an @import ahead of Nave's layers, if the route uses them at all, and the build cannot read which layers that stylesheet declares. Next.js can move such an @import above @navecss/core/layers and the order statement, whatever order your CSS writes them in. Load that stylesheet with <link rel="stylesheet" href="..."> in the root layout's <head> instead of the @import: Next.js renders it after its own stylesheets, and the build then checks the route. See "Layer order on Next.js" in the @navecss/core README: ${NEXT_RECIPE}`
}

/**
 * Next, under `uncheckedLayerOrder: 'error'`: `nextMissingFile` as a reason the build stops. No
 * edit to the app is known to clear it, so it names the default as the way to build meanwhile.
 */
export function nextMissingFileStop(routes: readonly string[], dist: string): string {
  return `withNave(): ${STOPS} the layer order was not checked on ${routesOf(routes)}. Next.js lists a stylesheet for each that is not in ${dist}, ahead of Nave's layers if the route uses them at all, so the build cannot read the order past it. ${CHECKS_WHOLE} Run next build again, and if this repeats, report it to @navecss/prune with this output and your Next.js version. Meanwhile, uncheckedLayerOrder: 'warn' lets the build pass with this as a warning. See "Layer order" in the @navecss/prune README: ${PRUNE_LAYER_ORDER}`
}

/**
 * Next, under `uncheckedLayerOrder: 'error'`: `nextUnreadableManifest` as a reason the build stops,
 * listing the same files. An edit to the app rarely clears it, so it names the default as the way to
 * build until a release reads such files.
 */
export function nextUnreadableManifestStop(
  files: readonly string[],
  dist: string,
  version: string,
): string {
  const count = `${files.length} ${files.length === 1 ? 'file' : 'files'}`
  return `withNave(): ${STOPS} the layer order was not checked on the App Router routes in ${count} under ${dist} from which the build could read no route: ${files.join(', ')}. ${CHECKS_WHOLE} Report it to @navecss/prune with this output: this build ran Next.js ${version}. Until a release of @navecss/prune reads files like these, builds on Next.js ${version} stop here; uncheckedLayerOrder: 'warn' lets them pass with this as a warning, and nothing then checks the order on those routes: keep @navecss/core/layers the first import of each App Router root layout. See "Layer order" in the @navecss/prune README: ${PRUNE_LAYER_ORDER}`
}

/**
 * Next, under `uncheckedLayerOrder: 'error'`: `nextUnreadableVersion` as a reason the build stops.
 * When only the Pages Router loads Nave's CSS, importing Nave's order statement in each App Router
 * root layout clears it; otherwise it names the default as the way to build until a release reads
 * that version.
 */
export function nextUnreadableVersionStop(version: string): string {
  return `withNave(): ${STOPS} the order was checked on no App Router route: this build's CSS holds Nave's atoms, and no App Router route's stylesheets, as the App Router lists them, register all seven of Nave's layers. If the build also stopped on App Router files it could not read, start there: the routes in them were not read at all. If only your Pages Router loads Nave's CSS, and no App Router route does, import @navecss/core/layers first in each App Router root layout: every App Router page then registers all seven, and this stop no longer applies. Otherwise, the layer order could not be read for Next.js ${version}: the lists of each App Router route's stylesheets are not documented, and a Next.js release can change them. Report it to @navecss/prune with this output. Until a release of @navecss/prune reads this version, builds on it stop here; uncheckedLayerOrder: 'warn' lets them pass with this as a warning, and nothing then checks the order: keep @navecss/core/layers the first import of each App Router root layout. See "Layer order" in the @navecss/prune README: ${PRUNE_LAYER_ORDER}`
}

/**
 * Next, under `uncheckedLayerOrder: 'error'`, once per build: the config sets
 * `experimental.inlineCss`, under which the check does not run.
 */
export const NEXT_INLINE_CSS_STOP = `withNave(): ${STOPS} the layer order was not checked on any App Router route: this config sets experimental.inlineCss, and with it the check does not run. The check is built for the stylesheets the App Router links, and with this option, which Next.js marks experimental, Next.js writes their CSS into the page inside <style> instead of linking them. Remove experimental.inlineCss, or set uncheckedLayerOrder: 'warn', under which the check does not run and prints nothing. See "Layer order" in the @navecss/prune README: ${PRUNE_LAYER_ORDER}`

/**
 * Next, under `uncheckedLayerOrder: 'error'`: `nextNoManifest` as a reason the build stops. It is
 * printed under `experimental.inlineCss` too, where the default prints nothing, so it says that
 * `'warn'` lets the build pass and never that it warns.
 */
export function nextNoManifestStop(version: string): string {
  return `withNave(): ${STOPS} the layer order was not checked on any App Router route: your App Router has pages, and the build wrote none of the files in which Next.js lists their stylesheets where this package looks for them. ${CHECKS_WHOLE} If --debug-build-paths limited this build to paths with no App Router page, that is why, and there is nothing to report: build without it to check them, or with uncheckedLayerOrder: 'warn'. Otherwise, report it to @navecss/prune with this output: this build ran Next.js ${version}. Until a release of @navecss/prune finds those files, builds on Next.js ${version} stop here; uncheckedLayerOrder: 'warn' lets them pass, and nothing then checks the order: keep @navecss/core/layers the first import of each App Router root layout. See "Layer order" in the @navecss/prune README: ${PRUNE_LAYER_ORDER}`
}

/**
 * The routes of each reason the check lists, as its warning and its stop list them.
 */
export interface ListedRoutes {
  readonly external: readonly string[]
  readonly missing: readonly string[]
  readonly other: readonly string[]
  readonly some: readonly string[]
}

/**
 * Each warning the check can print for this build, mapped to its stop: the same reason with the
 * same slots.
 */
export function stopTwinsOf(input: {
  readonly distDir: string
  readonly listed: ListedRoutes
  readonly unread: readonly string[]
  readonly version: string
}): ReadonlyMap<string, string> {
  const { distDir, listed, unread, version } = input
  return new Map([
    [nextExternalImport(listed.external), nextExternalImportStop(listed.external)],
    [nextMissingFile(listed.missing, distDir), nextMissingFileStop(listed.missing, distDir)],
    [nextOtherEntry(listed.other), nextOtherEntryStop(listed.other)],
    [nextSomeLayers(listed.some), nextSomeLayersStop(listed.some)],
    [
      nextUnreadableManifest(unread, distDir, version),
      nextUnreadableManifestStop(unread, distDir, version),
    ],
    [nextUnreadableVersion(version), nextUnreadableVersionStop(version)],
  ])
}

/**
 * The check as `uncheckedLayerOrder: 'error'` prints it: every warning stops the build instead,
 * after the inversions, each once. A warning with no stop of its own is printed with the clause
 * naming the option put right after `withNave(): `.
 */
export function asStops(
  check: LayerOrderCheck,
  twins: ReadonlyMap<string, string>,
): LayerOrderCheck {
  const stopOf = (warning: string): string =>
    twins.get(warning) ?? warning.replace(/^withNave\(\): /u, () => `withNave(): ${STOPS} `)
  return {
    stops: [...check.stops, ...check.warnings.map((warning) => stopOf(warning))],
    warnings: [],
  }
}
