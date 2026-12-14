/**
 * What an `@import` rule says, read from the tokens of its prelude: the URL, the layer it imports
 * into, and its conditions (a `supports()` and a media list), each as written.
 */
import type { Token } from './directive/tokenizer.ts'

export interface ImportRule {
  readonly url: string | undefined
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
 * The layer names a list of them holds, each as its segments, read as the browser reads them: an
 * identifier by its value, escapes decoded, and a segment ended only by a `.` or a `,` token.
 */
export function layerNameSegments(tokens: readonly Token[]): string[][] {
  const names: string[][] = []
  let segments: string[] = []
  for (const token of tokens) {
    if (isBlankToken(token)) continue
    if (token.type === 'comma-token') {
      if (segments.length > 0) names.push(segments)
      segments = []
    } else if (token.type !== 'delim-token' || valueOf(token) !== '.') {
      segments.push(token.type === 'ident-token' ? valueOf(token) : token.raw)
    }
  }
  if (segments.length > 0) names.push(segments)
  return names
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
 * The `layer` or `layer(<name>)` at `index`, if there is one, and the index after it.
 */
function readLayer(
  tokens: readonly Token[],
  index: number,
): { layer: readonly string[] | undefined; next: number } {
  if (isNamed(tokens[index], 'ident-token', 'layer')) return { layer: [], next: index + 1 }
  if (!isNamed(tokens[index], 'function-token', 'layer')) return { layer: undefined, next: index }
  const close = closeOf(tokens, index)
  const [segments = []] = layerNameSegments(tokens.slice(index + 1, close))
  return { layer: segments, next: close + 1 }
}

/**
 * Reads the prelude tokens of an `@import` (everything after the at-keyword).
 */
export function readImport(tokens: readonly Token[]): ImportRule {
  const { url, next } = readUrl(tokens)
  const { layer, next: afterLayer } = readLayer(tokens, skipBlank(tokens, next))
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
