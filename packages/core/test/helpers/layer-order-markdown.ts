/**
 * Reading a Markdown document for the tests that pin what the docs say: its prose outside fenced
 * blocks, its headings and their anchors, a section, and its sentences. A fact is found by the
 * heading it sits under and the nouns it names, never by a sentence's bytes. Not a test file and
 * registers no tests.
 */
import { fenceAfter, readmeSection } from './astro-readme.ts'

interface MarkdownLine {
  readonly isFenced: boolean
  readonly text: string
}

/**
 * Every line of `markdown` with whether it belongs to a fenced block, the fence lines included.
 */
function linesOf(markdown: string): MarkdownLine[] {
  let open: string | undefined
  return markdown.split('\n').map((text) => {
    const wasOpen = open !== undefined
    open = fenceAfter(open, text)
    return { isFenced: wasOpen || open !== undefined, text }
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
 * The heading lines outside fenced blocks, as written, with where each starts in `markdown`.
 */
export function headingsWithOffsets(markdown: string): { at: number; line: string }[] {
  let at = 0
  const found: { at: number; line: string }[] = []
  for (const line of linesOf(markdown)) {
    if (!line.isFenced && /^#{1,6} /.test(line.text)) found.push({ at, line: line.text })
    at += line.text.length + 1
  }
  return found
}

/**
 * The heading lines outside fenced blocks, as written.
 */
const headingLinesOf = (markdown: string): string[] =>
  headingsWithOffsets(markdown).map((heading) => heading.line)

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
 * The anchors GitHub gives the headings: a heading's slug, and for each later heading with the
 * same slug, the slug with `-1`, `-2` and so on appended.
 */
function anchorsOf(markdown: string): Set<string> {
  const repeats = new Map<string, number>()
  const anchors = new Set<string>()
  for (const line of headingLinesOf(markdown)) {
    const slug = slugOf(line)
    const count = repeats.get(slug) ?? 0
    anchors.add(count === 0 ? slug : `${slug}-${count}`)
    repeats.set(slug, count + 1)
  }
  return anchors
}

/**
 * Every in-page link target (`](#anchor)`) outside fenced blocks that no heading has the anchor of.
 */
export function brokenAnchors(markdown: string): string[] {
  const anchors = anchorsOf(markdown)
  return proseOf(markdown)
    .matchAll(/\]\(#([^)\s]+)\)/g)
    .map((match) => match[1]!)
    .filter((anchor) => !anchors.has(anchor))
    .toArray()
}

/**
 * The section a heading opens, or the empty string when the document has no such heading. A line
 * inside a fenced block is not a heading, whatever it reads.
 */
export function sectionOrEmpty(heading: string, markdown: string): string {
  const lines = linesOf(markdown)
  const start = lines.findIndex((line) => !line.isFenced && line.text === heading)
  if (start === -1) return ''
  const fromHeading = lines.slice(start).map((line) => line.text)
  return readmeSection(heading, fromHeading.join('\n'))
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

/**
 * Whether one sentence of `text` names the `nouns` in the order given, each after the one before.
 */
export function hasSentenceInOrder(text: string, ...nouns: string[]): boolean {
  return sentencesOf(text).some((sentence) => {
    let from = 0
    return nouns.every((noun) => {
      const at = sentence.indexOf(noun, from)
      from = at + noun.length
      return at !== -1
    })
  })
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

const STATEMENT = /order statement|`@navecss\/core\/layers`/g
const ABOVE = /\b(?:above|before|ahead of)\b/g
const IMPORT = /`@import`/g
// Words that undo the suggestion when they sit in the clause of the order statement, before it or
// between it and the position.
const NEGATED_BEFORE = /\b(?:not(?!\s+only\b)|never|nor|no|nothing|cannot)\b|n['’]t/
// Words straight after the `@import`: "does not help", "doesn't help", "is no help", "has no effect",
// "does nothing", "cannot", "never".
const NEGATED_AFTER =
  /^\s+(?:(?:does|do|did|will|would|can|could|is|are|has|have)\s+)?(?:not|never|no\s+(?:help|effect|use|benefit)|nothing|cannot)\b|^\s+\w+n['’]t\b/
const CLAUSE_BREAKS = [',', ';', ' so ']

/**
 * The part of `text` after its last clause break: the clause the end of `text` belongs to.
 */
function lastClause(text: string): string {
  const starts = CLAUSE_BREAKS.map((mark) => {
    const at = text.lastIndexOf(mark)
    return at === -1 ? 0 : at + mark.length
  })
  return text.slice(Math.max(...starts))
}

/**
 * Where `pattern` (global) first matches in `text` at or after `from`, as the match and its end.
 */
function findFrom(
  pattern: RegExp,
  text: string,
  from: number,
): { at: number; end: number } | undefined {
  pattern.lastIndex = from
  const match = pattern.exec(text)
  return match === null ? undefined : { at: match.index, end: match.index + match[0].length }
}

/**
 * Whether `sentence` tells the reader to put the order statement, or the layers entry, above an
 * `@import`: the three in that order, whatever verb leads to them, and nothing before, between or
 * straight after them saying it does not help. Only the clause that holds the order statement is
 * read before it, so a "does not" in an earlier clause leaves the instruction standing. Each is
 * looked for after the one before, so a long sentence is read once.
 */
function isStatementAboveImport(sentence: string): boolean {
  const statement = findFrom(STATEMENT, sentence, 0)
  const above = statement && findFrom(ABOVE, sentence, statement.end)
  const imported = above && findFrom(IMPORT, sentence, above.end)
  if (!statement || !above || !imported) return false
  const before = lastClause(sentence.slice(0, statement.at))
  const between = sentence.slice(statement.end, above.at)
  return (
    !NEGATED_BEFORE.test(before) &&
    !NEGATED_BEFORE.test(between) &&
    !NEGATED_AFTER.test(sentence.slice(imported.end))
  )
}

/**
 * The sentences of `text` that suggest writing the order statement, or the layers entry, above an
 * `@import`.
 */
export function statementAboveImportSentences(text: string): string[] {
  return sentencesOf(text).filter((sentence) => isStatementAboveImport(sentence))
}
