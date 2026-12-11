/**
 * Reading a Markdown document for the tests that pin what the docs say: its prose outside fenced
 * blocks, its headings and their anchors, a section, and its sentences. A fact is found by the
 * heading it sits under and the nouns it names, never by a sentence's bytes. Not a test file and
 * registers no tests.
 */
import { readmeSection } from './astro-readme.ts'

interface MarkdownLine {
  readonly isFenced: boolean
  readonly text: string
}

/**
 * Every line of `markdown` with whether it belongs to a fenced block, the fence lines included.
 */
function linesOf(markdown: string): MarkdownLine[] {
  let isFenced = false
  return markdown.split('\n').map((text) => {
    if (/^ {0,3}(`{3,}|~{3,})/.test(text)) {
      isFenced = !isFenced
      return { isFenced: true, text }
    }
    return { isFenced, text }
  })
}

/**
 * The text outside every fenced block.
 */
function proseOf(markdown: string): string {
  return linesOf(markdown)
    .filter((line) => !line.isFenced)
    .map((line) => line.text)
    .join('\n')
}

/**
 * The heading lines outside fenced blocks, as written.
 */
function headingLinesOf(markdown: string): string[] {
  return linesOf(markdown)
    .filter((line) => !line.isFenced && /^#{1,6} /.test(line.text))
    .map((line) => line.text)
}

/**
 * GitHub's anchor for a heading line: its text in lower case, punctuation removed, spaces as hyphens.
 */
function slugOf(headingLine: string): string {
  return headingLine
    .replace(/^#{1,6} /, '')
    .toLowerCase()
    .replaceAll(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replaceAll(/\s/gu, '-')
}

/**
 * How many headings of `markdown` have the anchor `slug`.
 */
export function headingsWithSlug(markdown: string, slug: string): number {
  return headingLinesOf(markdown).filter((line) => slugOf(line) === slug).length
}

/**
 * Every in-page link target (`](#anchor)`) outside fenced blocks that no heading has the anchor of.
 */
export function brokenAnchors(markdown: string): string[] {
  const slugs = new Set(headingLinesOf(markdown).map((line) => slugOf(line)))
  return proseOf(markdown)
    .matchAll(/\]\(#([^)\s]+)\)/g)
    .map((match) => match[1]!)
    .filter((anchor) => !slugs.has(anchor))
    .toArray()
}

/**
 * The section a heading opens, or the empty string when the document has no such heading.
 */
export function sectionOrEmpty(heading: string, markdown: string): string {
  return markdown.split('\n').includes(heading) ? readmeSection(heading, markdown) : ''
}

/**
 * The sentences of `text` outside fenced blocks, whitespace folded and lower case, split at a
 * period, colon or semicolon that ends a clause.
 */
function sentencesOf(text: string): string[] {
  return proseOf(text)
    .replaceAll(/\s+/g, ' ')
    .toLowerCase()
    .split(/[.:;](?=\s|$)/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence !== '')
}

/**
 * Whether one sentence of `text` names every one of `nouns`.
 */
export function hasSentence(text: string, ...nouns: string[]): boolean {
  return sentencesOf(text).some((sentence) => nouns.every((noun) => sentence.includes(noun)))
}

const NEGATED = /\b(not|never|nor)\b/

/**
 * The sentences of `text` that tell the reader to put the order statement in an inline or
 * `precedence` `<style>` on the App Router: they name all three and nothing in them says not to.
 */
export function inlineOnAppRouterSentences(text: string): string[] {
  return sentencesOf(text).filter(
    (sentence) =>
      sentence.includes('app router') &&
      sentence.includes('`<style>`') &&
      (sentence.includes('inline') || sentence.includes('precedence')) &&
      !NEGATED.test(sentence),
  )
}

const WRITTEN_ABOVE_IMPORT =
  /\b(write|writing|put|putting|place|placing|keep|add)\b.*(order statement|`@navecss\/core\/layers`).*\b(above|before|ahead of)\b.*`@import`/

/**
 * The sentences of `text` that suggest writing the order statement, or the layers entry, above an
 * `@import`: they say so and nothing in them says it does not help.
 */
export function statementAboveImportSentences(text: string): string[] {
  return sentencesOf(text).filter(
    (sentence) => WRITTEN_ABOVE_IMPORT.test(sentence) && !NEGATED.test(sentence),
  )
}
