/**
 * The stylesheets an HTML page loads, in document order: each `<style>` and each `<link>` the
 * browser reads as a stylesheet, wherever in the page it sits, read from the markup as
 * `vite-html-markup.ts` reads it, and the page's first `<base href>`. A `<link>` is read when its
 * `rel` names `stylesheet` without `alternate`, or `preload` with `as="style"`, which a page turns
 * into a stylesheet where it sits. A preload, a `disabled` link and a link whose `type` is not CSS
 * are read as possibly absent: the page may not apply them where they sit.
 */
import { markupElements } from './vite-html-markup.ts'

export interface HtmlElement {
  readonly name: 'base' | 'link' | 'style'
  /**
   * The element's attributes by lowercased name, the first of a repeated one kept.
   */
  readonly attributes: ReadonlyMap<string, string>
  /**
   * The text of a `<style>`; `''` for a `<link>` or a `<base>`.
   */
  readonly text: string
  /**
   * The line its start tag opens on, from 1.
   */
  readonly line: number
}

/**
 * One stylesheet of a page: a link to one, or an inline style with the line it opens on. `media`
 * is the element's `media` value, when it has a non-empty one; `absent` marks a link the page may
 * not apply where it sits.
 */
export type PageStyle =
  | {
      readonly absent?: true
      readonly href: string
      readonly kind: 'link'
      readonly media?: string
    }
  | { readonly css: string; readonly kind: 'style'; readonly line: number; readonly media?: string }

const WANTED: ReadonlySet<string> = new Set(['base', 'link', 'style'])

/**
 * Counts the lines of a text as a reader moves forward through it.
 */
function lineCounter(html: string): (at: number) => number {
  let counted = 0
  let line = 1
  return (at) => {
    for (; counted < at; counted += 1) if (html[counted] === '\n') line += 1
    return line
  }
}

/**
 * Every `<style>`, `<link>` and `<base>` element of `html`, in document order.
 */
export function htmlElements(html: string): HtmlElement[] {
  const lineAt = lineCounter(html)
  return markupElements(html, WANTED).map(({ name, attributes, text, at }) => ({
    name: name as HtmlElement['name'],
    attributes,
    text,
    line: lineAt(at),
  }))
}

/**
 * The `href` of the page's first `<base>` that has one, which the page's relative URLs resolve
 * from, or `undefined` for none.
 */
export function documentBaseOf(elements: readonly HtmlElement[]): string | undefined {
  return elements
    .find((element) => element.name === 'base' && element.attributes.has('href'))
    ?.attributes.get('href')
    ?.trim()
}

/**
 * The `media` key of an element's style, when its `media` value is not empty.
 */
function mediaOf(element: HtmlElement): { media?: string } {
  const media = element.attributes.get('media')?.trim()
  return media ? { media } : {}
}

/**
 * Whether a `<link>` loads a stylesheet where it sits.
 */
function isStylesheetLink(element: HtmlElement): boolean {
  const rel = new Set((element.attributes.get('rel') ?? '').toLowerCase().split(/\s+/))
  if (rel.has('stylesheet')) return !rel.has('alternate')
  return isPreload(element)
}

/**
 * Whether a `<link>` is a preload of a stylesheet, which applies only once a page makes it one.
 */
function isPreload(element: HtmlElement): boolean {
  const rel = new Set((element.attributes.get('rel') ?? '').toLowerCase().split(/\s+/))
  return (
    !rel.has('stylesheet') &&
    rel.has('preload') &&
    element.attributes.get('as')?.trim().toLowerCase() === 'style'
  )
}

/**
 * Whether a stylesheet `<link>` may not apply where it sits: a preload, a `disabled` one, or one
 * whose `type` is neither empty nor CSS.
 */
function isPossiblyAbsent(element: HtmlElement): boolean {
  const type = element.attributes.get('type')
  const essence = type?.split(';', 1)[0]!.trim().toLowerCase()
  const isCss = ['', 'text/css', undefined].includes(essence)
  return isPreload(element) || element.attributes.has('disabled') || !isCss
}

/**
 * Whether a `<style>` holds CSS: no `type`, an empty one, or `text/css`.
 */
function isCssStyle(element: HtmlElement): boolean {
  const type = element.attributes.get('type')?.trim().toLowerCase()
  return type === undefined || ['', 'text/css'].includes(type)
}

/**
 * The page's style of one element, or none.
 */
function styleOf(element: HtmlElement): PageStyle[] {
  if (element.name === 'style') {
    return isCssStyle(element)
      ? [{ kind: 'style', css: element.text, line: element.line, ...mediaOf(element) }]
      : []
  }
  if (element.name !== 'link') return []
  const href = element.attributes.get('href')?.trim()
  if (!href || !isStylesheetLink(element)) return []
  const absent = isPossiblyAbsent(element) ? { absent: true as const } : {}
  return [{ kind: 'link', href, ...mediaOf(element), ...absent }]
}

/**
 * The stylesheets of `elements` the browser reads, in their order.
 */
export function pageStyles(elements: readonly HtmlElement[]): PageStyle[] {
  return elements.flatMap((element) => styleOf(element))
}
