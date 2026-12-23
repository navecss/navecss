/**
 * Walking a DTCG token source as data, for the scenarios that judge what is written in the file
 * and not what the build makes of it.
 */

export interface SourceToken {
  readonly $extensions?: Record<string, unknown>
  readonly $type?: string
  readonly $value?: unknown
}

export type SourceTree = Record<string, unknown>

const isObject = (node: unknown): node is SourceTree =>
  typeof node === 'object' && node !== null && !Array.isArray(node)

/**
 * Every token of a source with its dotted path, in file order. A `$`-prefixed key is never a group.
 */
export function sourceTokens(
  node: SourceTree,
  path: readonly string[] = [],
): [string, SourceToken][] {
  if ('$value' in node) return [[path.join('.'), node]]
  return Object.entries(node).flatMap(([key, child]) =>
    key.startsWith('$') || !isObject(child) ? [] : sourceTokens(child, [...path, key]),
  )
}

/**
 * A token's `$value` with a whole-value alias (`{a.b.c}`) followed to the value it ends at.
 */
export function resolvedValue(source: SourceTree, path: string): unknown {
  const value = new Map(sourceTokens(source)).get(path)?.$value
  const alias = typeof value === 'string' ? /^\{(.+)\}$/.exec(value)?.[1] : undefined
  return alias === undefined ? value : resolvedValue(source, alias)
}

export interface FoundDimension {
  readonly path: string
  readonly unit: string
  readonly value: number
}

/**
 * Every `{ value, unit }` object a source holds, a composite value's members included, each with
 * the token's path followed by the member's place in its value.
 */
export function dimensionsIn(source: SourceTree): FoundDimension[] {
  const within = (value: unknown, path: string): FoundDimension[] => {
    if (Array.isArray(value)) {
      return value.flatMap((item, index) => within(item, `${path}[${index}]`))
    }
    if (!isObject(value)) return []
    if (typeof value.value === 'number' && typeof value.unit === 'string') {
      return [{ path, unit: value.unit, value: value.value }]
    }
    return Object.entries(value).flatMap(([key, member]) => within(member, `${path}.${key}`))
  }
  return sourceTokens(source).flatMap(([path, token]) => within(token.$value, path))
}
