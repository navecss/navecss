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

/**
 * Where the start tag that begins at `from` ends: the first `>` outside a quoted attribute value,
 * looked for no further than `limit`, or `Infinity`.
 */
function startTagEnd(markdown: string, from: number, limit: number): number {
  let quote: string | undefined
  for (let at = from; at < limit; at++) {
    const char = markdown[at]!
    if (quote !== undefined) {
      if (char === quote) quote = undefined
    } else if (char === '"' || char === "'") quote = char
    else if (char === '>') return at
  }
  return Infinity
}

/**
 * The `<style ...>` elements of `markdown` with a closing tag. A `<style>` named in prose never
 * closes: the body may not run past another `<style`. A tag that ends in `/>` is self-closing and
 * has no body. A `>` inside a quoted attribute value does not end the tag. Each position is looked up once in a sorted list, so the cost grows in line with the
 * text however many unclosed tags it repeats.
 */
export function closedStylesIn(markdown: string): StyleElement[] {
  const opens = positionsOf(/<style\b/g, markdown)
  const closes = positionsOf(/<\/style>/g, markdown)
  const found: StyleElement[] = []
  for (const [position, open] of opens.entries()) {
    const end = startTagEnd(
      markdown,
      open + '<style'.length,
      opens[position + 1] ?? markdown.length,
    )
    const attributes = markdown.slice(open + '<style'.length, end)
    const close = firstFrom(closes, end + 1)
    if (end === Infinity || close === Infinity || attributes.endsWith('/')) continue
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
 * The self-closing `<style ... />` elements of `markdown`. One holds its statement in an attribute,
 * so nothing in it may open a tag.
 */
export const selfClosingStylesIn = (markdown: string): StyleElement[] =>
  markdown
    .matchAll(/<style\b([^<]*?)\/>/g)
    .map((match) => ({ attributes: match[1]!, index: match.index, text: match[0] }))
    .toArray()
