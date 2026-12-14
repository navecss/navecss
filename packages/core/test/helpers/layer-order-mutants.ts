/**
 * Scratch readers for the layer order criteria: each is wrong in one stated way, and the rows that
 * name it show they turn it red. None is shipped. Most wrap the real reader and change what it is
 * given or what it returns, so each differs from it in the one way its name says.
 */
import type {
  LayerCount,
  LayerOrder,
  LayerOrderEntry,
  LayerOrderOptions,
} from '../../src/collect.ts'

import { replayLayerOrder } from '../../src/collect.ts'
import { layersStatement } from './astro-readme.ts'

export type Reader = (
  entries: readonly LayerOrderEntry[],
  options?: LayerOrderOptions,
) => LayerOrder

export const NAVE_NAMES = [
  'tokens.defaults',
  'tokens.presets',
  'reset',
  'atomic',
  'components.nave',
  'components.consumer',
  'overrides',
] as const

const NAVE_RELATED = new Set<string>([...NAVE_NAMES, 'components', 'tokens'])

const HOLDS: LayerOrder = { outcome: 'holds', count: 'none', registered: [] }

/**
 * `entries` with `change` applied to the text of each readable one.
 */
function mapTexts(
  entries: readonly LayerOrderEntry[],
  change: (css: string) => string,
): LayerOrderEntry[] {
  return entries.map((entry) => ('css' in entry ? { ...entry, css: change(entry.css) } : entry))
}

/**
 * The texts of `entries`, unreadable ones as `undefined`.
 */
function textOf(entry: LayerOrderEntry): string | undefined {
  return 'css' in entry ? entry.css : undefined
}

/**
 * Text with comments removed and whitespace folded.
 */
export function folded(css: string): string {
  return css
    .replaceAll(/\/\*[\s\S]*?\*\//g, '')
    .replaceAll(/\s+/g, ' ')
    .replaceAll(/\s*([,;{}])\s*/g, '$1')
    .trim()
}

/**
 * M-bytes: looks for the seven-name statement's text in the first stylesheet that declares a
 * layer, and says "inverted" when it is not there.
 */
export const mBytes: Reader = (entries) => {
  const statement = folded(layersStatement())
  const first = entries.map((entry) => textOf(entry)).find((css) => css?.includes('@layer'))
  if (first === undefined) return HOLDS
  return folded(first).includes(statement)
    ? HOLDS
    : { outcome: 'inverted', count: 'some', registered: [], layer: '?', stylesheet: '?' }
}

/**
 * M-chunk: reads each stylesheet alone and says "inverted" when one declares a layer without the
 * statement first.
 */
export const mChunk: Reader = (entries) => {
  const statement = folded(layersStatement())
  for (const entry of entries) {
    const css = textOf(entry)
    if (!css?.includes('@layer')) continue
    const text = folded(css).replaceAll(/@import[^;]*;/g, '')
    if (!text.startsWith(statement))
      return {
        outcome: 'inverted',
        count: 'some',
        registered: [],
        layer: '?',
        stylesheet: entry.stylesheet,
      }
  }
  return HOLDS
}

const TRANSPARENT = /^\s*@(?:media|supports|container|scope)\b[^{]*\{/

/**
 * The index of the `}` that closes the block opened at `open`.
 */
function blockEnd(css: string, open: number): number {
  let depth = 0
  for (let end = open; end < css.length; end += 1) {
    if (css[end] === '{') depth += 1
    if (css[end] === '}') depth -= 1
    if (depth === 0) return end
  }
  return css.length - 1
}

/**
 * The text of `css` with every top-level block whose prelude `isSkipped` matches removed, braces
 * balanced.
 */
function withoutBlocks(css: string, isSkipped: (prelude: string) => boolean): string {
  let out = ''
  let index = 0
  let open = css.indexOf('{')
  while (open !== -1) {
    const statementStart = Math.max(css.lastIndexOf(';', open), css.lastIndexOf('}', open)) + 1
    const start = Math.max(statementStart, index)
    const end = blockEnd(css, open)
    out += css.slice(index, start)
    if (!isSkipped(`${css.slice(start, open)}{`)) out += css.slice(start, end + 1)
    index = end + 1
    open = css.indexOf('{', index)
  }
  return out + css.slice(index)
}

/**
 * M-transparent: skips a `@layer` inside `@media`, `@supports`, `@container`, `@scope` and a nested
 * style rule, by dropping those blocks before reading.
 */
export const mTransparent: Reader = (entries, options) =>
  replayLayerOrder(
    mapTexts(entries, (css) =>
      withoutBlocks(
        css,
        (prelude) => TRANSPARENT.test(prelude) || !prelude.trimStart().startsWith('@'),
      ),
    ),
    options,
  )

/**
 * M-lawful: says "inverted" for any name that is not one of Nave's registered before all seven of
 * Nave's are, as if a consumer's own name first were an inversion.
 */
export const mLawful: Reader = (entries, options) => {
  const seen = new Set<string>()
  for (const entry of entries) {
    const early = layerNamesOf(entry).find((name) => isEarlyForeign(name, seen))
    if (early !== undefined)
      return {
        outcome: 'inverted',
        count: 'some',
        registered: [],
        layer: early,
        stylesheet: entry.stylesheet,
      }
  }
  return replayLayerOrder(entries, options)
}

/**
 * Every name a `@layer` rule of `entry` names, in text order.
 */
function layerNamesOf(entry: LayerOrderEntry): string[] {
  return (textOf(entry) ?? '')
    .matchAll(/@layer\s+([^{;]+)/g)
    .flatMap((match) => match[1]!.split(',').map((part) => part.trim()))
    .toArray()
}

/**
 * Whether `name` is not Nave's and comes before all seven of Nave's are seen; records Nave's.
 */
function isEarlyForeign(name: string, seen: Set<string>): boolean {
  if (NAVE_RELATED.has(name)) {
    seen.add(name)
    return false
  }
  return NAVE_NAMES.some((nave) => !seen.has(nave))
}

/**
 * M-last: matches a layer by its last segments, so `vendor.overrides`, and a Nave name inside a
 * block of the consumer's own layer, count as Nave's.
 */
export const mLast: Reader = (entries, options) =>
  replayLayerOrder(
    mapTexts(entries, (css) =>
      css
        .replaceAll(
          /@layer\s+(?!tokens\b|components\b|reset\b|atomic\b|overrides\b)[\w-]+\s*\{/g,
          '@supports (display: block) {',
        )
        .replaceAll(
          /\b(?!components\.|tokens\.)[\w-]+\.((?:components\.)?(?:overrides|reset|atomic|nave|consumer))\b/g,
          '$1',
        ),
    ),
    options,
  )

/**
 * M-order: says "cannot tell" for any unreadable entry, wherever it sits.
 */
export const mOrder: Reader = (entries, options) => {
  const unreadable = entries.find((entry) => !('css' in entry))
  const read = replayLayerOrder(entries, options)
  return unreadable === undefined
    ? read
    : {
        outcome: 'cannot-tell',
        count: read.count,
        registered: read.registered,
        stylesheet: unreadable.stylesheet,
      }
}

/**
 * M-skip-import: ignores every `@import` inside a text.
 */
export const mSkipImport: Reader = (entries, options) =>
  replayLayerOrder(
    mapTexts(entries, (css) => css.replaceAll(/@import[^;]*;/g, '')),
    options,
  )

/**
 * M-count-all-imports: treats every external `@import` as unreadable, even one after rules, by
 * moving each to the top of its text, where the reader counts it.
 */
export const mCountAllImports: Reader = (entries, options) =>
  replayLayerOrder(
    mapTexts(entries, (css) => {
      const imports = css.match(/@import\s+url\(['"]?(?:https?:)?\/\/[^;]*;/g) ?? []
      let rest = css
      for (const rule of imports) rest = rest.replace(rule, '')
      return `${imports.join('\n')}\n${rest}`
    }),
    options,
  )

/**
 * The real reader's result with `conditions` changed by `change` on an inverted outcome.
 */
function withConditions(
  read: LayerOrder,
  change: (conditions: readonly string[]) => readonly string[] | undefined,
): LayerOrder {
  if (read.outcome !== 'inverted') return read
  const { conditions, ...rest } = read
  const changed = change(conditions ?? [])
  return changed === undefined || changed.length === 0 ? rest : { ...rest, conditions: changed }
}

/**
 * M-reader-drops: returns no condition.
 */
export const mReaderDrops: Reader = (entries, options) =>
  withConditions(replayLayerOrder(entries, options), () => [])

/**
 * M-inner-only: returns only the innermost condition.
 */
export const mInnerOnly: Reader = (entries, options) =>
  withConditions(replayLayerOrder(entries, options), (conditions) => conditions.slice(-1))

/**
 * A reader that counts the names a page mentions anywhere in its text, comments included, rather
 * than the names it registers.
 */
export const mMentions: Reader = (entries, options) => {
  const read = replayLayerOrder(entries, options)
  const text = entries.map((entry) => textOf(entry)).join('\n')
  const mentioned = NAVE_NAMES.filter((name) => text.includes(name)).length
  return { ...read, count: countFor(mentioned) }
}

/**
 * The count a number of Nave's names makes.
 */
function countFor(names: number): LayerCount {
  if (names === NAVE_NAMES.length) return 'all'
  return names === 0 ? 'none' : 'some'
}
