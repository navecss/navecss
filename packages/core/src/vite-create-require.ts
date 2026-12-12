/**
 * The names a module's calls of `require` go by, other than `require` itself: `createRequire`
 * under its own name or under the local name of an import of it from `node:module` or `module`,
 * and the names bound to the result of a call of it. A `createRequire` assigned to another name
 * (`const r = createRequire`) is not read.
 */
import type { AstNode } from './vite-ast.ts'

import { nodeAt, nodesAt, staticStringOf, wrappedBy } from './vite-ast.ts'
import { isName } from './vite-commonjs-exports.ts'

export interface RequireNames {
  /**
   * The names `createRequire` goes by.
   */
  readonly creators: ReadonlySet<string>
  /**
   * The names bound to the result of a `createRequire()` call.
   */
  readonly requires: ReadonlySet<string>
}

/**
 * Whether `node` is a `createRequire()` call, by a name `createRequire` goes by (`creators`) or as
 * a member (`module.createRequire()`).
 */
export function isCreateRequireCall(
  node: AstNode | undefined,
  creators: ReadonlySet<string>,
): boolean {
  if (node?.type !== 'CallExpression') return false
  const callee = nodeAt(node, 'callee')
  if (callee?.type === 'Identifier') return creators.has(callee.name as string)
  return callee?.type === 'MemberExpression' && isName(nodeAt(callee, 'property'), 'createRequire')
}

/**
 * The local names an import of `node:module` or `module` gives `createRequire`.
 */
function creatorNamesOfImport(node: AstNode): string[] {
  const source = staticStringOf(nodeAt(node, 'source'))
  if (node.type !== 'ImportDeclaration' || (source !== 'node:module' && source !== 'module')) {
    return []
  }
  return nodesAt(node, 'specifiers').flatMap((specifier) => {
    const local = nodeAt(specifier, 'local')
    const isCreator =
      specifier.type === 'ImportSpecifier' && isName(nodeAt(specifier, 'imported'), 'createRequire')
    return isCreator && local?.type === 'Identifier' ? [local.name as string] : []
  })
}

/**
 * `node` with every parenthesis and type assertion around it removed.
 */
function unwrapped(node: AstNode | undefined): AstNode | undefined {
  const inner = node && wrappedBy(node)
  return inner ? unwrapped(inner) : node
}

/**
 * The names `createRequire` goes by, and the names bound to the result of a call of it, in `nodes`.
 */
export function createRequireNamesIn(nodes: readonly AstNode[]): RequireNames {
  const creators = new Set([
    'createRequire',
    ...nodes.flatMap((node) => creatorNamesOfImport(node)),
  ])
  const requires = new Set<string>()
  for (const node of nodes) {
    const id = nodeAt(node, 'id')
    if (node.type !== 'VariableDeclarator' || id?.type !== 'Identifier') continue
    if (isCreateRequireCall(unwrapped(nodeAt(node, 'init')), creators))
      requires.add(id.name as string)
  }
  return { creators, requires }
}
