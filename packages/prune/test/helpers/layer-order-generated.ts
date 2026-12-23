/**
 * Seeded routes with stylesheets outside their layouts and page, each written as a build in the
 * webpack key shape, and a model that reads every order Next.js can link a route's stylesheets in:
 * a `template` right after its layouts, a slot always, any other kind linked or not, anywhere
 * after its layouts. A template, a boundary or a slot is called an entry here. Not a test file and
 * registers no tests.
 */
import type { LayerOrder } from '@navecss/core/collect'

import { replayLayerOrder } from '@navecss/core/collect'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

import { SEVEN, STATEMENT } from './layer-order-placed.ts'

/**
 * A stylesheet, one object wherever it is listed again. A missing one is listed and not written.
 */
interface GeneratedSheet {
  readonly css: string
  readonly isMissing: boolean
  readonly name: string
}

type OtherKind = 'error' | 'loading' | 'slot' | 'template'

/**
 * A layout, the page, or an entry that is neither. `depth` is its segment: 0 is `app`, 1 is
 * `app/a`, 2 is `app/a/b`, and 3 is the page, which is in `app/a/b` too.
 */
interface GeneratedEntry {
  readonly depth: number
  readonly files: readonly GeneratedSheet[]
  readonly kind: 'layout' | 'page' | OtherKind
  readonly name: string
}

export interface GeneratedRoute {
  readonly chain: readonly GeneratedEntry[]
  readonly others: readonly GeneratedEntry[]
}

const SEGMENTS: readonly string[] = ['app', 'app/a', 'app/a/b', 'app/a/b']

const NAMES: readonly string[] = [
  'tokens',
  'reset',
  'atomic',
  'components',
  'components.consumer',
  'components.consumer',
  'overrides',
  'components.mine',
  'mine',
  'tokens.defaults',
]

/**
 * What a missing stylesheet can hold, each read in turn.
 */
const FILLINGS: readonly string[] = [
  '',
  '@layer overrides;',
  '@layer components.consumer{}',
  STATEMENT,
]

/**
 * The numbers of a seed, each from 0 up to 1 (mulberry32).
 */
function randomOf(seed: number): () => number {
  let state = seed
  return () => {
    state = Math.trunc(state + 0x6d_2b_79_f5)
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296
  }
}

/**
 * What the draws of one seed are made with.
 */
interface Draws {
  readonly random: () => number
  readonly pick: <Item>(items: readonly Item[]) => Item
}

/**
 * The draws of one seed.
 */
function drawsOf(seed: number): Draws {
  const random = randomOf(seed)
  return { random, pick: (items) => items[Math.floor(random() * items.length)]! }
}

/**
 * The first or the last part of the order statement.
 */
function halfStatement({ pick, random }: Draws): string {
  const count = 1 + Math.floor(random() * 6)
  return pick([
    `@layer ${SEVEN.slice(0, count).join(', ')};`,
    `@layer ${SEVEN.slice(count).join(', ')};`,
  ])
}

/**
 * One statement of a stylesheet: Nave's own, a plain rule, a conditional one, a half, or a block.
 */
function statementOf(draws: Draws): string {
  const { pick, random } = draws
  const drawn = random()
  if (drawn < 0.38) return STATEMENT
  if (drawn < 0.5) return '.x{color:red}'
  if (drawn < 0.57) return `@media print{${STATEMENT}}`
  if (drawn < 0.63) return `@media print{@layer ${pick(NAMES)}{.x{color:red}}}`
  if (drawn < 0.72) return halfStatement(draws)
  return `@layer ${pick(NAMES)}{.x{color:red}}`
}

/**
 * One or two new stylesheets, each missing with the given chance.
 */
function sheetsOf(draws: Draws, missing: number, names: () => string): GeneratedSheet[] {
  const { random } = draws
  return Array.from({ length: 1 + Math.floor(random() * 2) }, () => {
    const css = Array.from({ length: 1 + Math.floor(random() * 1.6) }, () => statementOf(draws))
    return { css: css.join(''), isMissing: random() < missing, name: names() }
  })
}

const unique = <Item>(items: readonly Item[]): Item[] => [...new Set(items)]

/**
 * The layouts of a route from its root layout's segment down, and its page half of the time.
 */
function chainOf(
  draws: Draws,
  root: number,
  layers: GeneratedSheet,
  names: () => string,
): GeneratedEntry[] {
  const { random } = draws
  const chain = [0, 1, 2]
    .filter((depth) => depth >= root && (depth === root || random() < 0.5))
    .map((depth): GeneratedEntry => {
      const first = random() < 0.45 ? [layers] : []
      const files = [...first, ...sheetsOf(draws, 0.03, names)]
      return { kind: 'layout', name: `${SEGMENTS[depth]}/layout`, depth, files }
    })
  if (random() < 0.5) {
    const files = sheetsOf(draws, 0.03, names)
    chain.push({ kind: 'page', name: `${SEGMENTS[3]}/page`, depth: 3, files })
  }
  return chain
}

/**
 * One entry: of a segment at or below the root layout's when it is a slot, of any otherwise.
 */
function otherOf(
  draws: Draws,
  place: {
    readonly chain: readonly GeneratedEntry[]
    readonly index: number
    readonly root: number
  },
  layers: GeneratedSheet,
  names: () => string,
): GeneratedEntry {
  const { pick, random } = draws
  const kind = pick<OtherKind>(['template', 'template', 'loading', 'error', 'error', 'slot'])
  const depth = pick(kind === 'slot' ? [0, 1, 2].filter((at) => at >= place.root) : [0, 0, 1, 2])
  const shared = random() < 0.2 ? pick(place.chain).files : []
  const first = random() < 0.35 ? [layers] : []
  const isOnlyShared = shared.length > 0 && random() < 0.6
  const files = unique([...first, ...shared, ...(isOnlyShared ? [] : sheetsOf(draws, 0.05, names))])
  const own = kind === 'slot' ? `@slot${place.index}/page` : kind
  return { kind, name: `${SEGMENTS[depth]}/${own}`, depth, files }
}

/**
 * `count` routes of a seed. A route that draws one kind twice in one segment is drawn again, since
 * a segment has one file of a kind.
 */
export function generatedRoutes(seed: number, count: number): GeneratedRoute[] {
  const draws = drawsOf(seed)
  const layers: GeneratedSheet = { css: STATEMENT, isMissing: false, name: 'layers' }
  const routes: GeneratedRoute[] = []
  while (routes.length < count) {
    let taken = 0
    const names = (): string => {
      taken += 1
      return `sheet-${taken}`
    }
    const root = draws.pick([0, 0, 1, 1, 2])
    const chain = chainOf(draws, root, layers, names)
    const others = Array.from({ length: 1 + Math.floor(draws.random() * 2.6) }, (_, index) =>
      otherOf(draws, { chain, index, root }, layers, names),
    )
    if (unique(others.map((entry) => entry.name)).length === others.length) {
      routes.push({ chain, others })
    }
  }
  return routes
}

/**
 * Writes the route as a finished build with a webpack manifest, and returns its directory.
 */
export function writeGenerated(route: GeneratedRoute): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'nave-generated-'))
  const page = path.join(dir, '.next/server/app/a/b')
  for (const directory of [page, path.join(dir, '.next/static'), path.join(dir, 'app')]) {
    mkdirSync(directory, { recursive: true })
  }
  const entryCSSFiles: Record<string, { path: string }[]> = {}
  for (const entry of [...route.chain, ...route.others]) {
    entryCSSFiles[path.join(dir, entry.name)] = entry.files.map(({ css, isMissing, name }) => {
      if (!isMissing) writeFileSync(path.join(dir, `.next/static/${name}.css`), css)
      return { path: `static/${name}.css` }
    })
  }
  writeFileSync(
    path.join(page, 'page_client-reference-manifest.js'),
    `globalThis.__RSC_MANIFEST=(globalThis.__RSC_MANIFEST||{});globalThis.__RSC_MANIFEST["/a/b/page"]=${JSON.stringify({ entryCSSFiles })};`,
  )
  return dir
}

/**
 * Removes a build `writeGenerated` wrote.
 */
export function removeGenerated(dir: string): void {
  rmSync(dir, { force: true, recursive: true })
}

/**
 * Every order the entries of a route can be linked in. An ordinary load links no `error` and every
 * `loading`; any other load links each of the two or does not.
 */
function placementsOf(route: GeneratedRoute, isOrdinary: boolean): GeneratedEntry[][] {
  const placed = (list: GeneratedEntry[], rest: readonly GeneratedEntry[]): GeneratedEntry[][] => {
    const [other, ...more] = rest
    if (other === undefined) return [list]
    const isAbsent = other.kind === 'error' || (!isOrdinary && other.kind === 'loading')
    const without = isAbsent ? placed(list, more) : []
    if (isOrdinary && other.kind === 'error') return without
    const first =
      list.findLastIndex((entry) => entry.kind === 'layout' && entry.depth <= other.depth) + 1
    const next = list.findIndex(
      (entry, index) => index >= first && (entry.kind === 'layout' || entry.kind === 'page'),
    )
    const last = next !== -1 && other.kind === 'template' ? next : list.length
    const places = Array.from({ length: last - first + 1 }, (_, index) => first + index)
    return [...without, ...places.flatMap((at) => placed(list.toSpliced(at, 0, other), more))]
  }
  return placed([...route.chain], route.others)
}

const read = new Map<string, LayerOrder['outcome']>()

/**
 * The order of the stylesheets, each read once, a missing one as `filling`.
 */
function outcomeOf(sheets: readonly GeneratedSheet[], filling: string): LayerOrder['outcome'] {
  const texts = sheets.map((sheet) => (sheet.isMissing ? filling : sheet.css))
  const key = texts.join('\0')
  const known = read.get(key)
  if (known !== undefined) return known
  const { outcome } = replayLayerOrder(texts.map((css) => ({ stylesheet: 'generated.css', css })))
  read.set(key, outcome)
  return outcome
}

/**
 * Whether the route's layers hold, or are inverted, wherever its stylesheets are linked, or that
 * depends on where.
 */
export function orderOf(
  route: GeneratedRoute,
  isOrdinary: boolean,
): 'holds' | 'inverted' | 'mixed' {
  const entries = [...route.chain, ...route.others]
  const hasMissing = entries.some((entry) => entry.files.some((sheet) => sheet.isMissing))
  const outcomes = new Set(
    placementsOf(route, isOrdinary).flatMap((list) => {
      const sheets = unique(list.flatMap((entry) => entry.files))
      return (hasMissing ? FILLINGS : ['']).map((filling) => outcomeOf(sheets, filling))
    }),
  )
  if (outcomes.size > 1) return 'mixed'
  return outcomes.has('inverted') ? 'inverted' : 'holds'
}
