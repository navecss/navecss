import type { Diagnostic } from './diagnostics-types.ts'
import type { ExtendMap } from './resolve.ts'

/**
 * The diagnostic texts, owned by the core. Every host prints
 * these bodies unchanged apart from its own prefix and frame.
 */
import { atomClassMap, type AtomDefinition, atoms } from '../atoms.ts'

export interface FormatOptions {
  readonly extend?: ExtendMap
}

/**
 * The line that closes the report of an unknown atom with no near candidate. It names the installed
 * file and not a URL, which could describe another version. `own` is the project's `extend` names.
 */
export function availableLine(own: readonly string[] = []): string {
  const ending = own.length === 0 ? '' : ` Your own: ${own.join(', ')}.`
  return `Available: every atom in node_modules/@navecss/core/ATOMS.md. An atom that sets a token is usually named after the CSS property, then the token: paddingContentMd, fontSizeSm.${ending}`
}

/**
Every currently-valid atom name, built-ins first (in definition order), then `extend`'s own (AC-14).
 */
function vocabulary(extend: ExtendMap): string[] {
  const extendKeys = new Set(Object.keys(extend))
  const names: string[] = []
  for (const [name, definition] of Object.entries(atoms as Record<string, AtomDefinition>)) {
    if (definition && !extendKeys.has(name)) names.push(name)
  }
  for (const [name, definition] of Object.entries(extend)) {
    if (definition) names.push(name)
  }
  return names
}

/**
True Damerau-Levenshtein distance (adjacent transpositions count as one edit), on normalized names.
 */
function distance(a: string, b: string): number {
  const d: number[][] = []
  for (let i = 0; i <= a.length; i++) d.push([i])
  for (let j = 0; j <= b.length; j++) d[0]![j] = j

  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let best = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, d[i - 2]![j - 2]! + 1)
      }
      d[i]![j] = best
    }
  }
  return d[a.length]![b.length]!
}

/**
Lowercased, `-`-stripped, with a leading `nave` prefix (from `nave-`) dropped, per the hint rule.
 */
function normalize(name: string): string {
  const lower = name.toLowerCase()
  const withoutPrefix = lower.startsWith('nave-') ? lower.slice(5) : lower
  return withoutPrefix.replaceAll('-', '')
}

interface Hint {
  readonly candidates: readonly string[]
  readonly camelCaseNote: boolean
}

/**
Every vocabulary name, grouped by its edit distance from `normalizedTyped`, plus the minimum distance seen.
 */
function groupByDistance(
  normalizedTyped: string,
  names: readonly string[],
): { byDistance: Map<number, string[]>; minDistance: number } {
  let minDistance = Infinity
  const byDistance = new Map<number, string[]>()
  for (const name of names) {
    const d = distance(normalizedTyped, normalize(name))
    if (!byDistance.has(d)) byDistance.set(d, [])
    byDistance.get(d)!.push(name)
    if (d < minDistance) minDistance = d
  }
  return { byDistance, minDistance }
}

/**
 * Whether the hint rule's camelCase sentence applies: a hyphenated input
 * that normalises to exactly one candidate, and that candidate is a
 * built-in atom (the only ones with a class at all — an extend atom's
 * sentence would either be wrong, a shadowed built-in's stale class, or
 * print "undefined"). An extend atom that shadows a built-in name owns the
 * candidate here (`vocabulary` lists the extend definition, not the
 * built-in one, once shadowed), so the sentence is about a class that
 * atom no longer has, even though the name is still in `atomClassMap`.
 */
function hasCamelCaseNote(
  typed: string,
  candidates: readonly string[],
  minDistance: number,
  extend: ExtendMap,
): boolean {
  if (minDistance !== 0 || candidates.length !== 1) return false
  if (!typed.includes('-')) return false
  const candidate = candidates[0]!
  const shadow = extend[candidate]
  if (shadow) return false
  return Object.hasOwn(atomClassMap, candidate)
}

/**
The hint rule: candidates at the minimum distance, when that distance is <= 2 and strictly below half the normalized typed name's length.
 */
function findHint(typed: string, extend: ExtendMap): Hint | undefined {
  const normalizedTyped = normalize(typed)
  const { byDistance, minDistance } = groupByDistance(normalizedTyped, vocabulary(extend))

  if (minDistance > 2 || minDistance >= normalizedTyped.length / 2) return undefined
  const candidates = byDistance.get(minDistance) ?? []
  if (candidates.length === 0) return undefined

  return { candidates, camelCaseNote: hasCamelCaseNote(typed, candidates, minDistance, extend) }
}

/**
 *
 */
function quoteList(items: readonly string[]): string {
  if (items.length === 1) return `"${items[0]}"`
  return `${items
    .slice(0, -1)
    .map((i) => `"${i}"`)
    .join(', ')} or "${items.at(-1)}"`
}

/**
 *
 */
function formatUnknownAtom(name: string, extend: ExtendMap): string {
  const first = `@nave: unknown atom "${name}".`
  const hint = findHint(name, extend)
  if (hint) {
    const camelCase = hint.camelCaseNote
      ? ` Atom names are camelCase; "${atomClassMap[hint.candidates[0] as keyof typeof atomClassMap]}" is its class.`
      : ''
    return `${first} Did you mean ${quoteList(hint.candidates)}?${camelCase}`
  }
  const own = Object.keys(extend).filter((key) => extend[key])
  return `${first} If it is an atom of your own, pass it in the extend option.\n${availableLine(own)}`
}

/**
 * The bare `@import`s that Nave's self-contained stylesheet answers: each names a stylesheet that
 * file holds in full, on the route that uses Nave's own token layer. `reset` and `atomic` are here
 * rather than sent to their own files because, linked alone, either would be the first layer the
 * page sees, ahead of the order statement.
 */
const ANSWERED_BY_STANDALONE: ReadonlySet<string> = new Set([
  '@navecss/core',
  '@navecss/core/atomic',
  '@navecss/core/layers',
  '@navecss/core/reset',
  '@navecss/core/standalone',
  '@navecss/tokens/css',
])

/**
 * The files a page links in place of a bare `@import` of Nave: their path inside an installed
 * package, and their URL on a CDN that serves npm, with the version left for the reader to fill in.
 * The paths are public contracts, frozen with the files.
 */
const STANDALONE_PATH = 'node_modules/@navecss/core/dist/standalone.css'
const STANDALONE_CDN_URL =
  'https://cdn.jsdelivr.net/npm/@navecss/core@<version>/dist/standalone.css'
const NO_TOKENS_PATH = 'node_modules/@navecss/core/dist/no-tokens.css'
const NO_TOKENS_CDN_URL = 'https://cdn.jsdelivr.net/npm/@navecss/core@<version>/dist/no-tokens.css'
const NO_COLORS_PATH = 'node_modules/@navecss/tokens/dist/no-colors.css'
const NO_COLORS_CDN_URL =
  'https://cdn.jsdelivr.net/npm/@navecss/tokens@<version>/dist/no-colors.css'

const BAD_PARENT_WORKAROUND =
  '. A directive here can be written `& { @nave ...; }` inside the group rule instead.'

/**
 *
 */
function formatBadParent(diagnostic: Diagnostic): string {
  const workaround = diagnostic.detail === 'nested-group' ? BAD_PARENT_WORKAROUND : ''
  return `@nave must be the direct child of a CSS rule selector block${workaround}`
}

/**
Every diagnostic whose text needs nothing beyond the diagnostic itself — no vocabulary, no hint.
 */
const FIXED_TEXTS: Readonly<
  Record<Exclude<Diagnostic['code'], 'unknown-atom' | 'bad-parent'>, (d: Diagnostic) => string>
> = {
  'bad-token': (d) =>
    `@nave: unexpected "${d.text ?? ''}"; a directive takes only atom names (separate atom names with spaces)`,
  'bare-import': (d) => {
    const specifier = d.text ?? ''
    const quoted = JSON.stringify(specifier)
    if (ANSWERED_BY_STANDALONE.has(specifier)) {
      return `@import ${quoted} names a package, so a browser cannot load it. Link Nave's self-contained stylesheet from the page instead, ahead of your own stylesheets: ${STANDALONE_PATH}, or ${STANDALONE_CDN_URL} with <version> replaced by the version you installed.`
    }
    if (specifier === '@navecss/core/no-tokens') {
      return `@import ${quoted} names a package, so a browser cannot load it. Link that entry's own file from the page instead, ahead of your own stylesheets: ${NO_TOKENS_PATH}, or ${NO_TOKENS_CDN_URL} with <version> replaced by the version you installed. Not the self-contained stylesheet: it holds Nave's token layer, which this entry leaves out.`
    }
    if (specifier === '@navecss/tokens/no-colors') {
      return `@import ${quoted} names a package, so a browser cannot load it. Link that entry's own file from the page instead, ahead of your own stylesheets: ${NO_COLORS_PATH}, or ${NO_COLORS_CDN_URL} with <version> replaced by the version you installed. Not Nave's self-contained stylesheet: it holds Nave's colours, which this entry leaves out.`
    }
    return `@import ${quoted} names no file relative to the output, so a browser cannot load it. Point it at a file the page can reach, by a path that works from the output or by a URL, or bundle the stylesheet.`
  },
  'has-block': () => '@nave: a directive with a {} block is not supported',
  'in-keyframes': () => '@nave cannot be used inside @keyframes',
  'missing-declarations': (d) =>
    `@nave: atom "${d.name ?? ''}" is registered without a declarations object`,
  'no-atom': () => '@nave: directive names no atom',
}

/**
 * `formatDiagnostic(diagnostic, options)`: the one text a host prints for
 * `diagnostic`, its own prefix/frame aside.
 */
export function formatDiagnostic(diagnostic: Diagnostic, options: FormatOptions = {}): string {
  if (diagnostic.code === 'unknown-atom')
    return formatUnknownAtom(diagnostic.name!, options.extend ?? {})
  if (diagnostic.code === 'bad-parent') return formatBadParent(diagnostic)
  return FIXED_TEXTS[diagnostic.code](diagnostic)
}
