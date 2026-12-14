/**
 * What an `@import` rule says, read from the tokens of its prelude: the URL, the layer it imports
 * into, and its conditions (a `supports()` and a media list), each as written.
 */
import type { Token } from './directive/tokenizer.ts'

export interface ImportRule {
  readonly url: string
  /**
   * The layer name's segments, `[]` for the anonymous `layer` keyword, `undefined` for no layer.
   */
  readonly layer: readonly string[] | undefined
  readonly conditions: readonly string[]
}

/**
 * Whether a token carries no meaning between two others.
 */
export function isBlankToken(token: Token): boolean {
  return token.type === 'whitespace-token' || token.type === 'comment'
}

/**
 * The value of a token's structure, for the tokens that carry one.
 */
function valueOf(token: Token): string {
  return (token.structured as { value?: unknown } | null)?.value?.toString() ?? ''
}

/**
 * The index of the `)` that closes the function or parenthesis opened at `open`.
 */
function closeOf(tokens: readonly Token[], open: number): number {
  let depth = 0
  for (let index = open; index < tokens.length; index += 1) {
    const type = tokens[index]!.type
    if (type === 'function-token' || type === '(-token') depth += 1
    else if (type === ')-token' && --depth === 0) return index
  }
  return tokens.length - 1
}

/**
 * The text of `tokens`, comments dropped and whitespace folded to one space.
 */
export function textOf(tokens: readonly Token[]): string {
  return tokens
    .filter((token) => token.type !== 'comment')
    .map((token) => (token.type === 'whitespace-token' ? ' ' : token.raw))
    .join('')
    .replaceAll(/\s+/g, ' ')
    .trim()
}

/**
 * The state of reading a list of layer names: the names read, the segments of the one being read,
 * whether a segment is due next, and whether a blank has been seen since the last token.
 */
interface NameList {
  readonly names: string[][]
  segments: string[]
  isSegmentDue: boolean
  hasGap: boolean
}

/**
 * Reads one meaningful token of a list of layer names; `false` when the browser cannot read the
 * list with it.
 */
function didTakeNameToken(list: NameList, token: Token): boolean {
  if (token.type === 'comma-token') {
    if (list.isSegmentDue) return false
    list.names.push(list.segments)
    list.segments = []
    list.isSegmentDue = true
    return true
  }
  if (list.hasGap && list.segments.length > 0) return false
  if (list.isSegmentDue) {
    if (token.type !== 'ident-token') return false
    list.segments.push(valueOf(token))
    list.isSegmentDue = false
    return true
  }
  if (token.type !== 'delim-token' || valueOf(token) !== '.') return false
  list.isSegmentDue = true
  return true
}

/**
 * The layer names a list of them holds, each as its segments, read as the browser reads them: an
 * identifier by its value, escapes decoded, joined by `.` with nothing but comments between, and
 * the names separated by commas. `[]` for an empty list; `undefined` for a list the browser drops,
 * such as one with an empty name, a trailing `.` or `,`, a blank inside a name or a token that is
 * not an identifier.
 */
export function layerNames(tokens: readonly Token[]): string[][] | undefined {
  const list: NameList = { names: [], segments: [], isSegmentDue: true, hasGap: false }
  for (const token of tokens) {
    if (token.type === 'comment') continue
    if (token.type === 'whitespace-token') {
      list.hasGap = true
      continue
    }
    if (!didTakeNameToken(list, token)) return undefined
    list.hasGap = false
  }
  if (list.names.length === 0 && list.segments.length === 0) return []
  if (list.isSegmentDue) return undefined
  return [...list.names, list.segments]
}

/**
 * The URL the rule's first meaningful token names, and the index after it.
 */
function readUrl(tokens: readonly Token[]): { next: number; url: string | undefined } {
  const at = tokens.findIndex((token) => !isBlankToken(token))
  const first = tokens[at]
  if (first === undefined) return { url: undefined, next: tokens.length }
  if (first.type === 'url-token' || first.type === 'string-token')
    return { url: valueOf(first), next: at + 1 }
  if (first.type === 'function-token' && valueOf(first).toLowerCase() === 'url') {
    const close = closeOf(tokens, at)
    const string = tokens.slice(at + 1, close).find((token) => token.type === 'string-token')
    return { url: string ? valueOf(string) : undefined, next: close + 1 }
  }
  return { url: undefined, next: tokens.length }
}

/**
 * The index of the first token from `index` on that carries meaning.
 */
function skipBlank(tokens: readonly Token[], index: number): number {
  let at = index
  while (at < tokens.length && isBlankToken(tokens[at]!)) at += 1
  return at
}

/**
 * Whether `token` is the ident or function named `name`.
 */
function isNamed(token: Token | undefined, type: Token['type'], name: string): boolean {
  return token?.type === type && valueOf(token).toLowerCase() === name
}

/**
 * The `layer` or `layer(<name>)` at `index`, if there is one, and the index after it; `undefined`
 * for a `layer()` that does not hold exactly one name the browser can read.
 */
function readLayer(
  tokens: readonly Token[],
  index: number,
): { layer: readonly string[] | undefined; next: number } | undefined {
  if (isNamed(tokens[index], 'ident-token', 'layer')) return { layer: [], next: index + 1 }
  if (!isNamed(tokens[index], 'function-token', 'layer')) return { layer: undefined, next: index }
  const close = closeOf(tokens, index)
  const names = layerNames(tokens.slice(index + 1, close))
  if (names?.length !== 1) return undefined
  return { layer: names[0]!, next: close + 1 }
}

/**
 * Reads the prelude tokens of an `@import` (everything after the at-keyword); `undefined` for one
 * the browser ignores: no URL, or a `layer()` it cannot read.
 */
export function readImport(tokens: readonly Token[]): ImportRule | undefined {
  const { url, next } = readUrl(tokens)
  const read = url === undefined ? undefined : readLayer(tokens, skipBlank(tokens, next))
  if (url === undefined || read === undefined) return undefined
  const { layer, next: afterLayer } = read
  let index = skipBlank(tokens, afterLayer)
  const conditions: string[] = []
  if (isNamed(tokens[index], 'function-token', 'supports')) {
    const close = closeOf(tokens, index)
    conditions.push(textOf(tokens.slice(index, close + 1)))
    index = close + 1
  }
  const media = textOf(tokens.slice(index))
  if (media !== '') conditions.push(media)
  return { url, layer, conditions }
}
