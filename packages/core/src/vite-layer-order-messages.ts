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
export function conditionClause(conditions: readonly string[]): string {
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
 * Vite: a page loads a stylesheet from another site's URL, by a link or an `@import`, before
 * Nave's layers are registered.
 */
export function viteUnreadable(input: { readonly page: string; readonly url: string }): string {
  const { page, url } = input
  return `nave: the layer order on ${page} was not checked: the page loads ${url} before Nave's layers are registered, and the build cannot read a stylesheet from another site, so it cannot tell which layers that one declares. Put Nave's order statement in a <style> as the first element of the page's <head>: the order then holds whatever ${url} declares, and the build checks the page. If ${url} comes from an @import in your CSS, writing @navecss/core/layers or the order statement above that @import does not help: Vite moves the @import above both. See "Layer order" in the @navecss/core README: ${CORE_LAYER_ORDER}`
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
