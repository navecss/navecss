/**
 * Where a problem in a PostCSS tree is: the file, line and column its node was read from, mapped
 * back through the previous source map when that names a file for it. PostCSS works the same out
 * for the frame of an error or a warning, except that it reads a `null` source as a file named
 * `null`, and throws on a source past the end of the list, on a source it cannot make into a path
 * and on a map it cannot decode. `framedNode` gives it a node it frames at the place `placeOf`
 * gives instead.
 */
import type { Node } from 'postcss'

import path from 'node:path'
// Not a named import: in a browser bundle `node:url` is a stub, and a name imported from it stops
// the plugin from loading there.
import url from 'node:url'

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
  // Some servers put a line of their own ahead of a map's JSON, so it is read from the first
  // line that opens with a brace.
  const text = map.text ?? ''
  const json = text.slice(text.search(/^[\t ]*\{/m))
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
 * `point` as a source map counts it, the column from 0.
 */
function mapPosition(point: Point): Point {
  return { line: point.line, column: point.column - 1 }
}

/**
 * Whether the source the map reaches at `point` is one it lists as `null`.
 */
function isNullSource(input: Input, point: Point): boolean {
  const found = markedConsumer(input.map).originalPositionFor(mapPosition(point))
  return found.source.endsWith(NULL_SOURCE)
}

/**
 * `source` as a file name, resolved as PostCSS resolves it: against the previous map's own file.
 * As the map writes it where that cannot be made into a path.
 */
function fileOf(source: string, map: Input['map']): string {
  if (path.isAbsolute(source)) return source
  const { mapFile = `${path.resolve('.')}/` } = map as { readonly mapFile?: string }
  try {
    const base = url.pathToFileURL(mapFile)
    return url.fileURLToPath(new URL(source, base))
  } catch {
    return source
  }
}

/**
 * `input.origin()` from `start` to `end`, `undefined` where it throws.
 */
function originBetween(input: Input, start: Point, end?: Point): Origin | undefined {
  try {
    return input.origin(start.line, start.column, end?.line, end?.column)
  } catch {
    return undefined
  }
}

/**
 * What `originOf` answers where `input.origin()` throws, from the map's own reader: the mapped
 * position when it reaches a source, `undefined` when that source is `null` or past the end of
 * the list, `false` when it reaches none or the map cannot be decoded.
 */
function originFromMap(input: Input, point: Point): Origin | undefined {
  try {
    const found = input.map.consumer().originalPositionFor(mapPosition(point))
    if (!found.source) return false
    if (isNullSource(input, point)) return undefined
    const file = fileOf(found.source, input.map)
    return { line: found.line, column: found.column + 1, file, url: file } as Origin
  } catch (error) {
    // What the reader throws for a source past the end of the list.
    return (error as Error).message.startsWith('No element indexed by') ? undefined : false
  }
}

/**
 * Where the previous source map puts `point`: `false` when there is no map, it does not cover the
 * point or it cannot be decoded, `undefined` when it covers it and names no file for it.
 */
function originOf(input: Input, point: Point): Origin | undefined {
  const origin = originBetween(input, point)
  if (origin === undefined) return originFromMap(input, point)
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
 * gives. The view differs in what reading `source` answers and passes everything else through to
 * the node, so a consumer of a warning can clone, serialise or remove it.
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
  return new Proxy(node, {
    get: (target, key): unknown => (key === 'source' ? guarded : Reflect.get(target, key)),
  })
}
