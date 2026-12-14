/**
 * An HTML page's markup read as the browser's tokenizer reads it, for the few elements the layer
 * order check needs. A comment ends at `-->` or `--!>` (`<!-->` and `<!--->` at their own `>`); a
 * `<!` or `<?` that opens no comment, and a `</` not followed by a letter, open a bogus comment
 * that ends at the next `>`. The text of an element the browser does not parse as markup
 * (`<script>`, with its escaped and double-escaped states, `<noscript>` and the like) and the
 * content of a `<template>` hold no element, and nothing after `<plaintext>` is markup. Inside
 * `<svg>` or `<math>` those elements are markup again, a CDATA section is text, and a `<style>`
 * holds the text inside its CDATA sections.
 */

export interface MarkupElement {
  readonly name: string
  /**
   * The element's attributes by lowercased name, the first of a repeated one kept.
   */
  readonly attributes: ReadonlyMap<string, string>
  /**
   * The element's text, for one whose content is text; `''` otherwise.
   */
  readonly text: string
  /**
   * The index its start tag opens at.
   */
  readonly at: number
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

const FOREIGN = new Set(['math', 'svg'])

const TAG_NAME = /<(\/?)([a-z][\w:-]*)/iy
const ATTRIBUTE = /[\s/]*([^\s"'/=>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]*)))?/y
const TAG_END = /[\s/]*>/y
const SCRIPT_STATES = /<!--|-->|<(\/?)script[\s/>]/giy

interface Tag {
  readonly name: string
  readonly isClosing: boolean
  readonly isSelfClosing: boolean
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
  return {
    name: match[2]!.toLowerCase(),
    isClosing: match[1] === '/',
    isSelfClosing: html[end - 2] === '/',
    attributes,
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
 * The index of the `</script` that ends a script's text from `at`: `<!--` escapes the text, a
 * `<script` inside the escape escapes it twice, where `</script` only undoes the second escape,
 * and `-->` ends either escape.
 */
function scriptEnd(html: string, at: number): number {
  let state: 'data' | 'double' | 'escaped' = 'data'
  for (let index = at; index < html.length; index += 1) {
    SCRIPT_STATES.lastIndex = index
    const match = SCRIPT_STATES.exec(html)
    if (match === null) continue
    const token = match[0].slice(0, 4).toLowerCase()
    if (token === '<!--') state = state === 'data' ? 'escaped' : state
    else if (token === '-->') state = 'data'
    else if (match[1] !== '/') state = state === 'escaped' ? 'double' : state
    else if (state === 'double') state = 'escaped'
    else return index
    index = SCRIPT_STATES.lastIndex - 1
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
  return Math.min(endOf(html, at + 4, '-->'), endOf(html, at + 4, '--!>'))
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
 * The state of one reading: how deep in `<svg>` or `<math>` it is, and what it found.
 */
interface Scan {
  foreign: number
  readonly wanted: ReadonlySet<string>
  readonly found: MarkupElement[]
}

/**
 * Reads a start tag in foreign content: a `<style>` holds the text of its CDATA sections, and no
 * other element's content is text.
 */
function readForeign(html: string, scan: Scan, tag: Tag, at: number): number {
  if (FOREIGN.has(tag.name) && !tag.isSelfClosing) scan.foreign += 1
  if (!scan.wanted.has(tag.name)) return tag.end
  if (tag.name !== 'style' || tag.isSelfClosing) {
    scan.found.push({ name: tag.name, attributes: tag.attributes, text: '', at })
    return tag.end
  }
  const close = rawTextEnd(html, 'style', tag.end)
  const text = html.slice(tag.end, close).replaceAll(/<!\[CDATA\[([\s\S]*?)(?:\]\]>|$)/g, '$1')
  scan.found.push({ name: tag.name, attributes: tag.attributes, text, at })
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
    if (FOREIGN.has(tag.name) && scan.foreign > 0) scan.foreign -= 1
    return tag.end
  }
  if (scan.foreign > 0 || FOREIGN.has(tag.name)) return readForeign(html, scan, tag, at)
  if (tag.name === 'plaintext') return html.length
  const close = textEnd(html, tag)
  if (scan.wanted.has(tag.name)) {
    const text = html.slice(tag.end, close)
    scan.found.push({ name: tag.name, attributes: tag.attributes, text, at })
  }
  return close
}

/**
 * Every element of `html` named in `wanted`, in document order.
 */
export function markupElements(html: string, wanted: ReadonlySet<string>): MarkupElement[] {
  const scan: Scan = { foreign: 0, wanted, found: [] }
  for (let at = html.indexOf('<'); at !== -1 && at < html.length;) {
    const next = skipAt(html, at, scan.foreign > 0) ?? readElement(html, scan, at)
    at = html.indexOf('<', next)
  }
  return scan.found
}
