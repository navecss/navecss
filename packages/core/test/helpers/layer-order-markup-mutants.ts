/**
 * Scratch readers for the criterion that a stylesheet the build cannot read from the page's HTML
 * prints its own warning: each keys which text prints wrong in one stated way. None is shipped.
 * Each is the real check with the cause the feeder hands the reader changed, so the reader, the
 * texts and the report are the real ones. Not a test file.
 */
import type { LayerOrder } from '../../src/collect.ts'
import type { PageSite, Report } from '../../src/vite-layer-order.ts'

import { replayLayerOrder } from '../../src/collect.ts'
import {
  documentBaseOf,
  htmlElements,
  isBaseUnknown,
  pageStyles,
} from '../../src/vite-html-styles.ts'
import { SCHEME } from '../../src/vite-layer-order-messages.ts'
import { entriesOf, htmlPages, importsOf, readPage, reportOf } from '../../src/vite-layer-order.ts'

type Readings = Parameters<typeof reportOf>[0]

/**
 * Reads nothing: no page has an entry the report can name, and no file is in `public/`.
 */
const NOTHING = new Map<string, string>()
const readNothing = (key: string): string | undefined => NOTHING.get(key)

/**
 * The mark the feeder gives a stylesheet it cannot read from the page's markup, read off the
 * feeder's own reading of such a page.
 */
const MARKUP: string = (() => {
  const texts = { 'p.html': '<link rel="stylesheet" href="/o&period;css">' }
  const result = readPage('p.html', texts, { base: '/', readPublic: readNothing })
  return result.outcome === 'cannot-tell' ? result.mark! : ''
})()

/**
 * `readings` with `change` applied to each result that cannot be told.
 */
const printed = (
  readings: Readings,
  change: (result: Extract<LayerOrder, { outcome: 'cannot-tell' }>) => LayerOrder,
): Report =>
  reportOf(
    readings.map(({ page, result }) => ({
      page,
      result: result.outcome === 'cannot-tell' ? change(result) : result,
    })),
    readNothing,
  )

/**
 * M-one-text: every "cannot tell" prints `viteUnreadable`, which is to carry no cause.
 */
export const mOneText = (readings: Readings): Report =>
  printed(readings, ({ mark: _mark, ...rest }) => rest)

/**
 * M-markup-all: every "cannot tell" prints `viteUnreadableMarkup`.
 */
export const mMarkupAll = (readings: Readings): Report =>
  printed(readings, (result) => ({ ...result, mark: MARKUP }))

/**
 * M-missing-is-markup: a URL that reaches no file is keyed as markup.
 */
export const mMissingIsMarkup = (readings: Readings): Report =>
  printed(readings, (result) =>
    SCHEME.test(result.stylesheet) ? result : { ...result, mark: MARKUP },
  )

/**
 * M-import-plain: an `@import` in an inline style under a `<base href>` the build cannot read is
 * keyed as `viteUnreadable`: its `readImport` carries no cause.
 */
export function mImportPlain(texts: Record<string, string>, site: PageSite): Report {
  const readings = htmlPages(texts).map(({ page }) => {
    const elements = htmlElements(texts[page] ?? '')
    const documentBase = documentBaseOf(elements)
    const unread = isBaseUnknown(elements) ? { isBaseUnread: true as const } : {}
    const pageSite = documentBase === undefined ? site : { ...site, documentBase, ...unread }
    const imports = importsOf(page, texts, pageSite)
    const plain = {
      readImport: (url: string, stylesheet: string) => {
        const read = imports.readImport?.(url, stylesheet)
        return read && 'css' in read ? read : undefined
      },
    }
    return {
      page,
      result: replayLayerOrder(entriesOf(pageStyles(elements), page, texts, pageSite), plain),
    }
  })
  return reportOf(readings, readNothing)
}
