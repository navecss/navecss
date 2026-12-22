/**
 * The Vite plugin's layer order check. For each HTML page the bundle holds, it reads the page's
 * inline styles and stylesheet links in document order, resolves each link to the bundle's CSS
 * asset, to a file of the public directory, or to neither, and runs the layer order reader on
 * them. An inversion fails the build; a stylesheet it cannot read ahead of Nave's layers (another
 * site's, a path that reaches no file it reads, or one whose page markup it cannot read as the
 * browser does, each with a text of its own), and a page that registers some of Nave's seven
 * layers but not all (other than exactly the two token layers) in some combination of its
 * conditions, each print one warning; under `uncheckedLayerOrder: 'error'` each such warning fails
 * the build instead. A bundle with no HTML page is read as nothing. Vite writes
 * the stylesheet link of a page's entry last in `<head>`, and folds a source stylesheet the page
 * links into it, so reading the emitted HTML in order reads the stylesheets as the browser
 * registers them.
 */
import { readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import type { LayerOrder, LayerOrderEntry, LayerOrderOptions } from './layer-order-types.ts'
import type { PageStyle } from './vite-html-styles.ts'
import type { PageSite, Texts } from './vite-page-urls.ts'
import type { BundleContext, BundleEntry } from './vite-types.ts'

import { replayLayerOrder } from './layer-order.ts'
import { documentBaseOf, htmlElements, isBaseUnknown, pageStyles } from './vite-html-styles.ts'
import {
  failureOf,
  viteInversion,
  viteSomeLayers,
  viteUnreadable,
  viteUnreadableMarkup,
} from './vite-layer-order-messages.ts'
import { fromBase, resolve } from './vite-page-urls.ts'

export type { PageSite } from './vite-page-urls.ts'

/**
 * The context the check runs in: a bundle hook's, with what the module graph holds about the
 * modules a page's HTML imports.
 */
interface PageContext extends BundleContext {
  getModuleInfo?(id: string): { readonly importedIds: readonly string[] } | null
}

/**
 * A bundle entry, with the module a chunk is the facade of: for a page's entry chunk, the page's
 * HTML file.
 */
interface PageBundleEntry extends BundleEntry {
  readonly facadeModuleId?: string | null
}

/**
 * What the reader says of one page.
 */
export interface PageReading {
  readonly page: string
  readonly result: LayerOrder
}

/**
 * What the check prints: the errors that fail the build, and the warnings.
 */
export interface Report {
  readonly errors: string[]
  readonly warnings: string[]
}

/**
 * The name the check gives a page's inline style.
 */
const inlineName = (page: string, line: number): string => `<style> on line ${line} of ${page}`

/**
 * The mark the feeder gives a stylesheet it could not read because of the page's markup, which the
 * reader hands back on its result and never reads: it chooses the text the report prints.
 */
const MARKUP = 'markup'

/**
 * The entry the reader takes for one stylesheet of a page.
 */
function entryOf(style: PageStyle, page: string, texts: Texts, site: PageSite): LayerOrderEntry {
  if ('unreadable' in style) {
    const stylesheet = style.kind === 'style' ? inlineName(page, style.line) : style.href
    return { stylesheet, unreadable: true, mark: MARKUP }
  }
  const conditions = style.media === undefined ? {} : { conditions: [style.media] }
  if (style.kind === 'style')
    return { stylesheet: inlineName(page, style.line), css: style.css, ...conditions }
  const href = fromBase(style.href, page, site)
  if (href === undefined) return { stylesheet: style.href, unreadable: true, mark: MARKUP }
  const read = resolve(href, page, texts, site)
  if (read === undefined) return { stylesheet: style.href, unreadable: true }
  return { ...read, ...conditions, ...(style.absent && { possiblyAbsent: true }) }
}

/**
 * The entries the reader takes for a page's stylesheets, in order.
 */
export function entriesOf(
  styles: readonly PageStyle[],
  page: string,
  texts: Texts,
  site: PageSite,
): LayerOrderEntry[] {
  return styles.map((style) => entryOf(style, page, texts, site))
}

/**
 * Whether a stylesheet is one of a page's inline styles, by the name the check gives it.
 */
const isInline = (stylesheet: string): boolean => stylesheet.startsWith('<style> on line ')

/**
 * How the reader reads an `@import` in a page's stylesheets: resolved as a link is, from the file
 * the importing stylesheet is. That is the bundle's asset of that name, the page for an inline
 * style (whose URLs resolve from the page's `<base href>`, and are marked as markup the build
 * could not read where it cannot read that base), and otherwise the file of the public directory
 * `resolve` named.
 */
export function importsOf(page: string, texts: Texts, site: PageSite): LayerOrderOptions {
  const fileOf = (stylesheet: string): string => {
    if (Object.hasOwn(texts, stylesheet)) return stylesheet
    if (isInline(stylesheet)) return page
    return stylesheet.slice(1)
  }
  return {
    readImport: (url, stylesheet) => {
      const href = isInline(stylesheet) ? fromBase(url, page, site) : url
      if (href === undefined) return { mark: MARKUP }
      return resolve(href, fileOf(stylesheet), texts, site)
    },
  }
}

/**
 * The bundle's HTML pages, in bundle order.
 */
export function htmlPages(texts: Texts): { readonly html: string; readonly page: string }[] {
  return Object.entries(texts)
    .filter(([name]) => name.toLowerCase().endsWith('.html'))
    .map(([page, html]) => ({ page, html }))
}

/**
 * What the reader says of a page.
 */
export function readPage(page: string, texts: Texts, site: PageSite): LayerOrder {
  const elements = htmlElements(texts[page] ?? '')
  const documentBase = documentBaseOf(elements)
  const unread = isBaseUnknown(elements) ? { isBaseUnread: true as const } : {}
  const pageSite = documentBase === undefined ? site : { ...site, documentBase, ...unread }
  return replayLayerOrder(
    entriesOf(pageStyles(elements), page, texts, pageSite),
    importsOf(page, texts, pageSite),
  )
}

/**
 * What the check prints for the pages' readings. `entryOf` names the entry a page loads.
 */
export function reportOf(
  readings: readonly PageReading[],
  entryOf: (page: string) => string | undefined,
): Report {
  const report: Report = { errors: [], warnings: [] }
  for (const { page, result } of readings) {
    if (result.outcome === 'inverted') {
      const { layer, stylesheet, conditions = [] } = result
      report.errors.push(
        viteInversion({ page, stylesheet, layer, entry: entryOf(page), conditions }),
      )
    } else if (result.outcome === 'cannot-tell') {
      const { stylesheet, mark } = result
      report.warnings.push(
        mark === MARKUP
          ? viteUnreadableMarkup({ page, stylesheet })
          : viteUnreadable({ page, url: stylesheet }),
      )
    } else if (result.partial === true) {
      report.warnings.push(viteSomeLayers({ page, entry: entryOf(page) }))
    }
  }
  return report
}

/**
 * The report as `uncheckedLayerOrder: 'error'` prints it: every warning fails the build too, beside
 * the inversions, each page's text once. Every warning goes through here, so one added later does
 * as well.
 */
export function failingReportOf(report: Report): Report {
  return {
    errors: [...report.errors, ...report.warnings.map((warning) => failureOf(warning))],
    warnings: [],
  }
}

/**
 * The text of each HTML page and CSS asset of a bundle.
 */
function bundleTexts(bundle: Readonly<Record<string, BundleEntry>>): Record<string, string> {
  const decoder = new TextDecoder()
  const texts: Record<string, string> = {}
  for (const entry of Object.values(bundle)) {
    if (entry.type !== 'asset' || entry.source === undefined) continue
    if (!/\.(?:css|html)$/i.test(entry.fileName)) continue
    texts[entry.fileName] =
      typeof entry.source === 'string' ? entry.source : decoder.decode(entry.source)
  }
  return texts
}

/**
 * The text of a file of `publicDir`, by its path there; `undefined` for none, for a directory, or
 * for a path that leaves the directory.
 */
function publicReader(publicDir: string): (name: string) => string | undefined {
  return (name) => {
    if (publicDir === '') return
    const file = path.resolve(publicDir, name)
    if (!file.startsWith(`${path.resolve(publicDir)}${path.sep}`)) return
    if (statSync(file, { throwIfNoEntry: false })?.isFile() !== true) return
    return readFileSync(file, 'utf8')
  }
}

const STYLESHEET_REQUEST = /\.(?:css|less|pcss|postcss|sass|scss|sss|styl|stylus)(?:$|\?)/

/**
 * The entry module a page loads, as a path from `root`: the first module its HTML imports that is
 * not a stylesheet, not one of Vite's own and not an inline module script, which Vite reads as a
 * module of the page's own (`?html-proxy`). `undefined` when the bundle holds no entry chunk for
 * the page.
 */
function pageEntry(
  ctx: PageContext,
  bundle: Readonly<Record<string, PageBundleEntry>>,
  root: string,
  page: string,
): string | undefined {
  const html = path.resolve(root, page).replaceAll('\\', '/')
  const chunk = Object.values(bundle).find(
    (entry) => entry.type === 'chunk' && entry.facadeModuleId?.replaceAll('\\', '/') === html,
  )
  const facade = chunk?.facadeModuleId
  if (!facade) return undefined
  const imported = ctx.getModuleInfo?.(facade)?.importedIds ?? []
  const entry = imported.find(
    (id) => !id.startsWith('\0') && !STYLESHEET_REQUEST.test(id) && !id.includes('?html-proxy'),
  )
  return entry === undefined ? undefined : path.relative(root, entry).replaceAll('\\', '/')
}

/**
 * Whether `bundle` holds an HTML page, the only thing the layer order check reads.
 */
export function hasHtmlPage(bundle: Readonly<Record<string, PageBundleEntry>>): boolean {
  return htmlPages(bundleTexts(bundle)).length > 0
}

/**
 * Checks the layer order of every HTML page of `bundle`: warns for each page it cannot vouch for,
 * then fails the build once, listing every inverted page. Under `uncheckedLayerOrder: 'error'`, the
 * pages it cannot vouch for are listed in that failure instead.
 */
export function checkLayerOrder(
  ctx: PageContext,
  bundle: Readonly<Record<string, PageBundleEntry>>,
  place: {
    readonly base: string
    readonly publicDir: string
    readonly root: string
    readonly uncheckedLayerOrder?: 'error' | 'warn'
  },
): void {
  const texts = bundleTexts(bundle)
  const site: PageSite = { base: place.base, readPublic: publicReader(place.publicDir) }
  const readings = htmlPages(texts).map(({ page }) => ({
    page,
    result: readPage(page, texts, site),
  }))
  const read = reportOf(readings, (page) => pageEntry(ctx, bundle, place.root, page))
  const report = place.uncheckedLayerOrder === 'error' ? failingReportOf(read) : read
  for (const warning of report.warnings) ctx.warn(warning)
  if (report.errors.length > 0) ctx.error({ message: report.errors.join('\n') })
}
