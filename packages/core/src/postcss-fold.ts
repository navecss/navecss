/**
 * The fold, for the PostCSS adapter: under `'error'`,
 * every diagnostic in one stylesheet becomes one thrown report instead of
 * one throw per directive. Split out of `postcss.ts` to keep that file
 * under the project's file-length lint.
 */
import type { AtRule as PostCSSAtRule } from 'postcss'

import { foldLocated, type LocatedText, PROCESSED_BECAUSE } from './directive/fold.ts'

export interface FoldEntry {
  readonly atRule: PostCSSAtRule
  readonly text: string
  readonly index: number | undefined
}

/**
 * `entry`'s own position, the same way `OnceExit` positions the throw
 * itself — except when `entry.atRule` has no `source` at all (an at-rule
 * an earlier plugin appended programmatically, never parsed), where
 * `positionBy` itself throws (it reads `this.source.input`). There is no
 * real position to report then, so `fallbackLine` — the entry's own index,
 * passed in by the caller — stands in: enough to sort without crashing,
 * and to keep a sourceless entry's relative order stable against the rest.
 */
function positionOf(entry: FoldEntry, fallbackLine: number): { column: number; line: number } {
  if (!entry.atRule.source) return { column: 0, line: fallbackLine }
  return entry.atRule.positionBy(entry.index === undefined ? {} : { index: entry.index })
}

/**
 * `entries`, in source order (line, then column): `fold.push()` happens in
 * whatever order the diagnostics were produced in, which is not always
 * source order — a directive with more than one problem in its own prelude
 * can otherwise report a LATER one as "the first problem" (AC-16 says the
 * fold covers every directive, not that it covers them in the order they
 * happened to be visited).
 */
export function sortFoldBySourceOrder(entries: readonly FoldEntry[]): FoldEntry[] {
  return entries
    .map((entry, originalIndex) => ({ entry, originalIndex }))
    .toSorted((a, b) => {
      const pa = positionOf(a.entry, a.originalIndex)
      const pb = positionOf(b.entry, b.originalIndex)
      return pa.line - pb.line || pa.column - pb.column
    })
    .map(({ entry }) => entry)
}

/**
 * `origin()` of `input` at `position`: where PostCSS itself places a thrown error, through the
 * previous source map. `undefined` when the map leads to a source index it does not list, where
 * `origin()` throws instead of answering.
 */
function originOf(
  input: NonNullable<PostCSSAtRule['source']>['input'],
  position: { column: number; line: number },
): ReturnType<typeof input.origin> | undefined {
  try {
    return input.origin(position.line, position.column)
  } catch {
    return undefined
  }
}

/**
 * `entry`'s text placed the way PostCSS places the thrown report's own frame: mapped back through
 * the previous source map when it reaches the position, and otherwise at the processed position,
 * in the file PostCSS names for it, with the reason. An entry with no source (an at-rule an earlier
 * plugin added, which carries no `source`) has no position: it is placed in `<css input>`, the name
 * PostCSS gives such a node, and marked as having none.
 */
function placed(entry: FoldEntry, fallbackLine: number): LocatedText {
  const position = positionOf(entry, fallbackLine)
  const input = entry.atRule.source?.input
  if (input === undefined) {
    return { text: entry.text, ...position, file: '<css input>', unpositioned: true }
  }
  const processed = { text: entry.text, ...position, file: input.file ?? '<css input>' }
  if (input.map === undefined) return { ...processed, processedBecause: PROCESSED_BECAUSE.noMap }
  const origin = originOf(input, position)
  if (origin === undefined) return { ...processed, processedBecause: PROCESSED_BECAUSE.noFile }
  if (origin === false) return { ...processed, processedBecause: PROCESSED_BECAUSE.notCovered }
  return {
    text: entry.text,
    line: origin.line,
    column: origin.column,
    file: origin.file ?? origin.url,
    processedBecause: undefined,
  }
}

/**
 * The fold's report for `entries` (already in source order): the shared layout, each entry placed
 * where PostCSS would place it.
 */
export function foldMessage(entries: readonly FoldEntry[]): string {
  return foldLocated(entries.map((entry, i) => placed(entry, i)))
}
