/**
 * An HTML page's markup read as the browser's tokenizer reads it, for the few elements the layer
 * order check needs. A tag name runs to a tab, a line break, a form feed, a space, `/` or `>`. An
 * attribute's value is read with its character references decoded (`vite-html-references.ts`). A
 * comment ends at `-->` or `--!>` (`<!-->` and `<!--->` at their own `>`); a `<!` or `<?` that
 * opens no comment, and a `</` not followed by a letter, open a bogus comment that ends at the next
 * `>`. The text of an element the browser does not parse as markup (`<script>`, read as
 * `vite-html-script.ts` reads it, `<noscript>` and the like) and the content of a `<template>` hold
 * no element, and nothing after `<plaintext>` is markup. Inside `<svg>` or `<math>`, read as
 * `vite-html-foreign.ts` reads them, those elements are markup again, a `<link>` or a `<base>` is
 * not an HTML element, a CDATA section is text, and a `<style>` holds the text inside its CDATA
 * sections.
 */
import {
  closeTag,
  type Frames,
  isInForeign,
  newFrames,
  openForeign,
  openHtml,
  readStart,
} from './vite-html-foreign.ts'
import { decodeValue } from './vite-html-references.ts'
import { scriptEnd } from './vite-html-script.ts'

export interface MarkupElement {
  readonly name: string
  /**
   * The element's attributes by lowercased name, the first of a repeated one kept.
   */
  readonly attributes: ReadonlyMap<string, string>
  /**
   * The names of its attributes whose value holds a character reference this reader does not
   * decode.
   */
  readonly unknown: ReadonlySet<string>
  /**
   * The element's text, for one whose content is text; `''` otherwise.
   */
  readonly text: string
  /**
   * The index its start tag opens at.
   */
  readonly at: number
  /**
   * Marks an element read as foreign where the reader cannot tell whether the foreign content had
   * already ended, or whether an `<annotation-xml>` around it holds HTML, so that it may be an HTML
   * one.
   */
  readonly isUnsure?: true
}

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

const TAG_NAME = /<(\/?)([a-z][^\t\n\f\r />]*)/iy
const SEPARATORS = /[\s/]*/y
const ATTRIBUTE = /([^\s/>][^\s/=>]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*)))?/y

interface Tag {
  readonly name: string
  readonly isClosing: boolean
  readonly isSelfClosing: boolean
  readonly attributes: Map<string, string>
  readonly unknown: Set<string>
  /**
   * The index after the tag's `>`.
   */
  readonly end: number
}

/**
 * A start tag's attributes, decoded, with the names of those holding a reference not decoded.
 */
interface Attributes {
  readonly attributes: Map<string, string>
  readonly unknown: Set<string>
}

/**
 * Keeps the attribute `match` read, unless one of its name came first.
 */
function keep(read: Attributes, match: RegExpExecArray): void {
  const name = match[1]!.toLowerCase()
  if (read.attributes.has(name)) return
  const { value, isUnknown } = decodeValue(match[2] ?? match[3] ?? match[4] ?? '')
  read.attributes.set(name, value)
  if (isUnknown) read.unknown.add(name)
}

/**
 * The attributes from `at` to the end of a start tag, and the index after its `>`. Each run of
 * whitespace and `/` between them is read once.
 */
function readAttributes(html: string, at: number): Attributes & { end: number } {
  const read: Attributes = { attributes: new Map(), unknown: new Set() }
  let index = at
  for (;;) {
    SEPARATORS.lastIndex = index
    index += SEPARATORS.exec(html)![0].length
    if (index >= html.length) return { ...read, end: html.length }
    if (html[index] === '>') return { ...read, end: index + 1 }
    // Any character but whitespace, `/` and `>` opens a name here, a quote, `<` or `=` among
    // them, and the browser keeps it as the name's first character: `"rel=x` is an attribute
    // named `"rel`. So a name always matches.
    ATTRIBUTE.lastIndex = index
    keep(read, ATTRIBUTE.exec(html)!)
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
  const { attributes, unknown, end } = readAttributes(html, TAG_NAME.lastIndex)
  return {
    name: match[2]!.toLowerCase(),
    isClosing: match[1] === '/',
    isSelfClosing: html[end - 2] === '/',
    attributes,
    unknown,
    end,
  }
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
 * The index after the `>`, or after `close`, that ends what opens at `at`; the end of the text
 * when nothing ends it.
 */
function endOf(html: string, at: number, close: string): number {
  const end = html.indexOf(close, at)
  return end === -1 ? html.length : end + close.length
}

/**
 * Where the markup resumes after a comment that opens at `at`.
 */
function commentEnd(html: string, at: number): number {
  if (html[at + 4] === '>') return at + 5
  if (html.startsWith('->', at + 4)) return at + 6
  for (let close = html.indexOf('>', at + 4); close !== -1; close = html.indexOf('>', close + 1)) {
    const dashes = close - (html[close - 1] === '!' ? 3 : 2)
    if (dashes >= at + 4 && html.startsWith('--', dashes)) return close + 1
  }
  return html.length
}

/**
 * Where the markup resumes when what opens at `at` is not a tag: a comment, a CDATA section in
 * foreign content, a doctype or a bogus comment. `undefined` when a tag may open there.
 */
function skipAt(html: string, at: number, isForeign: boolean): number | undefined {
  if (html.startsWith('<!--', at)) return commentEnd(html, at)
  if (isForeign && html.startsWith('<![CDATA[', at)) return endOf(html, at, ']]>')
  if (html.startsWith('<!', at) || html.startsWith('<?', at)) return endOf(html, at + 1, '>')
  if (html[at + 1] !== '/' || /[a-z]/i.test(html[at + 2] ?? '')) return undefined
  return html[at + 2] === undefined ? at + 1 : endOf(html, at + 2, '>')
}

/**
 * The state of one reading: the elements open inside `<svg>` or `<math>`, and what it found.
 */
interface Scan {
  readonly frames: Frames
  readonly wanted: ReadonlySet<string>
  readonly found: MarkupElement[]
}

/**
 * The element `tag` opens at `at`, with its text.
 */
const elementOf = (tag: Tag, text: string, at: number): MarkupElement => ({
  name: tag.name,
  attributes: tag.attributes,
  unknown: tag.unknown,
  text,
  at,
})

/**
 * Reads a start tag the browser reads as foreign: of the elements wanted, a `<style>` is kept,
 * holding the text of its CDATA sections, and any other only where the reader cannot tell whether
 * the foreign content had ended; no element's content there is text.
 */
function readForeign(html: string, scan: Scan, tag: Tag, at: number): number {
  openForeign(scan.frames, tag)
  if (!scan.wanted.has(tag.name)) return tag.end
  if (tag.name !== 'style') {
    if (scan.frames.isUnsure) scan.found.push({ ...elementOf(tag, '', at), isUnsure: true })
    return tag.end
  }
  if (tag.isSelfClosing) {
    scan.found.push(elementOf(tag, '', at))
    return tag.end
  }
  const close = rawTextEnd(html, 'style', tag.end)
  const text = html.slice(tag.end, close).replaceAll(/<!\[CDATA\[([\s\S]*?)(?:\]\]>|$)/g, '$1')
  scan.found.push(elementOf(tag, text, at))
  return close
}

/**
 * The index where the text of the element `tag` opens ends: the end tag of a raw text element, or
 * the tag's own end for any other.
 */
function textEnd(html: string, tag: Tag): number {
  if (tag.name === 'script') return scriptEnd(html, tag.end)
  return RAW_TEXT.has(tag.name) ? rawTextEnd(html, tag.name, tag.end) : tag.end
}

/**
 * Reads the tag at `at`, and the text of a raw text element it opens; the index where the markup
 * resumes.
 */
function readElement(html: string, scan: Scan, at: number): number {
  const tag = readTag(html, at)
  if (tag === undefined) return at + 1
  if (tag.isClosing) {
    closeTag(scan.frames, tag.name)
    return tag.end
  }
  if (readStart(scan.frames, tag) === 'foreign') return readForeign(html, scan, tag, at)
  openHtml(scan.frames, tag)
  if (tag.name === 'plaintext') return html.length
  const close = textEnd(html, tag)
  if (scan.wanted.has(tag.name)) scan.found.push(elementOf(tag, html.slice(tag.end, close), at))
  return close
}

/**
 * Every element of `html` named in `wanted`, in document order.
 */
export function markupElements(html: string, wanted: ReadonlySet<string>): MarkupElement[] {
  const scan: Scan = { frames: newFrames(), wanted, found: [] }
  for (let at = html.indexOf('<'); at !== -1 && at < html.length;) {
    const next = skipAt(html, at, isInForeign(scan.frames)) ?? readElement(html, scan, at)
    at = html.indexOf('<', next)
  }
  return scan.found
}
