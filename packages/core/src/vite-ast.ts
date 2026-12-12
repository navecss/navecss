/**
 * The few shapes of the ESTree `this.parse` returns that the collector reads, declared here
 * rather than imported: the plugin takes no dependency, and a node is read through a handful of
 * typed accessors instead of a full ESTree type package.
 */

export interface AstNode {
  readonly type: string
  readonly start: number
  readonly end: number
  readonly [key: string]: unknown
}

/**
 * Whether `value` is an AST node.
 */
export function isNode(value: unknown): value is AstNode {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { type?: unknown }).type === 'string'
  )
}

/**
 * The node held under `key`, or `undefined` when that slot holds none.
 */
export function nodeAt(node: AstNode, key: string): AstNode | undefined {
  const value = node[key]
  return isNode(value) ? value : undefined
}

/**
 * The nodes held under `key` (an array slot), skipping holes such as the elisions of `[, a]`.
 */
export function nodesAt(node: AstNode, key: string): AstNode[] {
  const value = node[key]
  return Array.isArray(value) ? value.filter((item) => isNode(item)) : []
}

/**
 * The string held under `key`, or `undefined`.
 */
export function stringAt(node: AstNode, key: string): string | undefined {
  const value = node[key]
  return typeof value === 'string' ? value : undefined
}

/**
 * Appends `items` to `target` one by one. `target.push(...items)` passes every item as an argument,
 * which fails for a list of a few hundred thousand: a long array literal or argument list.
 */
export function pushAll<Item>(target: Item[], items: readonly Item[]): void {
  for (const item of items) target.push(item)
}

const NO_KEYS: ReadonlySet<string> = new Set()

/**
 * Every direct child node of `node`, in source order of its keys, except those under a key in
 * `skipping`.
 */
export function childrenOf(node: AstNode, skipping = NO_KEYS): AstNode[] {
  return Object.entries(node).flatMap(([key, value]) => {
    if (skipping.has(key)) return []
    if (Array.isArray(value)) return value.filter((item) => isNode(item))
    return isNode(value) ? [value] : []
  })
}

/**
 * The expressions a type wraps, which a types-stripped copy of the module leaves out: `x as T`,
 * `x satisfies T`, the non-null `x!` and the angle-bracket assertion `<T>x`.
 */
const ASSERTIONS: ReadonlySet<string> = new Set([
  'TSAsExpression',
  'TSNonNullExpression',
  'TSSatisfiesExpression',
  'TSTypeAssertion',
])

/**
 * The expression `node` wraps when it is a type assertion; `undefined` for any other node.
 */
export function assertedBy(node: AstNode): AstNode | undefined {
  return ASSERTIONS.has(node.type) ? nodeAt(node, 'expression') : undefined
}

/**
 * The expression `node` wraps when it is a parenthesised expression or a type assertion.
 */
export function wrappedBy(node: AstNode): AstNode | undefined {
  return node.type === 'ParenthesizedExpression' ? nodeAt(node, 'expression') : assertedBy(node)
}

/**
 * `node` with every parenthesis and type assertion (`as`, `satisfies`, `!`, `<T>`) around it
 * removed.
 */
export function unwrapped(node: AstNode | undefined): AstNode | undefined {
  const inner = node && wrappedBy(node)
  return inner ? unwrapped(inner) : node
}

/**
 * Whether `node` is declared as a type only: `import type`, `export type`, `import { type x }`.
 */
export function isTypeOnly(node: AstNode): boolean {
  return node.importKind === 'type' || node.exportKind === 'type'
}

/**
 * The specifiers of an import or export statement that bind or export a value: those a
 * types-stripped copy keeps (`type` ones are dropped).
 */
export function valueSpecifiersOf(node: AstNode): AstNode[] {
  return nodesAt(node, 'specifiers').filter((specifier) => !isTypeOnly(specifier))
}

/**
 * The text a string-valued node stands for: a string literal, or a template literal with no
 * substitutions. `undefined` for anything else.
 */
export function staticStringOf(node: AstNode | undefined): string | undefined {
  if (!node) return undefined
  if (node.type === 'Literal') {
    return typeof node.value === 'string' ? node.value : undefined
  }
  if (node.type !== 'TemplateLiteral' || nodesAt(node, 'expressions').length > 0) return undefined
  const quasi = nodesAt(node, 'quasis')[0]
  const value = quasi?.value
  if (typeof value !== 'object' || value === null) return undefined
  const cooked = (value as { cooked?: unknown }).cooked
  return typeof cooked === 'string' ? cooked : undefined
}

/**
 * The name an export specifier's side spells: an identifier, or a string (`export { x as 'a-b' }`).
 */
export function exportNameOf(node: AstNode | undefined): string | undefined {
  if (!node) return undefined
  return node.type === 'Identifier' ? stringAt(node, 'name') : staticStringOf(node)
}

/**
 * The name a property key spells when it is not computed: `a` in `o.a` and `{ a: 1 }`, or the
 * string of `{ 'a': 1 }`; with `isComputed` set, only a string literal counts (`o['a']`).
 */
export function propertyNameOf(key: AstNode | undefined, isComputed: boolean): string | undefined {
  if (!key) return undefined
  if (!isComputed && key.type === 'Identifier') return stringAt(key, 'name')
  return staticStringOf(key)
}
