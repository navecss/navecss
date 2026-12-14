/**
 * Where a URL a page writes points, for the Vite layer order check: the bundle's CSS asset, a file
 * of the public directory, or neither (another site's URL, a `data:` URL, or a path that reaches no
 * file). A page-relative URL of the page itself resolves from the page's first `<base href>`.
 */
import path from 'node:path'

import type { ImportedText } from './layer-order-types.ts'

import { SCHEME } from './vite-layer-order-messages.ts'

/**
 * Where a page's URLs point: the base the build writes them under, the text of a file of the
 * public directory by its path there (`undefined` for none), and the page's first `<base href>`,
 * when it has one.
 */
export interface PageSite {
  readonly base: string
  readonly documentBase?: string
  readPublic(name: string): string | undefined
}

/**
 * The bundle's HTML pages and CSS assets: each file's text by its file name.
 */
export type Texts = Readonly<Record<string, string>>

/**
 * `href` without its query and fragment.
 */
function withoutQuery(href: string): string {
  const cut = [href.indexOf('?'), href.indexOf('#')].filter((index) => index !== -1)
  return cut.length === 0 ? href : href.slice(0, Math.min(...cut))
}

/**
 * The path in the output an `href` written in the file `from` points at, or `undefined` for a URL
 * with a scheme that the build's base does not hold, such as another site's or a `data:` URL.
 */
function outputPath(href: string, from: string, base: string): string | undefined {
  const bare = withoutQuery(href)
  if (SCHEME.test(bare))
    return SCHEME.test(base) && bare.startsWith(base) ? bare.slice(base.length) : undefined
  if (base.startsWith('/') && bare.startsWith(base)) return bare.slice(base.length)
  if (bare.startsWith('/')) return bare.slice(1)
  return path.posix.normalize(path.posix.join(path.posix.dirname(from), bare))
}

const PAGE_ORIGIN = 'https://page.invalid'

/**
 * A page-relative `href` the page `page` writes, resolved from the page's `<base href>` as the
 * browser resolves it: a path from the root of the page's site, or a whole URL when the base
 * names another. Unchanged when the page has no base, or `href` names its own path or site.
 */
export function fromBase(href: string, page: string, site: PageSite): string {
  if (site.documentBase === undefined || SCHEME.test(href) || href.startsWith('/')) return href
  const served = site.base.startsWith('/') ? site.base : '/'
  try {
    const base = new URL(site.documentBase, new URL(page, `${PAGE_ORIGIN}${served}`))
    const target = new URL(href, base)
    return target.origin === PAGE_ORIGIN ? target.pathname : target.href
  } catch {
    return href
  }
}

/**
 * The stylesheet an `href` written in the file `from` reaches: the bundle's CSS asset, named by its
 * file name, or a file of the public directory, named by its path there after a `/`. `undefined`
 * when the build cannot read it.
 */
export function resolve(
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
