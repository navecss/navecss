/**
 * The Vite feeder as the plugin runs it, except that it names no entry module (a message says
 * "the entry <page> loads" where the build names the module), and scratch feeders that are each
 * wrong in one stated way, run on the bundle a real build's check read. None is shipped. Each is
 * the real feeder with one piece changed, so it differs from it only in the way its name says. Not
 * a test file.
 */
import type { LayerOrder, LayerOrderEntry, LayerOrderOptions } from '../../src/collect.ts'
import type { PageStyle } from '../../src/vite-html-styles.ts'
import type { PageReading, PageSite, Report } from '../../src/vite-layer-order.ts'
import type { PageApp, PageBuild } from './layer-order-vite.ts'

import { replayLayerOrder } from '../../src/collect.ts'
import { htmlElements, pageStyles } from '../../src/vite-html-styles.ts'
import { viteSomeLayers, viteUnreadable } from '../../src/vite-layer-order-messages.ts'
import { entriesOf, htmlPages, importsOf, reportOf } from '../../src/vite-layer-order.ts'

type Reader = (entries: readonly LayerOrderEntry[], options?: LayerOrderOptions) => LayerOrder
type Texts = Readonly<Record<string, string>>

/**
 * How a feeder is put together: which stylesheets it takes from a page's HTML, how it reads the
 * public directory, which reader it runs and how it reports.
 */
interface Parts {
  readonly styles: (html: string, page: string, texts: Texts) => PageStyle[]
  readonly reader: Reader
  readonly site: (site: PageSite) => PageSite
  readonly report: (readings: readonly PageReading[], texts: Texts) => Report
  readonly entries: (entries: LayerOrderEntry[]) => LayerOrderEntry[]
}

export type Feeder = (texts: Texts, site: PageSite) => Report

/**
 * Reads nothing: no page has an entry the report can name, and no file is in `public/`.
 */
const NOTHING = new Map<string, string>()
const readNothing = (key: string): string | undefined => NOTHING.get(key)

const REAL: Parts = {
  styles: (html) => pageStyles(htmlElements(html)),
  reader: replayLayerOrder,
  site: (site) => site,
  report: (readings) => reportOf(readings, readNothing),
  entries: (entries) => entries,
}

/**
 * The feeder `parts` make.
 */
function feederOf(parts: Partial<Parts>): Feeder {
  const { styles, reader, site: siteOf, report, entries: change } = { ...REAL, ...parts }
  return (texts, given) => {
    const site = siteOf(given)
    const readings = htmlPages(texts).map(({ page, html }) => {
      const entries = entriesOf(styles(html, page, texts), page, texts, site)
      return { page, result: reader(change(entries), importsOf(page, texts, site)) }
    })
    return report(readings, texts)
  }
}

export const realFeeder: Feeder = feederOf({})

/**
 * F-links: reads only stylesheet links and drops inline styles.
 */
export const fLinks: Feeder = feederOf({
  styles: (html) => pageStyles(htmlElements(html)).filter((style) => style.kind === 'link'),
})

/**
 * F-order: reads every inline style before every link.
 */
export const fOrder: Feeder = feederOf({
  styles: (html) => {
    const styles = pageStyles(htmlElements(html))
    return [
      ...styles.filter((style) => style.kind === 'style'),
      ...styles.filter((style) => style.kind === 'link'),
    ]
  },
})

/**
 * M-link-all: reads every `<link>`, whatever its `rel` and `media`.
 */
export const mLinkAll: Feeder = feederOf({
  styles: (html) =>
    htmlElements(html).flatMap((element): PageStyle[] => {
      if (element.name === 'style') return pageStyles([element])
      const href = element.attributes.get('href')
      return href === undefined ? [] : [{ kind: 'link', href }]
    }),
})

/**
 * A feeder that reads the plugin's own stylesheet link first, ahead of the author's.
 */
export const fOwnFirst: Feeder = feederOf({
  styles: (html, _page, texts) => {
    const styles = pageStyles(htmlElements(html))
    const isOwn = (style: PageStyle): boolean =>
      style.kind === 'link' && Object.hasOwn(texts, style.href.replace(/^\//, ''))
    return [...styles.filter((style) => isOwn(style)), ...styles.filter((style) => !isOwn(style))]
  },
})

/**
 * M-skip-public: treats a `public/` file as unreadable.
 */
export const mSkipPublic: Feeder = feederOf({
  site: (site) => ({ ...site, readPublic: readNothing }),
})

/**
 * A feeder that counts a stylesheet from another site as read and empty.
 */
export const fExternalEmpty: Feeder = feederOf({
  entries: (entries) =>
    entries.map((entry) => ('css' in entry ? entry : { stylesheet: entry.stylesheet, css: '' })),
})

/**
 * A feeder running `reader` in place of the real one.
 */
export const withReader = (reader: Reader): Feeder => feederOf({ reader })

/**
 * Whether `href` is another site's URL.
 */
const isExternal = (href: string): boolean => /^(?:[a-z][\d+.a-z-]*:)?\/\//i.test(href)

/**
 * F-first-unreadable: warns on any external link, wherever it sits.
 */
export const fFirstUnreadable: Feeder = (texts, site) => {
  const real = realFeeder(texts, site)
  const extra = htmlPages(texts).flatMap(({ page, html }) => {
    const external = pageStyles(htmlElements(html)).find(
      (style) => style.kind === 'link' && isExternal(style.href),
    )
    return external?.kind === 'link' ? [viteUnreadable({ page, url: external.href })] : []
  })
  return { errors: real.errors, warnings: [...real.warnings, ...extra] }
}

/**
 * F-silent-some: treats a page that registers some of the seven, in any world, as one that
 * registers none.
 */
export const fSilentSome: Feeder = feederOf({
  report: (readings) =>
    reportOf(
      readings.map(({ page, result }) => {
        const { partial: _partial, ...rest } = result
        return { page, result: result.count === 'some' ? { ...rest, count: 'none' } : rest }
      }),
      readNothing,
    ),
})

const TOKEN_LAYERS = new Set(['tokens.defaults', 'tokens.presets'])

/**
 * F-tokens: warns on a page that registers only the two token layers, as on any other "some" page.
 */
export const fTokens: Feeder = feederOf({
  report: (readings) => {
    const real = reportOf(readings, readNothing)
    const tokensOnly = readings.filter(
      ({ result }) =>
        result.outcome === 'holds' &&
        result.count === 'some' &&
        result.registered.every((name) => TOKEN_LAYERS.has(name)),
    )
    const added = tokensOnly.map(({ page }) => viteSomeLayers({ page, entry: undefined }))
    return { errors: real.errors, warnings: [...real.warnings, ...added] }
  },
})

/**
 * F-subset-tokens: exempts a page that registers any of the two token layers and no other, not
 * only one that registers both.
 */
export const fSubsetTokens: Feeder = feederOf({
  report: (readings) =>
    reportOf(
      readings.map(({ page, result }) => {
        const { partial: _partial, ...rest } = result
        const isTokens =
          result.count === 'some' && result.registered.every((name) => TOKEN_LAYERS.has(name))
        return { page, result: isTokens ? rest : result }
      }),
      readNothing,
    ),
})

/**
 * F-all-held-some: reports "some" from the count of the world where every condition holds alone,
 * not from every world.
 */
export const fAllHeldSome: Feeder = feederOf({
  report: (readings) =>
    reportOf(
      readings.map(({ page, result }) => {
        const { partial: _partial, ...rest } = result
        const isTokens =
          result.registered.length === 2 &&
          result.registered.every((name) => TOKEN_LAYERS.has(name))
        const isSome = result.count === 'some' && !isTokens
        return { page, result: isSome ? { ...rest, partial: true as const } : rest }
      }),
      readNothing,
    ),
})

/**
 * F-always-present: passes a link the browser may not apply (`disabled`, a preload, a type that is
 * not CSS) to the reader as one that always applies.
 */
export const fAlwaysPresent: Feeder = feederOf({
  entries: (entries) =>
    entries.map((entry) => {
      if (!('css' in entry)) return entry
      const { possiblyAbsent: _possiblyAbsent, ...rest } = entry
      return rest
    }),
})

/**
 * F-html: warns when the bundle holds no HTML page.
 */
export const fHtml: Feeder = (texts, site) => {
  const real = realFeeder(texts, site)
  if (htmlPages(texts).length > 0) return real
  return {
    errors: real.errors,
    warnings: [...real.warnings, viteUnreadable({ page: '(no page)', url: '(none)' })],
  }
}

/**
 * The site of a build of `app`: base `/`, and its `public/` files.
 */
export function siteOf(app: PageApp): PageSite {
  return { base: '/', readPublic: (name) => app.files[`public/${name}`] }
}

/**
 * What `feeder` says of the bundle the build's check read.
 */
export function feed(feeder: Feeder, build: PageBuild, app: PageApp): Report {
  return feeder(build.files, siteOf(app))
}

/**
 * What the real reader says of each page of the bundle the build's check read.
 */
export function readingsOf(build: PageBuild, app: PageApp): PageReading[] {
  const site = siteOf(app)
  return htmlPages(build.files).map(({ page, html }) => {
    const styles = pageStyles(htmlElements(html))
    return {
      page,
      result: replayLayerOrder(
        entriesOf(styles, page, build.files, site),
        importsOf(page, build.files, site),
      ),
    }
  })
}

/**
 * The page's entries, in order, as the real feeder hands them to the reader.
 */
export function entriesOfPage(
  build: PageBuild,
  app: PageApp,
  page = 'index.html',
): LayerOrderEntry[] {
  return entriesOf(pageStyles(htmlElements(build.files[page]!)), page, build.files, siteOf(app))
}
