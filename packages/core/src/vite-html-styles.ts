/**
 * The stylesheets an HTML page loads, in document order: each `<style>` and each `<link>` the
 * browser reads as a stylesheet, wherever in the page it sits. A comment, the text of an element
 * the browser does not parse as markup (`<script>`, `<noscript>` and the like), and the content of
 * a `<template>`, which the browser parses into an inert fragment that applies no style, hold no
 * element. A `<link>` is read when its `rel` names `stylesheet` without
 * `alternate`, or `preload` with `as="style"`, which a page turns into a stylesheet where it sits.
 */

export interface HtmlElement {
  readonly name: 'link' | 'style'
  /**
   * The element's attributes by lowercased name, the first of a repeated one kept.
   */
  readonly attributes: ReadonlyMap<string, string>
  /**
   * The text of a `<style>`; `''` for a `<link>`.
   */
  readonly text: string
  /**
   * The line its start tag opens on, from 1.
   */
  readonly line: number
}

/**
 * One stylesheet of a page: a link to one, or an inline style with the line it opens on. `media`
 * is the element's `media` value, when it has a non-empty one.
 */
export type PageStyle =
  | { readonly href: string; readonly kind: 'link'; readonly media?: string }
  | { readonly css: string; readonly kind: 'style'; readonly line: number; readonly media?: string }

/**
 * Elements whose content is text, not markup, up to their own end tag; and `<template>`, whose
 * content applies no style, up to the end tag that closes it.
 */
const RAW_TEXT = new Set([
  'iframe',
  'noembed',
  'noframes',
  'noscript',
  'script',
  'style',
  'template',
  'textarea',
  'title',
  'xmp',
])

const TAG_NAME = /<(\/?)([a-z][\w:-]*)/iy
const ATTRIBUTE = /[\s/]*([^\s"'/=>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*)))?/y
const TAG_END = /[\s/]*>/y

interface Tag {
  readonly name: string
  readonly isClosing: boolean
  readonly attributes: Map<string, string>
  /**
   * The index after the tag's `>`.
   */
  readonly end: number
}

/**
 * The attributes from `at` to the end of a start tag, and the index after its `>`.
 */
function readAttributes(
  html: string,
  at: number,
): { attributes: Map<string, string>; end: number } {
  const attributes = new Map<string, string>()
  let index = at
  for (;;) {
    TAG_END.lastIndex = index
    if (TAG_END.test(html)) return { attributes, end: TAG_END.lastIndex }
    ATTRIBUTE.lastIndex = index
    const match = ATTRIBUTE.exec(html)
    if (match === null) {
      // A stray quote or the like: the browser drops it, and so does this reader.
      if (index >= html.length) return { attributes, end: html.length }
      index += 1
      continue
    }
    const name = match[1]!.toLowerCase()
    if (!attributes.has(name)) attributes.set(name, match[2] ?? match[3] ?? match[4] ?? '')
    index = ATTRIBUTE.lastIndex
  }
}

/**
 * The tag that opens at `at`, or `undefined` when the `<` there opens none.
 */
function readTag(html: string, at: number): Tag | undefined {
  TAG_NAME.lastIndex = at
  const match = TAG_NAME.exec(html)
  if (match === null) return undefined
  const { attributes, end } = readAttributes(html, TAG_NAME.lastIndex)
  return { name: match[2]!.toLowerCase(), isClosing: match[1] === '/', attributes, end }
}

/**
 * The index of the end tag of the raw text element `name` from `at`, or the end of the text. A
 * `<template>` nested in one is counted, so the end tag found is the one that closes it.
 */
function rawTextEnd(html: string, name: string, at: number): number {
  const tag = new RegExp(String.raw`<(/?)${name}[\s/>]`, 'ig')
  tag.lastIndex = at
  let depth = 1
  for (let match = tag.exec(html); match !== null; match = tag.exec(html)) {
    if (match[1] === '/') depth -= 1
    else if (name === 'template') depth += 1
    if (depth === 0) return match.index
  }
  return html.length
}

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
 * Where the markup from `at` resumes after a comment that opens there. `<!-->` and `<!--->` end
 * at their own `>`, as the browser's tokenizer ends them.
 */
function afterComment(html: string, at: number): number {
  if (html[at + 4] === '>') return at + 5
  if (html.startsWith('->', at + 4)) return at + 6
  const close = html.indexOf('-->', at + 4)
  return close === -1 ? html.length : close + 3
}

/**
 * What opens at `at`: the element a start tag opens, if it is a `<style>` or a `<link>`, and the
 * index where the markup resumes, past a comment, a tag, and the text of a raw text element.
 */
function readAt(html: string, at: number): { element?: Omit<HtmlElement, 'line'>; next: number } {
  if (html.startsWith('<!--', at)) return { next: afterComment(html, at) }
  const tag = readTag(html, at)
  if (tag === undefined || tag.isClosing) return { next: tag?.end ?? at + 1 }
  const close = RAW_TEXT.has(tag.name) ? rawTextEnd(html, tag.name, tag.end) : tag.end
  if (tag.name !== 'style' && tag.name !== 'link') return { next: close }
  return {
    element: { name: tag.name, attributes: tag.attributes, text: html.slice(tag.end, close) },
    next: close,
  }
}

/**
 * Every `<style>` and `<link>` element of `html`, in document order.
 */
export function htmlElements(html: string): HtmlElement[] {
  const found: HtmlElement[] = []
  const lineAt = lineCounter(html)
  for (let at = html.indexOf('<'); at !== -1;) {
    const { element, next } = readAt(html, at)
    if (element !== undefined) found.push({ ...element, line: lineAt(at) })
    at = html.indexOf('<', next)
  }
  return found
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
  return rel.has('preload') && element.attributes.get('as')?.trim().toLowerCase() === 'style'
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
  const href = element.attributes.get('href')?.trim()
  return href && isStylesheetLink(element) ? [{ kind: 'link', href, ...mediaOf(element) }] : []
}

/**
 * The stylesheets of `elements` the browser reads, in their order.
 */
export function pageStyles(elements: readonly HtmlElement[]): PageStyle[] {
  return elements.flatMap((element) => styleOf(element))
}
