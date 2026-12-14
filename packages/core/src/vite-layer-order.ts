/**
 * The Vite plugin's layer order check. For each HTML page the bundle holds, it reads the page's
 * inline styles and stylesheet links in document order, resolves each link to the bundle's CSS
 * asset, to a file of the public directory, or to another site, and runs the layer order reader on
 * them. An inversion fails the build; a stylesheet it cannot read ahead of Nave's layers, and a page
 * that registers some of Nave's seven layers but not all (other than only the two token layers),
 * each print one warning. A bundle with no HTML page is read as nothing. Vite writes the
 * stylesheet link of a page's entry last in `<head>`, and folds a source stylesheet the page links
 * into it, so reading the emitted HTML in order reads the stylesheets as the browser registers them.
 */
import { readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import type {
  ImportedText,
  LayerOrder,
  LayerOrderEntry,
  LayerOrderOptions,
} from './layer-order-types.ts'
import type { PageStyle } from './vite-html-styles.ts'
import type { BundleContext, BundleEntry } from './vite-types.ts'

import { replayLayerOrder } from './layer-order.ts'
import { htmlElements, pageStyles } from './vite-html-styles.ts'
import { viteInversion, viteSomeLayers, viteUnreadable } from './vite-layer-order-messages.ts'

/**
 * Where a page's URLs point: the base the build writes them under, and the text of a file of the
 * public directory by its path there, or `undefined` for none.
 */
export interface PageSite {
  readonly base: string
  readPublic(name: string): string | undefined
}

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
 * The bundle's HTML pages and CSS assets: each file's text by its file name.
 */
type Texts = Readonly<Record<string, string>>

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

const SCHEME = /^(?:[a-z][\d+.a-z-]*:|\/\/)/i
const TOKEN_LAYERS = new Set(['tokens.defaults', 'tokens.presets'])

/**
 * The path in the output an `href` written in the file `from` points at, or `undefined` for
 * another site's URL.
 */
function outputPath(href: string, from: string, base: string): string | undefined {
  const bare = href.replace(/[#?].*$/s, '')
  if (SCHEME.test(bare))
    return SCHEME.test(base) && bare.startsWith(base) ? bare.slice(base.length) : undefined
  if (base.startsWith('/') && bare.startsWith(base)) return bare.slice(base.length)
  if (bare.startsWith('/')) return bare.slice(1)
  return path.posix.normalize(path.posix.join(path.posix.dirname(from), bare))
}

/**
 * The stylesheet an `href` written in the file `from` reaches: the bundle's CSS asset, named by its
 * file name, or a file of the public directory, named by its path there after a `/`. `undefined`
 * when the build cannot read it.
 */
function resolve(
  href: string,
  from: string,
  texts: Texts,
  site: PageSite,
): ImportedText | undefined {
  const target = outputPath(href, from, site.base)
  if (target === undefined) return undefined
  const asset = target.endsWith('.css') ? texts[target] : undefined
  if (asset !== undefined) return { stylesheet: target, css: asset }
  const file = site.readPublic(target)
  return file === undefined ? undefined : { stylesheet: `/${target}`, css: file }
}

/**
 * The name the check gives a page's inline style.
 */
const inlineName = (page: string, line: number): string => `<style> on line ${line} of ${page}`

/**
 * The entry the reader takes for one stylesheet of a page.
 */
function entryOf(style: PageStyle, page: string, texts: Texts, site: PageSite): LayerOrderEntry {
  const conditions = style.media === undefined ? {} : { conditions: [style.media] }
  if (style.kind === 'style')
    return { stylesheet: inlineName(page, style.line), css: style.css, ...conditions }
  const read = resolve(style.href, page, texts, site)
  return read === undefined
    ? { stylesheet: style.href, unreadable: true }
    : { ...read, ...conditions }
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
 * How the reader reads an `@import` in a page's stylesheets: resolved as a link is, from the file
 * the importing stylesheet is. That is the bundle's asset of that name, the page for an inline
 * style, and otherwise the file of the public directory `resolve` named.
 */
export function importsOf(page: string, texts: Texts, site: PageSite): LayerOrderOptions {
  const fileOf = (stylesheet: string): string => {
    if (Object.hasOwn(texts, stylesheet)) return stylesheet
    if (stylesheet.startsWith('<style> on line ')) return page
    return stylesheet.slice(1)
  }
  return { readImport: (url, stylesheet) => resolve(url, fileOf(stylesheet), texts, site) }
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
  const styles = pageStyles(htmlElements(texts[page] ?? ''))
  return replayLayerOrder(entriesOf(styles, page, texts, site), importsOf(page, texts, site))
}

/**
 * Whether a page registered some of Nave's names that the "some" warning is about: not only the
 * two token layers, which are the contract's own first two names.
 */
function isPartial(result: LayerOrder): boolean {
  return result.count === 'some' && result.registered.some((name) => !TOKEN_LAYERS.has(name))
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
      report.warnings.push(viteUnreadable({ page, url: result.stylesheet }))
    } else if (isPartial(result)) {
      report.warnings.push(viteSomeLayers({ page, entry: entryOf(page) }))
    }
  }
  return report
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
 * not a stylesheet and not one of Vite's own. `undefined` when the bundle holds no entry chunk for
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
  const entry = imported.find((id) => !id.startsWith('\0') && !STYLESHEET_REQUEST.test(id))
  return entry === undefined ? undefined : path.relative(root, entry).replaceAll('\\', '/')
}

/**
 * Checks the layer order of every HTML page of `bundle`: warns for each page it cannot vouch for,
 * then fails the build once, listing every inverted page.
 */
export function checkLayerOrder(
  ctx: PageContext,
  bundle: Readonly<Record<string, PageBundleEntry>>,
  place: { readonly base: string; readonly publicDir: string; readonly root: string },
): void {
  const texts = bundleTexts(bundle)
  const site: PageSite = { base: place.base, readPublic: publicReader(place.publicDir) }
  const readings = htmlPages(texts).map(({ page }) => ({
    page,
    result: readPage(page, texts, site),
  }))
  const report = reportOf(readings, (page) => pageEntry(ctx, bundle, place.root, page))
  for (const warning of report.warnings) ctx.warn(warning)
  if (report.errors.length > 0) ctx.error({ message: report.errors.join('\n') })
}
