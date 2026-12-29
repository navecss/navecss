/**
 * The fold: under `'error'`, every diagnostic in one stylesheet becomes one report instead of one
 * throw per directive. Shared by every host (PostCSS, Vite) so the layout is the core's own: the
 * host supplies each problem's text and its position in the file it reports against, and prints
 * the result inside its own frame. A host that maps positions through a source map also says where
 * each problem landed, so a further problem placed elsewhere than the first can name its file.
 */

/**
 * Why a position is the processed stylesheet's own rather than mapped back to a source: the host
 * had no source map, the map does not reach the position, or it reaches it in a source it lists
 * as `null` or does not list, which names no file.
 */
export const PROCESSED_BECAUSE = {
  noMap: 'no source map',
  notCovered: 'the source map does not cover it',
  noFile: 'the source map names no file for it',
} as const

export interface LocatedText {
  /**
  One problem's own text: its first line, then (for an unhinted unknown atom) the `Available:` line.
   */
  readonly text: string
  readonly line: number
  readonly column: number
  /**
  The file `line` and `column` are in, spelled as the host spells its frame. Omitted by a host whose problems all sit in the one file it reports against, as written.
   */
  readonly file?: string | undefined
  /**
  Why the position is the processed stylesheet's own (`PROCESSED_BECAUSE`), when it is; `undefined` when it was mapped back.
   */
  readonly processedBecause?: string | undefined
  /**
  Set when the problem has no position at all (its node carries no `source`), so `line` and `column` stand for nothing and are never printed. Such a problem prints as `<file>: <text>`.
   */
  readonly unpositioned?: true | undefined
}

/**
 * The line that says a position is the processed stylesheet's own, and why.
 */
export function processedNote(file: string, reason: string): string {
  return `(position in ${file} as processed; ${reason})`
}

/**
 * `text` with `note` as its last line, or as the one ahead of a closing `Available:` line, which
 * stays last.
 */
export function withNote(text: string, note: string): string {
  const { available, body } = splitAvailable(text)
  return [body, note, ...(available === undefined ? [] : [available])].join('\n')
}

/**
 * `text` split into its body (every line before a closing `Available: ...` line) and that line, when
 * it ends with one. A text's own lines past the first (a multi-line token it quotes) stay in the body.
 */
export function splitAvailable(text: string): { available: string | undefined; body: string } {
  const lines = text.split('\n')
  const last = lines.at(-1)
  if (lines.length > 1 && last?.startsWith('Available: ')) {
    return { body: lines.slice(0, -1).join('\n'), available: last }
  }
  return { body: text, available: undefined }
}

/**
`text` without its leading `@nave: `, which only the first line of a report carries.
 */
export function withoutNavePrefix(text: string): string {
  return text.startsWith('@nave: ') ? text.slice(7) : text
}

/**
 * Whether `entry` sits where `first` does: the same file, and both mapped back or both processed
 * for the same reason. Such an entry reads correctly as a bare `line:column:` under the report's
 * frame.
 */
function isPlacedLike(entry: LocatedText, first: LocatedText): boolean {
  return entry.file === first.file && entry.processedBecause === first.processedBecause
}

/**
 * Whether every further entry sits where the first does, so the report keeps its bare layout and
 * the host may close it with the first problem's note, as one note true of every line.
 */
export function isBareFold(entries: readonly LocatedText[]): boolean {
  const [first, ...rest] = entries
  return first === undefined || rest.every((entry) => isPlacedLike(entry, first))
}

/**
 * `entry`'s processed-position note as a line of its own, when its position is the processed one.
 */
function noteLines(entry: LocatedText): string[] {
  if (entry.processedBecause === undefined || entry.file === undefined) return []
  return [processedNote(entry.file, entry.processedBecause)]
}

/**
 * One further entry, bare: `L:C: <text>`, or `<file>: <text>` when it has no position.
 */
function bareLine(entry: LocatedText, body: string): string {
  if (entry.unpositioned) return `${entry.file}: ${withoutNavePrefix(body)}`
  return `${entry.line}:${entry.column}: ${withoutNavePrefix(body)}`
}

/**
 * One further entry in a report whose problems do not all sit where the first does:
 * `<file>:L:C: <text>`, followed by its own note when its position is the processed one.
 */
function locatedLines(entry: LocatedText, body: string): string[] {
  if (entry.file === undefined) return [bareLine(entry, body)]
  if (entry.unpositioned) return [bareLine(entry, body)]
  return [`${entry.file}:${bareLine(entry, body)}`, ...noteLines(entry)]
}

/**
 * The first problem's own text, then (when there is more than one problem) `N more in this
 * stylesheet:` and one entry per further problem (its own text, `@nave: ` dropped), then
 * `Available:` once, last, if any folded problem lacked a hint. Decided once per report: when every
 * further problem sits where the first does, each is a bare `L:C: <text>` and the host places the
 * first problem's note (`isBareFold`); otherwise every further problem names its file and carries
 * its own note, and the first problem's note sits under its own text, so no bare line is read
 * against another file's. A further problem with no position prints as `<file>: <text>` in either
 * layout, never with coordinates. `entries` must already be in source order and hold at least one
 * problem.
 */
export function foldLocated(entries: readonly LocatedText[]): string {
  const parts = entries.map((entry) => ({ ...splitAvailable(entry.text), entry }))
  const [first, ...rest] = parts as [(typeof parts)[number], ...typeof parts]
  const lines = [first.body]
  const isBare = isBareFold(entries)
  if (!isBare) lines.push(...noteLines(first.entry))
  if (rest.length > 0) {
    lines.push(`${rest.length} more in this stylesheet:`)
    for (const { body, entry } of rest) {
      lines.push(...(isBare ? [bareLine(entry, body)] : locatedLines(entry, body)))
    }
  }
  const available = parts.find((part) => part.available !== undefined)?.available
  if (available) lines.push(available)
  return lines.join('\n')
}
