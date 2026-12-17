/**
 * The stylesheets an HTML page loads, in document order: each `<style>` and each `<link>` the
 * browser reads as a stylesheet, wherever in the page it sits, read from the markup as
 * `vite-html-markup.ts` reads it, and the page's first `<base href>`. A `<link>` is read when its
 * `rel` names `stylesheet` without `alternate`, or `preload` with `as="style"`, which a page turns
 * into a stylesheet where it sits. A preload, a `disabled` link and a link whose `type` is not CSS
 * are read as possibly absent: the page may not apply them where they sit. A link that is or may be
 * a stylesheet one, whose `rel`, `as`, `href`, `type` or `media` holds a character reference the
 * reader does not decode, is a stylesheet it cannot read: it cannot tell what the browser loads.
 * So is one it cannot tell is an HTML element, inside `<svg>` or `<math>`, and so is a `<style>`
 * whose `type` holds such a reference.
 */
import { markupElements } from './vite-html-markup.ts'

export interface HtmlElement {
  readonly name: 'base' | 'link' | 'style'
  /**
   * The element's attributes by lowercased name, the first of a repeated one kept.
   */
  readonly attributes: ReadonlyMap<string, string>
  /**
   * The names of its attributes whose value holds a character reference the reader does not
   * decode.
   */
  readonly unknown: ReadonlySet<string>
  /**
   * The text of a `<style>`; `''` for a `<link>` or a `<base>`.
   */
  readonly text: string
  /**
   * The line its start tag opens on, from 1.
   */
  readonly line: number
  /**
   * Marks an element the reader cannot tell is an HTML one.
   */
  readonly isUnsure?: true
}

/**
 * One stylesheet of a page: a link to one, or an inline style with the line it opens on. `media`
 * is the element's `media` value, when it has a non-empty one; `absent` marks a link the page may
 * not apply where it sits; `unreadable` a link or a style whose stylesheet the reader cannot tell.
 */
export type PageStyle =
  | { readonly href: string; readonly kind: 'link'; readonly unreadable: true }
  | { readonly kind: 'style'; readonly line: number; readonly unreadable: true }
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
  return markupElements(html, WANTED).map(({ at, ...element }) => ({
    ...element,
    name: element.name as HtmlElement['name'],
    line: lineAt(at),
  }))
}

/**
 * The `href` of the page's first `<base>` that has one, which the page's relative URLs resolve
 * from, or `undefined` for none.
 */
export function documentBaseOf(elements: readonly HtmlElement[]): string | undefined {
  return baseOf(elements)?.attributes.get('href')?.trim()
}

/**
 * The page's first `<base>` that has an `href`.
 */
const baseOf = (elements: readonly HtmlElement[]): HtmlElement | undefined =>
  elements.find((element) => element.name === 'base' && element.attributes.has('href'))

/**
 * Whether the reader cannot tell where the page's relative URLs resolve from: the `href` of the
 * page's first `<base>` that has one holds a character reference it does not decode, or it cannot
 * tell that `<base>` is an HTML one.
 */
export function isBaseUnknown(elements: readonly HtmlElement[]): boolean {
  const base = baseOf(elements)
  return base?.isUnsure === true || base?.unknown.has('href') === true
}

/**
 * The `media` key of an element's style, when its `media` value is not empty.
 */
function mediaOf(element: HtmlElement): { media?: string } {
  const media = element.attributes.get('media')?.trim()
  return media ? { media } : {}
}

/**
 * The keywords of a `<link>`'s `rel`, lowercased.
 */
const relOf = (element: HtmlElement): Set<string> =>
  new Set((element.attributes.get('rel') ?? '').toLowerCase().split(/\s+/))

/**
 * Whether a `<link>` loads a stylesheet where it sits.
 */
function isStylesheetLink(element: HtmlElement): boolean {
  const rel = relOf(element)
  if (rel.has('stylesheet')) return !rel.has('alternate')
  return isPreload(element)
}

/**
 * The attributes the reader classifies a `<link>` by, or resolves.
 */
const READ = ['as', 'href', 'media', 'rel', 'type']

/**
 * Whether the reader cannot tell what a `<link>` loads: it cannot tell the link is an HTML one, or
 * one of the values it reads holds a reference it does not decode; and the link is, or by that
 * value may be, a stylesheet one.
 */
function isUnclear(element: HtmlElement): boolean {
  const { unknown } = element
  if (element.isUnsure !== true && READ.every((name) => !unknown.has(name))) return false
  if (unknown.has('rel') || isStylesheetLink(element)) return true
  return unknown.has('as') && relOf(element).has('preload')
}

/**
 * Whether a `<link>` is a preload of a stylesheet, which applies only once a page makes it one.
 */
function isPreload(element: HtmlElement): boolean {
  const rel = relOf(element)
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
 * Whether a `<style>` holds CSS: no `type`, an empty one, or `text/css` in any case. The browser
 * compares the value as written, so one with a space around it is not CSS.
 */
function isCssStyle(element: HtmlElement): boolean {
  const type = element.attributes.get('type')?.toLowerCase()
  return type === undefined || ['', 'text/css'].includes(type)
}

/**
 * The page's style of one element, or none.
 */
function styleOf(element: HtmlElement): PageStyle[] {
  if (element.name === 'style') {
    if (element.unknown.has('type'))
      return [{ kind: 'style', line: element.line, unreadable: true }]
    return isCssStyle(element)
      ? [{ kind: 'style', css: element.text, line: element.line, ...mediaOf(element) }]
      : []
  }
  if (element.name !== 'link') return []
  const href = element.attributes.get('href')?.trim()
  if (!href) return []
  if (isUnclear(element)) return [{ kind: 'link', href, unreadable: true }]
  if (!isStylesheetLink(element)) return []
  const absent = isPossiblyAbsent(element) ? { absent: true as const } : {}
  return [{ kind: 'link', href, ...mediaOf(element), ...absent }]
}

/**
 * The stylesheets of `elements` the browser reads, in their order.
 */
export function pageStyles(elements: readonly HtmlElement[]): PageStyle[] {
  return elements.flatMap((element) => styleOf(element))
}
