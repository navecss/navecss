/**
 * The one place the PostCSS host reports a warning: `node.warn()`, except under Next.js's
 * Turbopack, which drops every PostCSS warning. There (detected by `process.env.TURBOPACK` being
 * set) the text is printed with `console.warn` behind the same `file:line:column: ` frame the
 * Lightning CSS adapter prints, and `node.warn()` is not called as well. A tool that runs the
 * plugin itself and reports its warnings turns the printing off (`printWarnings: false`): every
 * warning is then raised, whatever `TURBOPACK` says.
 */
import type { Node, Result, Warning } from 'postcss'

import path from 'node:path'

import { framedText } from './directive/report-text.ts'
import { framedNode, type NodePlace, placeOf, withNoFileNote } from './postcss-place.ts'

/**
 * Whether the host is Next.js's Turbopack.
 */
function isTurbopack(): boolean {
  return (process.env.TURBOPACK ?? '') !== ''
}

/**
 * `place`, with the entry file spelled as the host passed it: Turbopack passes a path relative to
 * the application, which PostCSS makes absolute. Any other file, one an import was inlined from,
 * keeps its own name.
 */
function asPassed(place: NodePlace, from: string | undefined): NodePlace {
  if (from === undefined || place.processedBecause === undefined) return place
  return place.file === path.resolve(from) ? { ...place, file: from } : place
}

/**
 * `text` behind the file, line and column `node` (or the character `index` of it) is at.
 */
function framedAtNode(node: Node, result: Result, text: string, index: number | undefined): string {
  const nodePlace = placeOf(node, index)
  if (nodePlace === undefined) return text
  const place = asPassed(nodePlace, result.opts.from)
  return framedText(place.file, place.line, place.column, withNoFileNote(text, place))
}

/**
 * Where a warning is reported: the character of the node it sits at, when it sits at one, and
 * whether it may be printed.
 */
export interface WarnPlace {
  readonly index?: number | undefined
  /**
  Whether the warning is an order warning, which carries `ORDER_MARK` for `isOrderWarning()`.
   */
  readonly isOrder?: boolean | undefined
  readonly printWarnings?: boolean | undefined
}

/**
 * The property an order warning carries: PostCSS copies the options of `node.warn()` onto the
 * `Warning` it makes.
 */
const ORDER_MARK = 'naveOrderWarning'

/**
 * Whether `warning` is an order warning (one `order-warnings.ts` or `shape-warnings.ts` makes)
 * and not an `onUnknown` problem. No `onUnknown` governs it and it never fails a build, so a tool
 * running the plugin with `printWarnings: false` reports it as a warning, never as a problem.
 */
export function isOrderWarning(warning: Warning): boolean {
  return (warning as unknown as Record<string, unknown>)[ORDER_MARK] === true
}

/**
 * Reports `text` on `node`, at the character `index` of it when given.
 */
export function reportWarning(
  node: Node,
  result: Result,
  text: string,
  place: WarnPlace = {},
): void {
  const { index } = place
  if (place.printWarnings !== false && isTurbopack()) {
    console.warn(framedAtNode(node, result, text, index))
    return
  }
  node.warn(result, withNoFileNote(text, placeOf(node, index)), {
    node: framedNode(node, index),
    ...(index !== undefined && { index }),
    ...(place.isOrder === true && { [ORDER_MARK]: true }),
  })
}
