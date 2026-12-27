/**
 * Reading the text of a `tsconfig.json` or `jsconfig.json`, which is JSON with comments and trailing
 * commas.
 */

/**
 * The index after the string that starts at `start`.
 */
function stringEnd(text: string, start: number): number {
  let index = start + 1
  while (index < text.length && text[index] !== '"') index += text[index] === '\\' ? 2 : 1
  return Math.min(index + 1, text.length)
}

/**
 * The index after the comment that starts at `index`, or `undefined` when none does.
 */
function commentEnd(text: string, index: number): number | undefined {
  if (text.startsWith('//', index)) {
    const end = text.indexOf('\n', index)
    return end === -1 ? text.length : end
  }
  if (text.startsWith('/*', index)) {
    const end = text.indexOf('*/', index + 2)
    return end === -1 ? text.length : end + 2
  }
  return undefined
}

/**
 * `text` without its comments, which a tsconfig allows.
 */
function withoutComments(text: string): string {
  let plain = ''
  let index = 0
  while (index < text.length) {
    const skipped = commentEnd(text, index)
    const end = text[index] === '"' ? stringEnd(text, index) : (skipped ?? index + 1)
    if (skipped === undefined) plain += text.slice(index, end)
    index = end
  }
  return plain
}

/**
 * Whether the first character of `text` after `index` that is not white space closes an array or
 * an object.
 */
function isBeforeClosing(text: string, index: number): boolean {
  let next = index + 1
  while (next < text.length && text[next]?.trim() === '') next += 1
  return text[next] === ']' || text[next] === '}'
}

/**
 * `text` without the commas that sit before a closing bracket or brace, which a tsconfig allows,
 * and leaving every string as written.
 */
function withoutTrailingCommas(text: string): string {
  let plain = ''
  let index = 0
  while (index < text.length) {
    const end = text[index] === '"' ? stringEnd(text, index) : index + 1
    if (text[index] !== ',' || !isBeforeClosing(text, index)) plain += text.slice(index, end)
    index = end
  }
  return plain
}

/**
 * `text` without the byte order mark that Windows editors put in front of a file.
 */
function withoutByteOrderMark(text: string): string {
  return text.startsWith('\u{FEFF}') ? text.slice(1) : text
}

/**
 * The value of a tsconfig, which allows a byte order mark, comments and trailing commas, or
 * `undefined` when the text is not one. A file that holds nothing else is an empty config.
 */
export function parseConfig(text: string): unknown {
  try {
    const plain = withoutComments(withoutByteOrderMark(text))
    return plain.trim() === '' ? {} : (JSON.parse(withoutTrailingCommas(plain)) as unknown)
  } catch {
    return undefined
  }
}
