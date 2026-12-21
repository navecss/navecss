/**
 * What a route manifest file does to the registry it writes into, `globalThis.__RSC_MANIFEST`: the
 * line that makes sure it exists, and the registry as the target of one page's assignment.
 */
import type { Expression, Statement } from 'oxc-parser'

const REGISTRY = '__RSC_MANIFEST'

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
export function isRegistryInit(statement: Statement): boolean {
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
export function isRegistryBase(node: Expression): boolean {
  if (isRegistry(node)) return true
  if (node.type !== 'AssignmentExpression') return false
  return node.operator === '??=' && isRegistry(node.left as Expression) && isEmptyObject(node.right)
}
