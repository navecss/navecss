/**
 * Reads the bytes of a route's client reference manifest as data: nothing in the file runs. Next.js
 * writes the file as a script, and each bundler writes it in its own shape. This reader parses the
 * script and takes the shapes below, so a file of any other shape is a file that cannot be read.
 * The layer order check names every file this reader cannot read in one warning, and checks none
 * of the routes such a file holds.
 *
 * - webpack on Next.js 16.2.0 and 16.5.1, and Turbopack on 16.2.0: `globalThis.__RSC_MANIFEST =
 *   globalThis.__RSC_MANIFEST || {};` and then `globalThis.__RSC_MANIFEST["/page"] = { ... };`, the
 *   value a literal.
 * - Turbopack on 16.5.1: one arrow function called at once, which declares constants
 *   (string prefixes, an array of file names built with `+`, arrays of those) and ends with
 *   `(globalThis.__RSC_MANIFEST ??= {})["/page"] = m;`, where `m` is a literal that names the
 *   constants by `name` and `array[index]`. Turbopack on 16.5.0 and 16.5.1 writes a long list
 *   of file names as a call, `r(start, length, ...)` (the code in Next.js that writes it is the
 *   same in both), and such a call can sit in the array that `entryCSSFiles` names an element of.
 *   Where the array is a literal and the index an integer literal, only that element is read, so
 *   a call in another element does not make the file unreadable.
 *
 * Only the value of `entryCSSFiles` is read. The values of the manifest's other properties are
 * passed over unread, so a call in the module maps (Turbopack writes some) does not make the file
 * unreadable, but each property must be a plain `key: value` pair: a spread, a method, a getter or
 * a computed key among them, or a key given twice, or a constant declared twice, is a shape this
 * reader does not take.
 */
import type {
  Expression,
  FunctionBody,
  ObjectPropertyKind,
  Program,
  PropertyKey,
  Statement,
  VariableDeclarator,
} from 'oxc-parser'

import { parseSync } from 'oxc-parser'

import { isFatalParseError } from './graph-parts.ts'
import { isRegistryBase, isRegistryInit } from './layer-order-manifest-registry.ts'

const LISTS = 'entryCSSFiles'
// A constant that names itself, or a chain of them without end, is no data.
const MOST_NAMES_DEEP = 50

/**
 * What a reader throws when the file is not one of the shapes above.
 */
class Unreadable extends Error {}

/**
 * The constants of the script by name, what each resolved to, and each array element read by
 * index, so a constant or element that many others name is read once.
 */
interface Scope {
  readonly constants: ReadonlyMap<string, Expression>
  readonly resolved: Map<string, unknown>
  readonly read: Map<Expression, unknown>
}

/**
 * Refuses the file.
 */
function refuse(): never {
  throw new Unreadable('not a manifest shape this reader takes')
}

/**
 * The text of a property key written as a name or a string.
 */
function keyOf(key: PropertyKey): string {
  if (key.type === 'Identifier') return key.name
  if (key.type === 'Literal' && typeof key.value === 'string') return key.value
  return refuse()
}

/**
 * The plain `key: value` pairs of an object literal; a spread, a method, a getter or a computed key
 * refuses the file.
 */
function pairsOf(properties: readonly ObjectPropertyKind[]): [string, Expression][] {
  return properties.map((property) => {
    if (property.type !== 'Property') return refuse()
    if (property.kind !== 'init' || property.method || property.computed) return refuse()
    return [keyOf(property.key), property.value]
  })
}

type Next = (inner: Expression) => unknown

/**
 * The value of an array literal whose elements are all expressions.
 */
function arrayOf(
  elements: readonly (Expression | null | { readonly type: 'SpreadElement' })[],
  next: Next,
): unknown[] {
  return elements.map((element) =>
    element === null || element.type === 'SpreadElement' ? refuse() : next(element),
  )
}

/**
 * The value of `left + right` where both are strings.
 */
function concatenated(left: unknown, right: unknown): string {
  return typeof left === 'string' && typeof right === 'string' ? left + right : refuse()
}

/**
 * The value of `list[index]`, where `list` is an array and `index` an integer inside it. Any other
 * index would read nothing, so the file is refused.
 */
function indexed(list: unknown, index: unknown): unknown {
  if (!Array.isArray(list) || !Number.isSafeInteger(index)) return refuse()
  const at = index as number
  return at >= 0 && at < list.length ? (list as unknown[])[at] : refuse()
}

/**
 * The value of `left + right`.
 */
function joined(node: Extract<Expression, { type: 'BinaryExpression' }>, next: Next): string {
  return node.operator === '+' ? concatenated(next(node.left), next(node.right)) : refuse()
}

/**
 * The value of a constant of the script, by its name.
 */
function named(name: string, scope: Scope, next: Next): unknown {
  if (scope.resolved.has(name)) return scope.resolved.get(name)
  const value = scope.constants.get(name)
  if (value === undefined) return refuse()
  const resolved = next(value)
  scope.resolved.set(name, resolved)
  return resolved
}

/**
 * The value of a literal that is a string, a number, a boolean or null.
 */
function plain(node: Extract<Expression, { type: 'Literal' }>): unknown {
  return 'regex' in node || 'bigint' in node ? refuse() : node.value
}

/**
 * The elements of the array literal a node is, written in place or as a constant of the script,
 * when each element is an expression. Anything else gives `undefined`.
 */
function elementsOf(node: Expression, scope: Scope): readonly Expression[] | undefined {
  const literal = node.type === 'Identifier' ? scope.constants.get(node.name) : node
  if (literal?.type !== 'ArrayExpression') return undefined
  const { elements } = literal
  return elements.every((element) => element !== null && element.type !== 'SpreadElement')
    ? elements
    : undefined
}

/**
 * The value of `object[property]`. Where `object` is an array literal and `property` an integer
 * literal, only the element it names is read, so what the other elements hold does not matter.
 */
function member(
  node: Extract<Expression, { type: 'MemberExpression' }>,
  scope: Scope,
  next: Next,
): unknown {
  if (!node.computed) return refuse()
  const elements = elementsOf(node.object, scope)
  const index = node.property.type === 'Literal' ? node.property.value : undefined
  if (elements === undefined || !Number.isSafeInteger(index)) {
    return indexed(next(node.object), next(node.property))
  }
  const element = indexed(elements, index) as Expression
  if (scope.read.has(element)) return scope.read.get(element)
  const value = next(element)
  scope.read.set(element, value)
  return value
}

/**
 * The value of the expression, which is read as data: a literal, an array or object of them, a
 * constant of the script by its name, a string made with `+`, and `array[index]`. Anything else
 * (a call, a function, a template) refuses the file.
 */
function valueOf(node: Expression, scope: Scope, depth = 0): unknown {
  if (depth > MOST_NAMES_DEEP) return refuse()
  const next: Next = (inner) => valueOf(inner, scope, depth + 1)
  switch (node.type) {
    case 'ArrayExpression': {
      return arrayOf(node.elements, next)
    }
    case 'BinaryExpression': {
      return joined(node, next)
    }
    case 'Identifier': {
      return named(node.name, scope, next)
    }
    case 'Literal': {
      return plain(node)
    }
    case 'MemberExpression': {
      return member(node, scope, next)
    }
    case 'ObjectExpression': {
      return Object.fromEntries(pairsOf(node.properties).map(([key, value]) => [key, next(value)]))
    }
    default: {
      return refuse()
    }
  }
}

/**
 * The page's manifest as far as this reader needs it: the object literal's `entryCSSFiles`, read,
 * and nothing else.
 */
function manifestOf(node: Expression, scope: Scope): Record<string, unknown> {
  const literal = node.type === 'Identifier' ? scope.constants.get(node.name) : node
  if (literal?.type !== 'ObjectExpression') return refuse()
  const pairs = pairsOf(literal.properties)
  // JavaScript keeps the last of two, and a file that gives a key twice is not one Next.js writes.
  if (new Set(pairs.map(([key]) => key)).size !== pairs.length) return refuse()
  const lists = pairs.find(([key]) => key === LISTS)
  return lists === undefined ? {} : { [LISTS]: valueOf(lists[1], scope) }
}

/**
 * Adds the constant one declarator sets. A name declared twice refuses the file: JavaScript keeps
 * the last, and no file Next.js writes does it.
 */
function declare(constants: Map<string, Expression>, { id, init }: VariableDeclarator): void {
  if (!init || id.type !== 'Identifier') return
  if (constants.has(id.name)) return refuse()
  constants.set(id.name, init)
}

/**
 * The constants a block declares, by name, as the expressions they are set to.
 */
function constantsOf(statements: readonly Statement[]): Scope {
  const constants = new Map<string, Expression>()
  for (const statement of statements) {
    if (statement.type !== 'VariableDeclaration' || statement.kind !== 'const') continue
    for (const declarator of statement.declarations) declare(constants, declarator)
  }
  return { constants, resolved: new Map(), read: new Map() }
}

/**
 * The statements the script runs: its own, or those of the one arrow function it calls at once.
 */
function statementsOf(program: Program): readonly Statement[] {
  const [only] = program.body
  if (program.body.length !== 1 || only?.type !== 'ExpressionStatement') return program.body
  const { expression } = only
  if (expression.type !== 'CallExpression' || expression.arguments.length > 0) return program.body
  const { callee } = expression
  if (callee.type !== 'ArrowFunctionExpression' || callee.params.length > 0) return program.body
  return callee.expression ? program.body : (callee.body as FunctionBody).body
}

/**
 * The page key and the manifest one statement sets.
 */
function assignmentOf(statement: Statement, scope: Scope): [string, Record<string, unknown>] {
  if (statement.type !== 'ExpressionStatement') return refuse()
  const { expression } = statement
  if (expression.type !== 'AssignmentExpression' || expression.operator !== '=') return refuse()
  const target = expression.left
  if (target.type !== 'MemberExpression' || !target.computed) return refuse()
  if (!isRegistryBase(target.object)) return refuse()
  const key = valueOf(target.property, scope)
  return typeof key === 'string' ? [key, manifestOf(expression.right, scope)] : refuse()
}

/**
 * The manifests a manifest file sets, keyed by the page's path such as `/shop/page`, read as data.
 * A file of a shape this reader does not take, or one that does not parse, gives `undefined`, never
 * an empty answer: the caller reports such a file by name, since the routes it holds were not read.
 * A file that reads cleanly and sets no page gives none.
 */
export function readManifests(code: string): Record<string, unknown> | undefined {
  const parsed = parseSync('manifest.js', code, {
    lang: 'js',
    preserveParens: false,
    sourceType: 'script',
  })
  if (parsed.errors.some((error) => isFatalParseError(error))) return undefined
  try {
    const statements = statementsOf(parsed.program)
    const scope = constantsOf(statements)
    const sets = statements.filter(
      (statement) => statement.type !== 'VariableDeclaration' && !isRegistryInit(statement),
    )
    return Object.fromEntries(sets.map((statement) => assignmentOf(statement, scope)))
  } catch (error) {
    if (error instanceof Unreadable) return undefined
    throw error
  }
}
