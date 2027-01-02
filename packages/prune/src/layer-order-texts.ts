/**
 * The printed remedies and warnings of the layer order check `next build` runs. The parameters are
 * the slots.
 */

export const NEXT_RECIPE =
  'https://github.com/navecss/navecss/tree/main/packages/core#layer-order-on-nextjs'
export const PRUNE_LAYER_ORDER =
  'https://github.com/navecss/navecss/tree/main/packages/prune#layer-order'

/**
 * The clause an inversion message adds when the offending `@layer` sits under conditions (an
 * `@media` or `@supports` prelude, a link's `media` value, an `@import`'s media list), each quoted
 * as written, outermost first. Nothing is added when the registration is unconditional.
 */
function conditionClause(conditions: readonly string[]): string {
  if (conditions.length === 0) return ''
  const holds = conditions.length === 1 ? 'that holds' : 'those hold'
  return ` It is registered under ${conditions.join(' and ')}, and the build counts it whether or not ${holds} where the page is viewed; the same fix clears it.`
}

/**
 * Next: a route registers one of Nave's layers out of order. `layout` is the route's root layout
 * as a project-relative path without its extension, such as `app/layout` or `app/(shop)/layout`.
 */
export function nextInversion(input: {
  readonly conditions: readonly string[]
  readonly layer: string
  readonly layout: string
  readonly route: string
  readonly stylesheet: string
}): string {
  const { route, stylesheet, layer, layout, conditions } = input
  return `withNave(): the layers on route ${route} are out of Nave's order: @layer ${layer} is registered in ${stylesheet} before Nave's layers are.${conditionClause(conditions)} Make @navecss/core/layers, or a stylesheet that opens with @import url('@navecss/core/layers');, the first import of ${layout}. An inline <style> does not fix this: on the App Router, Next.js places its stylesheets ahead of it. Or open each stylesheet of yours that declares @layer ${layer} with @import url('@navecss/core/layers');. See "Layer order on Next.js" in the @navecss/core README: ${NEXT_RECIPE}`
}

/**
 * The routes of one warning, singular or plural.
 */
export function routesOf(routes: readonly string[]): string {
  return `${routes.length} App Router ${routes.length === 1 ? 'route' : 'routes'}: ${routes.join(', ')}`
}

const NOT_DOCUMENTED =
  "Next.js does not document the files that list a route's stylesheets, so the build stops only on a list it read whole."

/**
 * Next, one warning per reason, listing the routes: some of Nave's seven layers registered, not
 * all. A route that registers only the two token layers passes and is not listed.
 */
export function nextSomeLayers(routes: readonly string[]): string {
  return `withNave(): the layer order was not checked on ${routesOf(routes)}. Their stylesheets, as Next.js lists them, register some of Nave's seven layers and not all, and a list like that may not be whole. ${NOT_DOCUMENTED} Make @navecss/core/layers the first import of each one's root layout: the order then holds, and the build checks it. See "Layer order" in the @navecss/prune README: ${PRUNE_LAYER_ORDER}`
}

/**
 * Next, one warning per reason: an entry that is neither a layout nor the page has a stylesheet that
 * registers one of Nave's names or their parents, and the layouts above the entry do not register
 * all seven first, outside any condition. Each route is listed with every entry that would put it
 * here alone, such as `/shop (app/shop/loading)`, and, when none would alone, with the first entry
 * that is not dropped, in place order. An entry whose stylesheet is missing or imports
 * from another site is listed under that reason instead. An entry above the root layout needs both
 * fixes, since the first one alone does not reach it.
 */
export function nextOtherEntry(routes: readonly string[]): string {
  return `withNave(): the layer order was not checked on ${routesOf(routes)}. Each entry beside a route is neither a layout nor the page, and has a stylesheet that registers one of Nave's layers (a bare @layer tokens or @layer components counts). The layouts above that entry, if any, do not register all seven first, outside any condition, so the order can depend on where Next.js links that stylesheet, which the build cannot read. Make @navecss/core/layers the first import of each route's root layout. If the entry is above the root layout, as app/template is above app/(shop)/layout, open that stylesheet with @import url('@navecss/core/layers'); too. The stylesheet then cannot change the order, and the build checks the route. See "Layer order" in the @navecss/prune README: ${PRUNE_LAYER_ORDER}`
}

/**
 * Next, one warning per reason: a stylesheet read before all seven of Nave's layers are registered
 * holds an `@import` of another site's URL. A route that may register none of them is listed too,
 * since that is known only on a whole reading. Each route is listed with the URL, such as
 * `/shop (https://fonts.example.com/inter.css)`. The remedy is a `<link>` in the layout, never the
 * inline statement, which fails on the App Router.
 */
export function nextExternalImport(routes: readonly string[]): string {
  return `withNave(): the layer order was not checked on ${routesOf(routes)}. Each imports a stylesheet from another site with an @import ahead of Nave's layers, if the route uses them at all, and the build cannot read which layers that stylesheet declares. Next.js can move such an @import above @navecss/core/layers and the order statement, whatever order your CSS writes them in. Load that stylesheet with <link rel="stylesheet" href="..."> in the root layout's <head> instead of the @import: Next.js renders it after its own stylesheets, and the build then checks the route. See "Layer order on Next.js" in the @navecss/core README: ${NEXT_RECIPE}`
}

/**
 * Next, one warning per reason: a file the list names is missing, and it comes before all seven of
 * Nave's layers are registered. Each route is listed with the file, such as
 * `/shop (static/chunks/a1b2.css)`.
 */
export function nextMissingFile(routes: readonly string[], dist: string): string {
  return `withNave(): the layer order was not checked on ${routesOf(routes)}. Next.js lists a stylesheet for each that is not in ${dist}, ahead of Nave's layers if the route uses them at all, so the build cannot read the order past it. ${NOT_DOCUMENTED} Run next build again, and if this repeats, report it to @navecss/prune with this output and your Next.js version. See "Layer order" in the @navecss/prune README: ${PRUNE_LAYER_ORDER}`
}

/**
 * Next, once per build: pages' files that list the stylesheets of the project's own App Router
 * routes, and from which the build took no route: one it could not open or read as data, one whose
 * list has a shape the reader does not take, and one that names no page. Each is listed by its path
 * under the build directory, such as `server/app/shop/page_client-reference-manifest.js`, since the
 * routes it holds are known only by reading it. `version` is the Next.js version the build ran. The
 * text never says to run the build again, since the same Next.js writes the same shape on the next
 * build, and never offers the inline statement.
 */
export function nextUnreadableManifest(
  files: readonly string[],
  dist: string,
  version: string,
): string {
  const count = `${files.length} ${files.length === 1 ? 'file' : 'files'}`
  return `withNave(): the layer order was not checked on the App Router routes in ${count} under ${dist} from which the build could read no route: ${files.join(', ')}. ${NOT_DOCUMENTED} Report it to @navecss/prune with this output: this build ran Next.js ${version}. Nothing checks the order on those routes: keep @navecss/core/layers the first import of each root layout. See "Layer order" in the @navecss/prune README: ${PRUNE_LAYER_ORDER}`
}

/**
 * Next, once per build: the project's App Router directory holds a `page` file, and the build wrote
 * none of the project's own files that list a page's stylesheets. A route handler's file is not one
 * of them. A Next.js release that moves or renames those files does this, and so does a build that
 * `--debug-build-paths` limits to paths with no App Router page. `version` is the Next.js version
 * the build ran.
 */
export function nextNoManifest(version: string): string {
  return `withNave(): the layer order was not checked on any App Router route: your App Router has pages, and the build wrote none of the files in which Next.js lists their stylesheets where this package looks for them. ${NOT_DOCUMENTED} If --debug-build-paths limited this build to paths with no App Router page, that is why, and there is nothing to report: build without it to check them. Otherwise, report it to @navecss/prune with this output: this build ran Next.js ${version}. Until a release of @navecss/prune finds those files, nothing checks the order: keep @navecss/core/layers the first import of each App Router root layout. See "Layer order" in the @navecss/prune README: ${PRUNE_LAYER_ORDER}`
}

/**
 * Next, once per build: no App Router route registers all seven while the build's CSS holds Nave's
 * atoms, and the record does not say that the App Router loads none of Nave's CSS. It is expected
 * when only the Pages Router loads Nave's CSS and the App Router brings in CSS that was not read,
 * and otherwise can be a sign that the App Router's lists changed. `version` is the Next.js version
 * the build ran.
 */
export function nextUnreadableVersion(version: string): string {
  return `withNave(): this build's CSS holds Nave's atoms, and no App Router route's stylesheets, as the App Router lists them, register all seven of Nave's layers, so the order was checked on no App Router route. If only your Pages Router loads Nave's CSS, and no App Router route does, this is expected and there is nothing to report. Otherwise, the layer order could not be read for Next.js ${version}: the lists of each App Router route's stylesheets are not documented, and a Next.js release can change them. Report it to @navecss/prune with this output. Until a release of @navecss/prune reads this version, nothing checks the order: keep @navecss/core/layers the first import of your root layout. See "Layer order" in the @navecss/prune README: ${PRUNE_LAYER_ORDER}`
}

/**
 * Printed once, right after the layer order warnings of a build, under `uncheckedLayerOrder:
 * 'warn'`, whether or not that value is written out. Something else can stop the same build.
 */
export const LAYER_ORDER_WARNS =
  "withNave(): a layer order warning does not stop the build on its own. If you want the build to stop on one instead, set uncheckedLayerOrder: 'error' in withNave()."
