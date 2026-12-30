/**
 * Reading JSON5 (https://spec.json5.org), which webpack reads a `jsconfig.json` as: keys without
 * quotes, strings in single quotes, comments, trailing commas and a few more ways to write a
 * number. JSON5 is a part of JavaScript's expressions, so the text is parsed as one and never run,
 * and anything but a plain value is refused.
 */
import { parseSync } from 'oxc-parser'

interface Node {
  readonly end: number
  readonly start: number
  readonly type: string
}

interface Property extends Node {
  readonly computed: boolean
  readonly key: Node
  readonly kind: string
  readonly method: boolean
  readonly shorthand: boolean
  readonly value: Node
}

const NAMED_NUMBERS: ReadonlyMap<string, number> = new Map([
  ['Infinity', Infinity],
  ['NaN', Number.NaN],
])

/**
 * The error for a node JSON5 has no place for.
 */
function refused({ type }: Node): SyntaxError {
  return new SyntaxError(`${type} is not JSON5`)
}

/**
 * A number as JSON5 writes it. JavaScript also has binary and octal ones, `_` between digits, and
 * whole parts that start with a zero, such as `08`, which the parser reports no error for.
 */
const NUMBER = /^(?:0x[\da-f]+|(?:(?:0|[1-9]\d*)(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)$/iu

/**
 * An escape in a string that JavaScript has and JSON5 does not: a backslash before `1` to `9`,
 * before `0` and another digit, or before `u{`. The parser reports no error for the first two. A
 * backslash that is escaped itself opens none.
 */
const SCRIPT_ESCAPE = /(?<!\\)(?:\\\\)*\\(?:[1-9]|0\d|u\{)/u

/**
 * The value of a string, number, boolean or `null`. A regular expression, a big integer, or a
 * number or string JSON5 has no way to write, which are literals of JavaScript too, is refused.
 */
function literalOf(node: Node): unknown {
  const { raw, value } = node as Node & { readonly raw: string; readonly value: unknown }
  if (typeof value === 'number' && !NUMBER.test(raw)) throw refused(node)
  if (typeof value === 'string' && SCRIPT_ESCAPE.test(raw)) throw refused(node)
  if (value === null && !('regex' in node)) return value
  if (['boolean', 'number', 'string'].includes(typeof value)) return value
  throw refused(node)
}

/**
 * The number a name stands for. The name is taken as written, since JSON5 has no escapes there.
 */
function namedNumberOf(node: Node, source: string): number {
  const value = NAMED_NUMBERS.get(source.slice(node.start, node.end))
  if (value === undefined) throw refused(node)
  return value
}

/**
 * The value of a number with a sign.
 */
function signedOf(node: Node, source: string): number {
  const { operator, argument } = node as Node & {
    readonly argument: Node
    readonly operator: string
  }
  const value = argument.type === 'UnaryExpression' ? undefined : valueOf(argument, source)
  if (typeof value !== 'number' || !['+', '-'].includes(operator)) throw refused(node)
  return operator === '-' ? -value : value
}

/**
 * The key an object's member is given by a name without quotes. JSON5 has the escape `\u0061` in
 * one, and not `\u{61}`.
 */
function nameOf(key: Node, source: string): string {
  if (source.slice(key.start, key.end).includes('u{')) throw refused(key)
  return (key as Node & { readonly name: string }).name
}

/**
 * The key and value of one member of an object.
 */
function memberOf(node: Node, source: string): [string, unknown] {
  const { computed, key, kind, method, shorthand, value } = node as Property
  if (computed || method || shorthand || kind !== 'init' || node.type !== 'Property') {
    throw refused(node)
  }
  const name = key.type === 'Identifier' ? nameOf(key, source) : literalOf(key)
  if (typeof name !== 'string') throw refused(key)
  return [name, valueOf(value, source)]
}

/**
 * The value a node of the parsed `source` writes.
 */
function valueOf(node: Node, source: string): unknown {
  switch (node.type) {
    case 'ArrayExpression': {
      const { elements } = node as Node & { readonly elements: readonly (Node | null)[] }
      return elements.map((element) => {
        if (element === null) throw refused(node)
        return valueOf(element, source)
      })
    }
    case 'Identifier': {
      return namedNumberOf(node, source)
    }
    case 'Literal': {
      return literalOf(node)
    }
    case 'ObjectExpression': {
      const { properties } = node as Node & { readonly properties: readonly Node[] }
      return Object.fromEntries(properties.map((property) => memberOf(property, source)))
    }
    case 'UnaryExpression': {
      return signedOf(node, source)
    }
    default: {
      throw refused(node)
    }
  }
}

/**
 * The value of a JSON5 text, or `undefined` when it is not one.
 */
export function parseJson5(text: string): unknown {
  // The line break ends a comment on the last line.
  const source = `(${text}\n)`
  const { errors, program } = parseSync('value.js', source, {
    lang: 'js',
    preserveParens: true,
    sourceType: 'module',
  })
  const [statement, ...others] = program.body as readonly Node[]
  if (errors.length > 0 || statement?.type !== 'ExpressionStatement' || others.length > 0) {
    return undefined
  }
  const { expression: whole } = statement as Node & { readonly expression: Node }
  try {
    // The parentheses put around the text; any others are not JSON5.
    return valueOf((whole as Node & { readonly expression: Node }).expression, source)
  } catch {
    return undefined
  }
}
