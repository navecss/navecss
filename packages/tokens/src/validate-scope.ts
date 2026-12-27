/**
 * What `validate`'s report says about the files it read: the line that opens a report over several,
 * and the scope line that ends every report. `validate-report.ts` renders what stands between them.
 */

/**
 * R17 clause 4 / R18: the check's scope, stated in every outcome — one-directional (an
 * extra token in the source is never an error) — and never a claim about the palette.
 */
const SCOPE_STATEMENT =
  'This check is one-directional: it reports every core contract name missing from your ' +
  'source. A token in your source beyond the contract is never an error.'

/**
 * The same scope when several files were read as one.
 */
const SEVERAL_SOURCES_SCOPE_STATEMENT =
  'This check is one-directional: it reports every core contract name that none of these ' +
  'files declares. A token in them beyond the contract is never an error.'

/**
 * The line that names the files a report over several was read from, as they were given; none for
 * one file.
 */
export function openingLines(sources: readonly string[]): string[] {
  if (sources.length < 2) return []
  return [`Names were read from ${sources.length} files together: ${sources.join(', ')}.`]
}

/**
 * The scope line for a report over `sources`.
 */
export function scopeLine(sources: readonly string[]): string {
  return sources.length > 1 ? SEVERAL_SOURCES_SCOPE_STATEMENT : SCOPE_STATEMENT
}
