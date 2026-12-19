/**
 * Reads the bytes of a route's client reference manifest as data: nothing in the file runs. Next.js
 * writes the file as a script, and each bundler writes it in its own shape. This reader parses the
 * script and takes the shapes below, so a file of any other shape is a file that cannot be read.
 *
 * - webpack on Next.js 16.2.0 and 16.5.1, and Turbopack on 16.2.0: `globalThis.__RSC_MANIFEST =
 *   globalThis.__RSC_MANIFEST || {};` and then `globalThis.__RSC_MANIFEST["/page"] = { ... };`, the
 *   value a literal.
 * - Turbopack on 16.5.1: one arrow function called at once, which declares constants
 *   (string prefixes, an array of file names built with `+`, arrays of those) and ends with
 *   `(globalThis.__RSC_MANIFEST ??= {})["/page"] = m;`, where `m` is a literal that names the
 *   constants by `name` and `array[index]`.
 *
 * Only `entryCSSFiles` of the manifest is read; every other property is passed over unread, so a
 * call in the module maps (Turbopack writes some) does not make the file unreadable.
 */
import type {
  Expression,
  FunctionBody,
  ObjectPropertyKind,
  Program,
  PropertyKey,
  Statement,
} from 'oxc-parser'

import { parseSync } from 'oxc-parser'

import { isFatalParseError } from './graph-parts.ts'

const REGISTRY = '__RSC_MANIFEST'
const LISTS = 'entryCSSFiles'
// A constant that names itself, or a chain of them without end, is no data.
const MOST_NAMES_DEEP = 50

/**
 * What a reader throws when the file is not one of the shapes above.
 */
class Unreadable extends Error {}

type Scope = ReadonlyMap<string, Expression>

/**
 * Refuses the file.
 */
function refuse(): never {
  throw new Unreadable('not a manifest shape this reader takes')
}

/**
 * Whether `node` is `globalThis.__RSC_MANIFEST`.
 */
function isRegistry(node: Expression): boolean {
  if (node.type !== 'MemberExpression' || node.computed) return false
  return (
    node.object.type === 'Identifier' &&
    node.object.name === 'globalThis' &&
    node.property.name === REGISTRY
  )
}

/**
 * Whether `node` is `{}`.
 */
function isEmptyObject(node: Expression): boolean {
  return node.type === 'ObjectExpression' && node.properties.length === 0
}

/**
 * Whether the statement makes sure the registry exists: `globalThis.__RSC_MANIFEST =
 * globalThis.__RSC_MANIFEST || {}`.
 */
function isRegistryInit(statement: Statement): boolean {
  if (statement.type !== 'ExpressionStatement') return false
  const { expression } = statement
  if (expression.type !== 'AssignmentExpression' || expression.right.type !== 'LogicalExpression') {
    return false
  }
  const { left, operator, right } = expression
  return (
    operator === '=' &&
    right.operator === '||' &&
    isRegistry(left as Expression) &&
    isRegistry(right.left) &&
    isEmptyObject(right.right)
  )
}

/**
 * Whether `node` is the registry as the target of one page: `globalThis.__RSC_MANIFEST` itself, or
 * `(globalThis.__RSC_MANIFEST ??= {})`.
 */
function isRegistryBase(node: Expression): boolean {
  if (isRegistry(node)) return true
  if (node.type !== 'AssignmentExpression') return false
  return node.operator === '??=' && isRegistry(node.left as Expression) && isEmptyObject(node.right)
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
 * The value of `list[index]`, where `list` is an array and `index` a number.
 */
function indexed(list: unknown, index: unknown): unknown {
  return typeof index === 'number' && Array.isArray(list) ? (list as unknown[])[index] : refuse()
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
  const value = scope.get(name)
  return value === undefined ? refuse() : next(value)
}

/**
 * The value of a literal that is a string, a number, a boolean or null.
 */
function plain(node: Extract<Expression, { type: 'Literal' }>): unknown {
  return 'regex' in node || 'bigint' in node ? refuse() : node.value
}

/**
 * The value of `object[property]`.
 */
function member(node: Extract<Expression, { type: 'MemberExpression' }>, next: Next): unknown {
  return node.computed ? indexed(next(node.object), next(node.property)) : refuse()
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
      return member(node, next)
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
  const literal = node.type === 'Identifier' ? scope.get(node.name) : node
  if (literal?.type !== 'ObjectExpression') return refuse()
  const lists = pairsOf(literal.properties).find(([key]) => key === LISTS)
  return lists === undefined ? {} : { [LISTS]: valueOf(lists[1], scope) }
}

/**
 * The constants a block declares, by name, as the expressions they are set to.
 */
function constantsOf(statements: readonly Statement[]): Scope {
  const constants = new Map<string, Expression>()
  for (const statement of statements) {
    if (statement.type !== 'VariableDeclaration' || statement.kind !== 'const') continue
    for (const { id, init } of statement.declarations) {
      if (init && id.type === 'Identifier') constants.set(id.name, init)
    }
  }
  return constants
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
 * A file of any other shape gives none.
 */
export function readManifests(code: string): Record<string, unknown> {
  const parsed = parseSync('manifest.js', code, {
    lang: 'js',
    preserveParens: false,
    sourceType: 'script',
  })
  if (parsed.errors.some((error) => isFatalParseError(error))) return {}
  try {
    const statements = statementsOf(parsed.program)
    const scope = constantsOf(statements)
    const sets = statements.filter(
      (statement) => statement.type !== 'VariableDeclaration' && !isRegistryInit(statement),
    )
    return Object.fromEntries(sets.map((statement) => assignmentOf(statement, scope)))
  } catch (error) {
    if (error instanceof Unreadable) return {}
    throw error
  }
}
