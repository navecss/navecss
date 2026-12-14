/**
 * Where a page's markup sits inside `<svg>` or `<math>`, read as the browser's tree builder reads it.
 * Inside them a start tag opens an element of the same kind, not an HTML one, so a `<link>` or a
 * `<base>` there is neither a stylesheet nor the page's base. The places where HTML resumes inside
 * them are their integration points: SVG's `<foreignObject>`, `<desc>` and `<title>`; MathML's
 * `<mi>`, `<mo>`, `<mn>`, `<ms>` and `<mtext>` (for any start tag but `<mglyph>` and `<malignmark>`);
 * and an `<annotation-xml>` whose `encoding` is HTML. A start tag the browser reads as leaving
 * foreign content (`<p>`, `<div>`, `<font>` with `color`, `face` or `size`, and the others its list
 * names) closes the foreign elements up to the nearest integration point. The HTML elements inside
 * an integration point are followed by their own start and end tags only, not by those the browser
 * implies. The HTML elements outside foreign content are not followed at all, so an end tag inside
 * it that closes none of the elements open there may close one of them, and the foreign content
 * with it: from there until the foreign content ends, the reader cannot tell whether it has. Nor,
 * from an `<annotation-xml>` whose `encoding` holds a character reference the reader does not
 * decode, can it tell whether what follows is HTML.
 */

/**
 * The tag a frame is opened or closed by: its lowercased name, whether it ends in `/>`, its
 * attributes by lowercased name, and the names of those whose value holds a reference not decoded.
 */
export interface ForeignTag {
  readonly name: string
  readonly isSelfClosing: boolean
  readonly attributes: ReadonlyMap<string, string>
  readonly unknown: ReadonlySet<string>
}

/**
 * An element open inside `<svg>` or `<math>`: its lowercased name, its kind, and for an
 * integration point, which start tags inside it are read as HTML.
 */
interface Frame {
  readonly name: string
  readonly space: 'html' | 'math' | 'svg'
  readonly point?: 'html' | 'text'
  /**
   * For an HTML element, the index of the foreign element its run of HTML elements opens in.
   */
  readonly floor?: number
}

/**
 * The elements open from the outermost `<svg>` or `<math>`, innermost last, empty outside them;
 * with the indexes of the open elements by kind and name, and of the open HTML elements, so that an
 * end tag finds what it closes without walking the open elements.
 */
export interface Frames {
  readonly open: Frame[]
  readonly named: Map<string, number[]>
  readonly html: number[]
  /**
   * Whether the reader cannot tell that the markup is still foreign: an end tag that closed none of
   * the open elements may have ended the foreign content, or an `<annotation-xml>` it cannot read
   * the `encoding` of may hold HTML.
   */
  isUnsure: boolean
}

/**
 * The frames of a page before its first `<svg>` or `<math>`.
 */
export const newFrames = (): Frames => ({ open: [], named: new Map(), html: [], isUnsure: false })

const SVG_POINTS = new Set(['desc', 'foreignobject', 'title'])
const TEXT_POINTS = new Set(['mi', 'mn', 'mo', 'ms', 'mtext'])
const HTML_ENCODINGS = new Set(['application/xhtml+xml', 'text/html'])

const BREAKOUT = new Set([
  'b',
  'big',
  'blockquote',
  'body',
  'br',
  'center',
  'code',
  'dd',
  'div',
  'dl',
  'dt',
  'em',
  'embed',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'head',
  'hr',
  'i',
  'img',
  'li',
  'listing',
  'menu',
  'meta',
  'nobr',
  'ol',
  'p',
  'pre',
  'ruby',
  's',
  'small',
  'span',
  'strike',
  'strong',
  'sub',
  'sup',
  'table',
  'tt',
  'u',
  'ul',
  'var',
])

/**
 * The HTML elements that have no content and no end tag.
 */
const VOID = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'source',
  'track',
  'wbr',
])

/**
 * The key an element is indexed by: HTML or foreign, and its name.
 */
const keyOf = (space: Frame['space'], name: string): string =>
  `${space === 'html' ? 'html' : 'foreign'} ${name}`

/**
 * The index of the innermost open element of `space`'s kind named `name`, or -1.
 */
const lastOf = (frames: Frames, space: Frame['space'], name: string): number =>
  frames.named.get(keyOf(space, name))?.at(-1) ?? -1

/**
 * Opens `frame` inside the innermost open element.
 */
function push(frames: Frames, frame: Frame): void {
  const key = keyOf(frame.space, frame.name)
  const indexes = frames.named.get(key) ?? []
  frames.named.set(key, indexes)
  indexes.push(frames.open.length)
  if (frame.space === 'html') frames.html.push(frames.open.length)
  frames.open.push(frame)
}

/**
 * Closes the open element at `at` and every element inside it.
 */
function popTo(frames: Frames, at: number): void {
  while (frames.open.length > at) {
    const frame = frames.open.pop()!
    frames.named.get(keyOf(frame.space, frame.name))!.pop()
    if (frame.space === 'html') frames.html.pop()
  }
  if (frames.open.length === 0) frames.isUnsure = false
}

/**
 * Whether the markup is foreign where `frames` stand: inside `<svg>` or `<math>`, and not inside an
 * HTML element there.
 */
export function isInForeign(frames: Frames): boolean {
  const top = frames.open.at(-1)
  return top !== undefined && top.space !== 'html'
}

/**
 * The frame a foreign start tag opens inside the element of kind `space`.
 */
function foreignFrame(tag: ForeignTag, space: 'math' | 'svg'): Frame {
  const { name } = tag
  if (space === 'svg')
    return SVG_POINTS.has(name) ? { name, space, point: 'html' } : { name, space }
  if (TEXT_POINTS.has(name)) return { name, space, point: 'text' }
  const encoding = tag.attributes.get('encoding')?.toLowerCase() ?? ''
  const isHtml = name === 'annotation-xml' && HTML_ENCODINGS.has(encoding)
  return isHtml ? { name, space, point: 'html' } : { name, space }
}

/**
 * Whether the browser reads a start tag inside `top` by the rules for HTML.
 */
function isHtmlPlace(top: Frame | undefined, tag: ForeignTag): boolean {
  if (top === undefined || top.space === 'html' || top.point === 'html') return true
  if (top.point === 'text') return tag.name !== 'mglyph' && tag.name !== 'malignmark'
  return top.name === 'annotation-xml' && tag.name === 'svg'
}

/**
 * Whether a start tag leaves foreign content.
 */
function isBreakout(tag: ForeignTag): boolean {
  if (tag.name !== 'font') return BREAKOUT.has(tag.name)
  return ['color', 'face', 'size'].some((name) => tag.attributes.has(name))
}

/**
 * Closes the foreign elements up to the nearest HTML element or integration point.
 */
function breakOut(frames: Frames): void {
  while (isInForeign(frames) && frames.open.at(-1)!.point === undefined)
    popTo(frames, frames.open.length - 1)
}

/**
 * By which rules the browser reads the start tag `tag`: as HTML or as foreign. First closes the
 * foreign elements a tag that leaves foreign content closes.
 */
export function readStart(frames: Frames, tag: ForeignTag): 'foreign' | 'html' {
  if (isHtmlPlace(frames.open.at(-1), tag)) return 'html'
  if (!isBreakout(tag)) return 'foreign'
  breakOut(frames)
  return 'html'
}

/**
 * Opens the element of a start tag read as HTML: an `<svg>` or a `<math>`, or inside one, an HTML
 * element that has content.
 */
export function openHtml(frames: Frames, tag: ForeignTag): void {
  const top = frames.open.at(-1)
  if (tag.name === 'svg' || tag.name === 'math') {
    if (!tag.isSelfClosing) push(frames, { name: tag.name, space: tag.name })
  } else if (top !== undefined && !VOID.has(tag.name)) {
    const floor = top.space === 'html' ? top.floor! : frames.open.length - 1
    push(frames, { name: tag.name, space: 'html', floor })
  }
}

/**
 * Opens the element of a start tag read as foreign, unless it ends in `/>`.
 */
export function openForeign(frames: Frames, tag: ForeignTag): void {
  if (tag.isSelfClosing) return
  const space = frames.open.at(-1)!.space === 'math' ? 'math' : 'svg'
  push(frames, foreignFrame(tag, space))
  if (space === 'math' && tag.name === 'annotation-xml' && tag.unknown.has('encoding'))
    frames.isUnsure = true
}

/**
 * Closes the innermost HTML element named `name` in the innermost run of HTML elements; nothing
 * when none there is named so.
 */
function closeHtml(frames: Frames, name: string): void {
  const innermost = frames.html.at(-1)
  if (innermost === undefined) return
  const at = lastOf(frames, 'html', name)
  if (at > frames.open[innermost]!.floor!) popTo(frames, at)
}

/**
 * Closes what an end tag named `name` closes: the innermost open element of that name, unless an
 * HTML element stands between.
 */
export function closeTag(frames: Frames, name: string): void {
  const top = frames.open.at(-1)
  if (top === undefined) return
  if (top.space === 'html') return closeHtml(frames, name)
  if (name === 'br' || name === 'p') {
    breakOut(frames)
    if (frames.open.at(-1)?.space === 'html') closeHtml(frames, name)
    return
  }
  const at = lastOf(frames, 'svg', name)
  const html = frames.html.at(-1) ?? -1
  if (at > html) popTo(frames, at)
  else if (html === -1) frames.isUnsure = true
  else closeHtml(frames, name)
}
