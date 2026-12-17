/**
 * The character references in an attribute value, decoded as the browser decodes them. A numeric
 * reference, with or without its semicolon, names its code point: U+FFFD for zero, a surrogate or
 * one past U+10FFFF, and for one from U+0080 to U+009F the character windows-1252 gives that byte.
 * `&amp;`, `&lt;`, `&gt;`, `&quot;` and `&apos;` decode, and `&amp`, `&lt`, `&gt` and `&quot` decode
 * without their semicolon too. A `&` and a name with no semicolon that a `=` follows is text, as the
 * browser reads it in an attribute value. Any other named reference is one this reader does not
 * decode, since it holds no table of them: the browser may read it as a character, and the value
 * is reported as holding one, left as written.
 */

const NAMED: Readonly<Record<string, string>> = {
  amp: '&',
  apos: "'",
  gt: '>',
  lt: '<',
  quot: '"',
}

/**
 * The names of `NAMED` the browser decodes without their semicolon.
 */
const LEGACY = new Set(['amp', 'gt', 'lt', 'quot'])

/**
 * The code points a numeric reference from U+0080 to U+009F names, as windows-1252 reads that byte.
 */
const C1 = [
  0x20_ac, 0x81, 0x20_1a, 0x1_92, 0x20_1e, 0x20_26, 0x20_20, 0x20_21, 0x2_c6, 0x20_30, 0x1_60,
  0x20_39, 0x1_52, 0x8d, 0x1_7d, 0x8f, 0x90, 0x20_18, 0x20_19, 0x20_1c, 0x20_1d, 0x20_22, 0x20_13,
  0x20_14, 0x2_dc, 0x21_22, 0x1_61, 0x20_3a, 0x1_53, 0x9d, 0x1_7e, 0x1_78,
]

const REFERENCE = /&(?:#(?:[Xx]([\dA-Fa-f]+)|(\d+));?|([A-Za-z][\dA-Za-z]*)(;?))/g

/**
 * An attribute value with its references decoded, and whether it holds one this reader does not
 * decode.
 */
export interface Decoded {
  readonly value: string
  readonly isUnknown: boolean
}

/**
 * The character a numeric reference names, from its digits in `radix`.
 */
function codePoint(digits: string, radix: number): string {
  const code = Number.parseInt(digits, radix)
  if (code === 0 || code > 0x10_ff_ff || (code >= 0xd8_00 && code <= 0xdf_ff)) return '�'
  return String.fromCodePoint(code >= 0x80 && code <= 0x9f ? C1[code - 0x80]! : code)
}

/**
 * The text the reference `match` in `value` stands for: itself where the browser reads it as text,
 * and `undefined` for a named one this reader does not decode.
 */
function referenceText(value: string, match: RegExpExecArray): string | undefined {
  const [whole, hex, decimal, name = '', semicolon] = match
  if (hex !== undefined) return codePoint(hex, 16)
  if (decimal !== undefined) return codePoint(decimal, 10)
  if (semicolon === '' && value[match.index + whole.length] === '=') return whole
  const isKnown = semicolon === ';' ? Object.hasOwn(NAMED, name) : LEGACY.has(name)
  return isKnown ? NAMED[name] : undefined
}

/**
 * `value`, an attribute's value as written, with its character references decoded.
 */
export function decodeValue(value: string): Decoded {
  let decoded = ''
  let isUnknown = false
  let last = 0
  for (const match of value.matchAll(REFERENCE)) {
    const text = referenceText(value, match)
    isUnknown ||= text === undefined
    decoded += value.slice(last, match.index) + (text ?? match[0])
    last = match.index + match[0].length
  }
  return { value: decoded + value.slice(last), isUnknown }
}
