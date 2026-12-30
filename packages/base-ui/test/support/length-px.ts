/**
 * A CSS length read in pixels at a 16px root, for the stylesheet criteria that are arithmetic. It
 * reads the functions the stylesheet and the built tokens use: `var()` with or without a fallback,
 * `calc()` with `+`, `-`, `*`, `/` and parentheses, `min()`, `max()` and `round(down, a, b)`, over
 * `px`, `rem`, `vw` and bare numbers. It throws on anything else, so a value it cannot read is loud.
 */
// `vw` is read at the narrowest window, where the one length that uses it is smallest.
const PX_PER_UNIT: Readonly<Record<string, number>> = { px: 1, rem: 16, vw: 0 }
const WORD = /--[\w-]+|[a-z]+|\d*\.?\d+(?:px|rem|vw)?|[()*+,/-]/g

interface Cursor {
  readonly tokens: ReadonlyMap<string, string>
  readonly words: readonly string[]
  at: number
}

const take = (cursor: Cursor): string => {
  const word = cursor.words[cursor.at]
  if (word === undefined) throw new Error('a length ends early')
  cursor.at += 1
  return word
}

const expectWord = (cursor: Cursor, wanted: string): void => {
  const word = take(cursor)
  if (word !== wanted) throw new Error(`expected ${wanted}, found ${word}`)
}

const isNextAmong = (cursor: Cursor, ...operators: string[]): boolean =>
  operators.includes(cursor.words[cursor.at] ?? '')

const toPx = (word: string): number => {
  const [, amount = '', unit = 'px'] = /^(\d*\.?\d+)(px|rem|vw)?$/.exec(word) ?? []
  if (amount === '') throw new Error(`cannot read ${word} as a length`)
  return Number(amount) * (PX_PER_UNIT[unit] ?? 1)
}

const listed = (cursor: Cursor): number[] => {
  const values = [sum(cursor)]
  while (isNextAmong(cursor, ',')) {
    take(cursor)
    values.push(sum(cursor))
  }
  return values
}

/**
 * A `var()`: the token's value, or the fallback only where the token is not declared.
 */
const reference = (cursor: Cursor): number => {
  const name = take(cursor)
  const hasFallback = isNextAmong(cursor, ',')
  if (hasFallback) take(cursor)
  const fallback = hasFallback ? sum(cursor) : undefined
  const token = cursor.tokens.get(name)
  if (token !== undefined) return readLength(token, cursor.tokens)
  if (fallback === undefined) throw new Error(`${name} is not a built token`)
  return fallback
}

const roundedDown = (cursor: Cursor): number => {
  expectWord(cursor, 'down')
  expectWord(cursor, ',')
  const [value = Number.NaN, step = Number.NaN] = listed(cursor)
  return Math.floor(value / step) * step
}

const FUNCTIONS: Readonly<Record<string, (cursor: Cursor) => number>> = {
  calc: (cursor) => sum(cursor),
  max: (cursor) => Math.max(...listed(cursor)),
  min: (cursor) => Math.min(...listed(cursor)),
  round: roundedDown,
  var: reference,
}

const factor = (cursor: Cursor): number => {
  const word = take(cursor)
  if (word === '-') return -factor(cursor)
  const isGroup = word === '('
  const read = isGroup ? sum : FUNCTIONS[word]
  if (read === undefined) return toPx(word)
  if (!isGroup) expectWord(cursor, '(')
  const inner = read(cursor)
  expectWord(cursor, ')')
  return inner
}

const product = (cursor: Cursor): number => {
  let total = factor(cursor)
  while (isNextAmong(cursor, '*', '/')) {
    const operator = take(cursor)
    const next = factor(cursor)
    total = operator === '*' ? total * next : total / next
  }
  return total
}

/**
 * The sum a parenthesis or an argument holds.
 */
function sum(cursor: Cursor): number {
  let total = product(cursor)
  while (isNextAmong(cursor, '+', '-')) {
    const operator = take(cursor)
    const next = product(cursor)
    total = operator === '+' ? total + next : total - next
  }
  return total
}

/**
 * A length in pixels, each `var()` read from the tokens given.
 */
export function readLength(value: string, tokens: ReadonlyMap<string, string>): number {
  const cursor: Cursor = { tokens, words: value.match(WORD) ?? [], at: 0 }
  if (cursor.words.join('') !== value.replaceAll(/\s+/g, ''))
    throw new Error(`cannot read ${value}`)
  const result = sum(cursor)
  if (cursor.at !== cursor.words.length) throw new Error(`cannot read ${value}`)
  return result
}

/**
 * The words of a value separated by whitespace outside every parenthesis.
 */
export const topLevelWords = (value: string): string[] => {
  const words: string[] = []
  let depth = 0
  let current = ''
  for (const char of value) {
    if (char === '(') depth += 1
    else if (char === ')') depth -= 1
    if (depth === 0 && /\s/.test(char)) {
      if (current !== '') words.push(current)
      current = ''
    } else current += char
  }
  if (current !== '') words.push(current)
  return words
}
