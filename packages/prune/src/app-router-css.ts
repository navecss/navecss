/**
 * Whether the App Router loads none of Nave's CSS, read from the import graph. The layer order
 * check then has nothing to look for on an App Router route, so a build where no route registers
 * Nave's layers says nothing about how Next.js lists stylesheets.
 */
import { replayLayerOrder } from '@navecss/core/collect'

import type { Graph } from './graph-types.ts'

import { isStylesheetFile } from './source-files.ts'
import { textOf } from './stylesheets.ts'

/**
 * The text of a stylesheet without a byte order mark, which the browser does not count as part of it
 * and the layer order reader would.
 */
function cssOf(file: string): string | undefined {
  return textOf(file)?.replace(/^\u{FEFF}/u, '')
}

/**
 * Whether a stylesheet was read as CSS with every stylesheet it names, and registers none of Nave's
 * seven layers under any condition. The layer an `@import` puts a stylesheet into counts, so each
 * one is replayed where it is imported.
 */
function isWithoutNave(file: string, imports: Graph['stylesheetImports']): boolean {
  const css = cssOf(file)
  const named = imports.get(file)
  if (css === undefined || named === undefined) return false
  if (named.values().some((files) => files.length === 0)) return false
  let isWhole = true
  const readImport = (
    url: string,
    importer: string,
  ): { readonly css: string; readonly stylesheet: string } | undefined => {
    const [stylesheet, ...others] = imports.get(importer)?.get(url) ?? []
    const text = stylesheet === undefined || others.length > 0 ? undefined : cssOf(stylesheet)
    if (text !== undefined) return { css: text, stylesheet: stylesheet! }
    isWhole = false
    return undefined
  }
  const { count, outcome } = replayLayerOrder([{ css, stylesheet: file }], { readImport })
  // An order of the parents alone can be out of Nave's and still register none of the seven.
  return isWhole && count === 'none' && outcome !== 'cannot-tell'
}

/**
 * The files reached from the entries that are not the Pages Router's, those entries included,
 * through imports in code and in CSS.
 */
function appRouterFiles({ appEntries, edges, stylesheetImports }: Graph): Set<string> {
  const reached = new Set(appEntries)
  const queue = [...appEntries]
  while (queue.length > 0) {
    const file = queue.pop()!
    const sheets = stylesheetImports.get(file)?.values().toArray() ?? []
    const unmet = new Set([...(edges.get(file) ?? []), ...sheets.flat()]).difference(reached)
    for (const next of unmet) reached.add(next)
    queue.push(...unmet)
  }
  return reached
}

/**
 * Whether every stylesheet the App Router's entries reach was read as CSS and registers none of
 * Nave's layers. `false` when one does, and when a file they reach may bring in one that was not
 * read.
 */
export function isAppRouterWithoutNave(graph: Graph): boolean {
  const reached = appRouterFiles(graph)
  if (!graph.markdown.isDisjointFrom(reached) || !graph.mayLoadNave.isDisjointFrom(reached)) {
    return false
  }
  return [...reached]
    .filter((file) => isStylesheetFile(file))
    .every((file) => isWithoutNave(file, graph.stylesheetImports))
}
