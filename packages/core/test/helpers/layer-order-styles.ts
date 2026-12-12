/**
 * Finding the `<style>` elements of a Markdown document, in a fence or inline, for the tests that
 * pin the Next.js recipe. Not a test file and registers no tests.
 */

export interface StyleElement {
  readonly attributes: string
  readonly body?: string
  readonly index: number
  readonly text: string
}

/**
 * Where `pattern` (global) matches in `text`, in order.
 */
const positionsOf = (pattern: RegExp, text: string): number[] =>
  text
    .matchAll(pattern)
    .map((match) => match.index)
    .toArray()

/**
 * The first of the ascending `positions` at or after `from`, by bisection, or `Infinity`.
 */
function firstFrom(positions: readonly number[], from: number): number {
  let low = 0
  let high = positions.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (positions[middle]! < from) low = middle + 1
    else high = middle
  }
  return positions[low] ?? Infinity
}

const STYLE_OPEN = /<style\b/y

/**
 * Whether another `<style` opens at `at`.
 */
function isStyleOpenAt(markdown: string, at: number): boolean {
  STYLE_OPEN.lastIndex = at
  return STYLE_OPEN.test(markdown)
}

/**
 * Where the start tag that begins at `from` ends: the first `>` outside a quoted attribute value,
 * or `Infinity` when another `<style` opens first outside a quote, or the text ends. A `<style`
 * inside a quoted value does not end the search.
 */
function startTagEnd(markdown: string, from: number): number {
  let quote: string | undefined
  for (let at = from; at < markdown.length; at++) {
    const char = markdown[at]!
    if (quote !== undefined) {
      if (char === quote) quote = undefined
    } else if (char === '"' || char === "'") quote = char
    else if (char === '>') return at
    else if (char === '<' && isStyleOpenAt(markdown, at)) return Infinity
  }
  return Infinity
}

interface StartTag {
  readonly attributes: string
  readonly end: number
  readonly open: number
}

/**
 * The `<style ...>` start tags of `markdown` that end with a `>` of their own.
 */
function startTagsIn(markdown: string): StartTag[] {
  return positionsOf(/<style\b/g, markdown).flatMap((open) => {
    const end = startTagEnd(markdown, open + '<style'.length)
    if (end === Infinity) return []
    return [{ attributes: markdown.slice(open + '<style'.length, end), end, open }]
  })
}

/**
 * The `<style ...>` elements of `markdown` with a closing tag. A `<style>` named in prose never
 * closes: the body may not run past another `<style`. A tag that ends in `/>` is self-closing and
 * has no body. A `>` inside a quoted attribute value does not end the tag, and neither does a
 * `<style` inside one. Each position is looked up once in a sorted list, so the cost grows in
 * line with the text however many unclosed tags it repeats.
 */
export function closedStylesIn(markdown: string): StyleElement[] {
  const opens = positionsOf(/<style\b/g, markdown)
  const closes = positionsOf(/<\/style>/g, markdown)
  const found: StyleElement[] = []
  for (const { attributes, end, open } of startTagsIn(markdown)) {
    const close = firstFrom(closes, end + 1)
    if (close === Infinity || attributes.endsWith('/')) continue
    if (firstFrom(opens, end + 1) < close) continue
    found.push({
      attributes,
      body: markdown.slice(end + 1, close),
      index: open,
      text: markdown.slice(open, close + '</style>'.length),
    })
  }
  return found
}

/**
 * The self-closing `<style ... />` elements of `markdown`: a start tag that ends in `/>` at its
 * own end, never in a body. One holds its statement in an attribute.
 */
export const selfClosingStylesIn = (markdown: string): StyleElement[] =>
  startTagsIn(markdown)
    .filter(({ attributes }) => attributes.endsWith('/'))
    .map(({ attributes, end, open }) => ({
      attributes,
      index: open,
      text: markdown.slice(open, end + 1),
    }))
