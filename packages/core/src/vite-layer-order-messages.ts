/**
 * The printed remedies and warnings of the Vite plugin's layer order check. The parameters are the
 * slots.
 */

export const CORE_LAYER_ORDER =
  'https://github.com/navecss/navecss/tree/main/packages/core#layer-order'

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
 * Vite: a page registers one of Nave's layers out of order. `entry` is the entry module the page
 * loads, as a project-relative path, or `undefined` when the feeder cannot name it.
 */
export function viteInversion(input: {
  readonly conditions: readonly string[]
  readonly entry: string | undefined
  readonly layer: string
  readonly page: string
  readonly stylesheet: string
}): string {
  const { page, stylesheet, layer, entry, conditions } = input
  const where = entry ?? `the entry ${page} loads`
  return `nave: the layers on ${page} are out of Nave's order: @layer ${layer} is registered in ${stylesheet} before Nave's layers are.${conditionClause(conditions)} Import @navecss/core/layers first in ${where}, before anything that brings a stylesheet. If ${page} links a stylesheet in its own HTML ahead of that entry, put Nave's order statement in a <style> first in its <head> instead. See "Layer order" in the @navecss/core README: ${CORE_LAYER_ORDER}`
}

/**
 * A URL with a scheme, or one that starts with `//`.
 */
export const SCHEME = /^(?:[a-z][\d+.a-z-]*:|\/\/)/i

/**
 * Vite: a page loads a stylesheet the build does not read, by a link or an `@import`, before Nave's
 * layers are registered. The build reads the bundle's CSS assets and the files of the public
 * directory, so this is another site's URL or a `data:` URL, a path that reaches neither, or an
 * `@import` of a stylesheet already being read. A `url` with no scheme and no `//` adds the
 * sentence that asks the reader to check how it is written.
 */
export function viteUnreadable(input: { readonly page: string; readonly url: string }): string {
  const { page, url } = input
  const checkPath = SCHEME.test(url)
    ? ''
    : ` If ${url} is meant to be one of those files, check how it is written.`
  return `nave: the layer order on ${page} was not checked: the page loads ${url} before Nave's layers are registered, and the build cannot tell which layers that stylesheet declares. The build reads only the CSS files it writes and the files in public/.${checkPath} Put Nave's order statement in a <style> as the first element of the page's <head>: the order then holds whatever ${url} declares, and the build checks the page. If ${url} comes from an @import in a stylesheet Vite bundles, writing @navecss/core/layers or the order statement above that @import does not help: Vite moves the @import above both. See "Layer order" in the @navecss/core README: ${CORE_LAYER_ORDER}`
}

/**
 * Vite: a page holds a stylesheet ahead of Nave's layers whose HTML the build cannot read as the
 * browser does: a `<style>` whose `type`, or a `<link>` whose `rel`, `as`, `href`, `type` or
 * `media`, holds a character reference the reader does not decode; a `<link>` inside `<svg>` or
 * `<math>` it cannot tell is HTML; or a relative URL of a `<link>`, or of an `@import` in an inline
 * style, on a page whose `<base href>` it cannot read for either reason. `stylesheet` names it as
 * the check does: `<style> on line N of <page>`, or the URL as written.
 */
export function viteUnreadableMarkup(input: {
  readonly page: string
  readonly stylesheet: string
}): string {
  const { page, stylesheet } = input
  return `nave: the layer order on ${page} was not checked: ${stylesheet} comes before Nave's layers are registered, and the build cannot read the page's HTML well enough to tell which layers it declares. It cannot read a <link>'s rel, as, href, type or media, a <style>'s type or the page's <base href> that holds a character reference it does not decode, such as &sol; or &period;. Inside <svg> or <math>, it cannot tell whether a <link> or <base> is HTML once an end tag closes none of the elements open there, or once an <annotation-xml> whose encoding holds such a reference opens. Put Nave's order statement in a <style> as the first element of the page's <head>: the order then holds whatever ${stylesheet} declares, and the build checks the page. Where a character reference is the cause, writing the character itself in its place also lets the build read that HTML. See "Layer order" in the @navecss/core README: ${CORE_LAYER_ORDER}`
}

/**
 * Vite: a page registers some of Nave's seven layers and not all. `entry` is as in `viteInversion`.
 * A page that registers none of them, or only the two token layers, passes and prints nothing.
 */
export function viteSomeLayers(input: {
  readonly entry: string | undefined
  readonly page: string
}): string {
  const { page, entry } = input
  const where = entry ?? `the entry ${page} loads`
  return `nave: the layer order on ${page} was not checked: the page registers some of Nave's seven layers and not all. If Nave's CSS reaches the page later, from a script, the layers already registered stay below the ones it adds, and the order inverts. Import @navecss/core/layers first in ${where}, or put Nave's order statement in a <style> first in the page's <head>: the order then holds, and the build checks the page. See "Layer order" in the @navecss/core README: ${CORE_LAYER_ORDER}`
}

/**
 * The clause a failure under `uncheckedLayerOrder: 'error'` opens with, after `nave: `.
 */
const FAILS = "with uncheckedLayerOrder: 'error', the build fails because"

/**
 * Vite, under `uncheckedLayerOrder: 'error'`: a warning of the check as a reason the build fails.
 * It is the warning with the clause naming the option and its value put right after `nave: `, so
 * every warning the check prints, one added later included, fails the build with its own fix.
 */
export function failureOf(warning: string): string {
  return warning.replace(/^nave: /, () => `nave: ${FAILS} `)
}

/**
 * Vite, under `uncheckedLayerOrder: 'error'`: `viteUnreadable` as a reason the build fails.
 */
export function viteUnreadableError(input: {
  readonly page: string
  readonly url: string
}): string {
  return failureOf(viteUnreadable(input))
}

/**
 * Vite, under `uncheckedLayerOrder: 'error'`: `viteUnreadableMarkup` as a reason the build fails.
 */
export function viteUnreadableMarkupError(input: {
  readonly page: string
  readonly stylesheet: string
}): string {
  return failureOf(viteUnreadableMarkup(input))
}

/**
 * Vite, under `uncheckedLayerOrder: 'error'`: `viteSomeLayers` as a reason the build fails.
 */
export function viteSomeLayersError(input: {
  readonly entry: string | undefined
  readonly page: string
}): string {
  return failureOf(viteSomeLayers(input))
}

/**
 * Vite, under `uncheckedLayerOrder: 'error'`, once per client environment: it wrote no HTML page in
 * any of its outputs, so the check read nothing. `environment` is the environment's name, such as
 * `client`.
 */
export function viteNoPagesError(environment: string): string {
  return `nave: ${FAILS} the layer order was not checked on any page: this build's ${environment} environment wrote no HTML page, and the check reads only the HTML pages Vite writes. A framework that writes its own HTML, such as Astro, SvelteKit or Nuxt, and a library build write none, so nothing checks their order. Set uncheckedLayerOrder: 'warn', under which such a build is not checked and prints nothing about it, and keep Nave's order statement the first @layer declaration each page sees: nothing checks that for you. See "Layer order" in the @navecss/core README: ${CORE_LAYER_ORDER}`
}
