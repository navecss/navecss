/**
 * Where a problem in a PostCSS tree is: the file, line and column its node was read from, mapped
 * back through the previous source map when that names a file for it. PostCSS works the same out
 * for the frame of an error or a warning, except where the map names no file: it reads a `null`
 * source as a file named `null`, and throws on a source past the end of the list. `framedNode`
 * gives it a node it frames at the processed position there instead.
 */
import type { Node } from 'postcss'

import { PROCESSED_BECAUSE, processedNote, withNote } from './directive/fold.ts'

type Input = NonNullable<Node['source']>['input']
type Origin = ReturnType<Input['origin']>

interface Point {
  readonly column: number
  readonly line: number
}

export interface NodePlace extends Point {
  readonly file: string
  /**
  Why the position is the processed stylesheet's own (`PROCESSED_BECAUSE`), when it is; `undefined` when it was mapped back.
   */
  readonly processedBecause: string | undefined
}

/**
 * What a `null` source is called in the marked copy of a map: no path can hold a NUL character.
 */
const NULL_SOURCE = '\0null'

/**
 * The marked copy of each previous map that has been asked about, so a stylesheet with many
 * problems reads its map once more and not once per problem.
 */
const markedConsumers = new WeakMap<Input['map'], ReturnType<Input['map']['consumer']>>()

/**
 * PostCSS's own reader over a copy of `map` that names each `null` source `NULL_SOURCE`. Reading
 * the map as written turns it into the name `null`, which a real file can have too.
 */
function markedConsumer(map: Input['map']): ReturnType<Input['map']['consumer']> {
  const known = markedConsumers.get(map)
  if (known !== undefined) return known
  // The line some servers put ahead of a map's JSON, which PostCSS's reader skips too.
  const json = (map.text ?? '').replace(/^\)\]\}'[^\n]*\n/, '')
  const marked = JSON.parse(json, (key, value: unknown) =>
    key === 'sources' && Array.isArray(value)
      ? value.map((source: unknown) => source ?? NULL_SOURCE)
      : value,
  ) as string
  const Consumer = map.consumer().constructor as new (
    map: string,
  ) => ReturnType<Input['map']['consumer']>
  const consumer = new Consumer(marked)
  markedConsumers.set(map, consumer)
  return consumer
}

/**
 * Whether the source the map reaches at `point` is one it lists as `null`.
 */
function isNullSource(input: Input, point: Point): boolean {
  const position = { line: point.line, column: point.column - 1 }
  return markedConsumer(input.map).originalPositionFor(position).source.endsWith(NULL_SOURCE)
}

/**
 * `input.origin()` from `start` to `end`, `undefined` where it throws: the map leads to a source it
 * does not list.
 */
function originBetween(input: Input, start: Point, end?: Point): Origin | undefined {
  try {
    return input.origin(start.line, start.column, end?.line, end?.column)
  } catch {
    return undefined
  }
}

/**
 * Where the previous source map puts `point`: `false` when there is no map or it does not cover
 * the point, `undefined` when it covers it and names no file for it.
 */
function originOf(input: Input, point: Point): Origin | undefined {
  const origin = originBetween(input, point)
  if (!origin || !/(?:^|\/)null$/.test(origin.url)) return origin
  return isNullSource(input, point) ? undefined : origin
}

/**
 * Where `node` is, or the character `index` of it. `undefined` when it carries no `source`, as a
 * node a plugin added may not.
 */
export function placeOf(node: Node, index: number | undefined): NodePlace | undefined {
  const input = node.source?.input
  if (input === undefined) return undefined
  const { column, line } = node.rangeBy(index === undefined ? {} : { index }).start
  const processed = { column, line, file: input.file ?? '<css input>' }
  // PostCSS types `map` as always there; it is unset when there is no previous map.
  if ((input.map as unknown) === undefined) {
    return { ...processed, processedBecause: PROCESSED_BECAUSE.noMap }
  }
  const origin = originOf(input, { column, line })
  if (origin === undefined) return { ...processed, processedBecause: PROCESSED_BECAUSE.noFile }
  if (origin === false) return { ...processed, processedBecause: PROCESSED_BECAUSE.notCovered }
  return {
    line: origin.line,
    column: origin.column,
    file: origin.file ?? origin.url,
    processedBecause: undefined,
  }
}

/**
 * `text` with the line that says its position is the processed one, when the map reaches it and
 * names no file for it. The other two reasons are only told in a report that names each file.
 */
export function withNoFileNote(text: string, place: NodePlace | undefined): string {
  if (place?.processedBecause !== PROCESSED_BECAUSE.noFile) return text
  return withNote(text, processedNote(place.file, place.processedBecause))
}

/**
 * `input` with an `origin()` that never throws and never names a `null` source: what PostCSS asks
 * when it frames an error.
 */
function guardedInput(input: Input): Input {
  const origin: Input['origin'] = (line, column, endLine, endColumn) => {
    const start = originOf(input, { line, column })
    if (!start) return false
    if (endLine === undefined || endColumn === undefined) return start
    return originBetween(input, { line, column }, { line: endLine, column: endColumn }) ?? start
  }
  return Object.create(input, { origin: { value: origin } }) as Input
}

/**
 * The node to have PostCSS frame an error or a warning at `node` with: `node` itself, or, where
 * PostCSS would throw or name a `null` source, a view of it that is framed at the place `placeOf`
 * gives. Everything else about the view is the node's own.
 */
export function framedNode<T extends Node>(node: T, index: number | undefined): T {
  const source = node.source
  if (source === undefined || (source.input.map as unknown) === undefined) return node
  const { end, start } = node.rangeBy(index === undefined ? {} : { index })
  const isFramedRight =
    originOf(source.input, start) !== undefined &&
    originBetween(source.input, start, end) !== undefined
  if (isFramedRight) return node
  const guarded = { ...source, input: guardedInput(source.input) }
  return Object.create(node, { source: { value: guarded, enumerable: true } }) as T
}
