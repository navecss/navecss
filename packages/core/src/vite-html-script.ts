/**
 * Where a `<script>`'s text ends, read as the browser's tokenizer reads script data. `<!--` escapes
 * the text, and its own dashes count towards the `-->` that ends the escape, so `<!-->` and
 * `<!--->` end it at their `>`. Inside the escape, `</script` ends the script and `<script` escapes
 * the text twice, where `</script` only undoes the second escape. `-->` ends either escape, back to
 * plain script data; `--!>` ends neither. A tag name counts only where a tab, a line break, a form
 * feed, a space, `/` or `>` follows it, in any case. The text is read once, from left to right.
 */

const DELIMITERS = new Set(['\t', '\n', '\f', '\r', ' ', '/', '>'])

/**
 * Where a scan of script data is: its state, and the index from which the dashes before a `>` count
 * towards ending the escape it is in.
 */
interface Scan {
  state: 'data' | 'double' | 'escaped'
  from: number
}

/**
 * Whether `name`, in any case, opens at `at` and a delimiter follows it.
 */
function isTagAt(html: string, at: number, name: string): boolean {
  const after = html[at + name.length] ?? ''
  return DELIMITERS.has(after) && html.slice(at, at + name.length).toLowerCase() === name
}

/**
 * Moves `scan` to `state` at `index`, from which its dashes count.
 */
function enter(scan: Scan, state: Scan['state'], index: number): number {
  scan.state = state
  scan.from = index
  return index
}

/**
 * What the `<` at `index` does: the index the scan resumes at, or `undefined` where the script ends.
 */
function atLessThan(html: string, index: number, scan: Scan): number | undefined {
  if (isTagAt(html, index, '</script'))
    return scan.state === 'double' ? enter(scan, 'escaped', index + 9) : undefined
  if (scan.state === 'data' && html.startsWith('<!--', index))
    return enter(scan, 'escaped', index + 2) + 2
  if (scan.state === 'escaped' && isTagAt(html, index, '<script'))
    return enter(scan, 'double', index + 8)
  return index + 1
}

/**
 * What the `>` at `index` does: after two dashes of the escape the scan is in, it ends the escape.
 */
function atGreaterThan(html: string, index: number, scan: Scan): number {
  const isAfterDashes = index - 2 >= scan.from && html.startsWith('--', index - 2)
  if (isAfterDashes && scan.state !== 'data') scan.state = 'data'
  return index + 1
}

/**
 * The index of the `</script` that ends a script's text from `at`, or the end of the text.
 */
export function scriptEnd(html: string, at: number): number {
  const marks = /[<>]/g
  const scan: Scan = { state: 'data', from: at }
  marks.lastIndex = at
  for (let match = marks.exec(html); match !== null; match = marks.exec(html)) {
    const next =
      match[0] === '<'
        ? atLessThan(html, match.index, scan)
        : atGreaterThan(html, match.index, scan)
    if (next === undefined) return match.index
    marks.lastIndex = next
  }
  return html.length
}
