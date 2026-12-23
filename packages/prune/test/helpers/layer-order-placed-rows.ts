/**
 * The rows of a stylesheet a template, a boundary or a slot brings, as fixtures: what makes a
 * stylesheet count, and where it is placed. The rows of an entry that orders itself are in
 * `layer-order-placed-rows-own.ts`, and the others in `layer-order-placed-rows-named.ts`. Not a test
 * file and registers no tests.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import type { RouteSpec } from './layer-order-next.ts'
import type { Fixture, Said } from './layer-order-placed.ts'
import type { Project } from './project.ts'

import { CONSUMER_FILE, FONTS_URL, LAYERS_FILE, OVERRIDES_FILE } from './layer-order-next.ts'
import { SEVEN, sheet, STATEMENT } from './layer-order-placed.ts'

/**
 * The stylesheets of these fixtures, over those every build writes.
 */
export const SHEETS: Readonly<Record<string, string>> = {
  [sheet('again')]:
    '@layer overrides {\n  .a {\n    color: red;\n  }\n}\n@layer components.mine {}\n',
  [sheet('bare')]: '@layer components {\n  .b {\n    color: red;\n  }\n}\n',
  [sheet('external')]: `@import url('${FONTS_URL}');\n.e {\n  color: red;\n}\n`,
  [sheet('external-late')]: `${STATEMENT}\n@import url('${FONTS_URL}');\n.e {\n  color: red;\n}\n`,
  [sheet('half')]: `@layer ${SEVEN.slice(0, 4).join(', ')};\n`,
  [sheet('media-seven')]: `@media print {\n  ${STATEMENT}\n}\n`,
  [sheet('relative')]: "@import url('//fonts.example/a.css');\n",
  [sheet('reordered')]: `@layer overrides, ${SEVEN.slice(0, 6).join(', ')};\n`,
  [sheet('settled')]:
    `${STATEMENT}\n@layer components.consumer {\n  .s {\n    color: red;\n  }\n}\n`,
  [sheet('six')]: `@layer ${SEVEN.slice(0, 6).join(', ')};\n`,
  [sheet('some')]:
    '@layer tokens.defaults, tokens.presets;\n@layer atomic {\n  .h {\n    display: none;\n  }\n}\n',
  [sheet('two-names')]:
    '@layer components.consumer {\n  .t {\n    color: red;\n  }\n}\n@layer overrides {\n  .t {\n    color: blue;\n  }\n}\n',
}

export const MISSING_FILE = sheet('gone')

export const INVERTED: readonly string[] = [OVERRIDES_FILE, LAYERS_FILE]

/**
 * The kinds of file that are not a failure's: each as an entry of a segment.
 */
export const LOAD_KINDS: readonly string[] = [
  'template',
  'loading',
  '@side/page',
  '@side/layout',
  '@side/default',
  '@side/error',
  '@side/deep/page',
  'sidebar',
  'default',
]

/**
 * The kinds an ordinary load never links, outside a slot.
 */
export const FAILURE_KINDS: readonly string[] = [
  'error',
  'forbidden',
  'global-error',
  'not-found',
  'unauthorized',
]

/**
 * Kinds this package has no name for.
 */
export const UNKNOWN_KINDS: readonly string[] = ['sidebar', 'instrumentation-ui', '@x/panel']

/**
 * The stop of a route whose layers `INVERTED` puts out of order.
 */
export function stopOf(route: string, layout: string): Said {
  return { kind: 'inversion', route, layout, layer: 'overrides', stylesheet: OVERRIDES_FILE }
}

/**
 * The listing of one route under the reason of an entry, naming the entries.
 */
export function otherOf(route: string, ...entries: readonly string[]): Said {
  return { kind: 'other', listed: [`${route} (${entries.join(', ')})`] }
}

/**
 * One fixture of a single route at `dir`, with what each of its entries lists.
 */
export function fixture(
  name: string,
  dir: string,
  entries: RouteSpec['entries'],
  says: readonly Said[],
): Fixture {
  return { name, routes: [{ dir, entries }], sheets: SHEETS, says }
}

/**
 * A row: its letter, and its fixtures.
 */
export type Rows = Readonly<Record<string, readonly Fixture[]>>

export const SHOP = 'app/shop/loading'

/**
 * Which stylesheets count: `/shop`, whose page is out of order, and a `loading` with one
 * stylesheet.
 */
export function countingRows(): Rows {
  const ENTRY = sheet('entry')
  const shop = (name: string, css: string | undefined, said: Said): Fixture => ({
    ...fixture(name, 'shop', { 'shop/page': INVERTED, 'shop/loading': [ENTRY] }, [said]),
    sheets: css === undefined ? SHEETS : { ...SHEETS, [ENTRY]: css },
  })
  const stops = (css: string): Fixture => shop(css, css, stopOf('/shop', 'app/layout'))
  const listed = (css: string): Fixture => shop(css, css, otherOf('/shop', SHOP))
  // Lists the stylesheet under a key the check does not read.
  const withoutPath = (project: Project): void => {
    const file = path.join(project.dir, '.next/server/app/shop/page_client-reference-manifest.js')
    const text = readFileSync(file, 'utf8')
    writeFileSync(
      file,
      text.replaceAll(`"path":"${ENTRY}"`, () => `"href":"${ENTRY}"`),
    )
  }
  return {
    a: [stops('.plain {\n  color: red;\n}\n')],
    b: [
      stops('@layer base {\n  .b {\n    color: red;\n  }\n}\n'),
      stops('@layer mine.deep {\n  .b {\n    color: red;\n  }\n}\n'),
      stops('@layer {\n  .b {\n    color: red;\n  }\n}\n'),
    ],
    c: [listed('@layer components {\n  .c {\n    color: red;\n  }\n}\n')],
    d: [listed('@layer tokens {\n  :root {\n    --mine: red;\n  }\n}\n')],
    e: [listed('@layer components.mine {}\n'), listed('@layer tokens.mine {}\n')],
    f: SEVEN.map((name) => listed(`@layer ${name} {}\n`)),
    g: [
      listed('@media print {\n  @layer overrides {}\n}\n'),
      listed('@supports (display: grid) {\n  @layer overrides {}\n}\n'),
      listed('@container (width > 1px) {\n  @layer overrides {}\n}\n'),
      listed('@supports (display: grid) {\n  @media print {\n    @layer overrides {}\n  }\n}\n'),
    ],
    h: [shop('missing', undefined, { kind: 'missing', listed: [`/shop (${ENTRY})`] })],
    i: [
      shop('external', SHEETS[sheet('external')], {
        kind: 'external',
        listed: [`/shop (${FONTS_URL})`],
      }),
    ],
    j: [
      {
        ...shop('no path', undefined, {
          kind: 'missing',
          listed: [`/shop ((an item with no path: {"href":"${ENTRY}","inlined":false}))`],
        }),
        prepare: withoutPath,
      },
    ],
  }
}

/**
 * A missing or external stylesheet of an entry: `/shop`, whose page registers all seven and whose
 * root layout lists nothing.
 */
export function unreadRows(): Rows {
  const shop = (
    name: string,
    entries: RouteSpec['entries'],
    ...says: readonly Said[]
  ): Fixture[] => [fixture(name, 'shop', { 'shop/page': [LAYERS_FILE], ...entries }, says)]
  const missing: Said = { kind: 'missing', listed: [`/shop (${MISSING_FILE})`] }
  const relative: Said = { kind: 'external', listed: ['/shop (//fonts.example/a.css)'] }
  return {
    a: shop('a missing file', { 'shop/loading': [MISSING_FILE] }, missing),
    b: shop(
      'an external import',
      { template: [sheet('external')] },
      { kind: 'external', listed: [`/shop (${FONTS_URL})`] },
    ),
    c: shop('all seven, then a missing file', { 'shop/loading': [LAYERS_FILE, MISSING_FILE] }),
    d: shop('all seven, then an external import', { 'shop/loading': [sheet('external-late')] }),
    e: shop(
      'a layer first, then a missing file',
      { template: [CONSUMER_FILE], 'shop/loading': [MISSING_FILE] },
      otherOf('/shop', 'app/template'),
    ),
    f: shop(
      'a missing file first, then a layer',
      { template: [MISSING_FILE], 'shop/loading': [CONSUMER_FILE] },
      missing,
    ),
    g: shop('all seven above', { layout: [LAYERS_FILE], 'shop/loading': [MISSING_FILE] }),
    h: shop('no scheme', { 'shop/loading': [sheet('relative')] }, relative),
  }
}

/**
 * Where an entry sits in the fixtures of a place: the route `/shop/cart`, the entry's segment, the
 * layouts at or above it and those below it.
 */
interface Place {
  readonly name: string
  readonly segment: string
  readonly above: readonly string[]
  readonly below: readonly string[]
}

export const PLACES: readonly Place[] = [
  {
    name: 'at the root',
    segment: '',
    above: ['layout'],
    below: ['shop/layout', 'shop/cart/layout'],
  },
  {
    name: 'nested',
    segment: 'shop/',
    above: ['layout', 'shop/layout'],
    below: ['shop/cart/layout'],
  },
]

export const CART = 'shop/cart'
export const CART_PAGE = 'shop/cart/page'

/**
 * Where an entry whose stylesheet registers `components.consumer` only is placed, for the kinds
 * given, at the root and in a nested segment.
 */
export function placeRows(kinds: readonly string[]): Rows {
  const rows: Record<string, Fixture[]> = { a: [], b: [], c: [], d: [], e: [], f: [], g: [] }
  for (const place of PLACES) {
    const own = kinds.filter((kind) => kind !== 'global-error' || place.segment === '')
    for (const kind of own) {
      const entry = `${place.segment}${kind}`
      const isFailure = FAILURE_KINDS.includes(kind)
      const add = (row: string, chain: RouteSpec['entries'], ...says: readonly Said[]): void => {
        const name = `${kind} ${place.name}, ${JSON.stringify(chain)}`
        rows[row]!.push(fixture(name, CART, { ...chain, [entry]: [CONSUMER_FILE] }, says))
      }
      const listed = otherOf('/shop/cart', `app/${entry}`)
      for (const layout of place.above) {
        add('a', { [layout]: INVERTED }, stopOf('/shop/cart', `app/${layout}`))
        add('c', { [layout]: [LAYERS_FILE] })
        add('d', { [layout]: [LAYERS_FILE], [CART_PAGE]: [sheet('again')] })
        add('e', { [layout]: [sheet('media-seven')], [CART_PAGE]: [LAYERS_FILE] }, listed)
        add('g', { [layout]: [sheet('half')], [CART_PAGE]: [LAYERS_FILE] }, listed)
      }
      for (const deeper of [...place.below, CART_PAGE]) {
        const layout = deeper === CART_PAGE ? 'app/layout' : `app/${deeper}`
        add('b', { [deeper]: INVERTED }, isFailure ? stopOf('/shop/cart', layout) : listed)
        add('f', { [deeper]: [LAYERS_FILE] }, listed)
      }
    }
  }
  return rows
}

/**
 * An entry above the root layout, which has no layout above it, under a route group and under a
 * dynamic segment.
 */
export function aboveRows(): Rows {
  const rows: Record<string, Fixture[]> = { a: [], b: [], c: [], d: [], e: [] }
  for (const [group, route] of [
    ['(g)', '/shop'],
    ['[lang]', '/[lang]/shop'],
  ] as const) {
    const layout = `${group}/layout`
    for (const kind of [...LOAD_KINDS, ...FAILURE_KINDS]) {
      const listed = otherOf(route, `app/${kind}`)
      const stops = FAILURE_KINDS.includes(kind) ? stopOf(route, `app/${layout}`) : listed
      const add = (
        row: string,
        above: readonly string[],
        own: readonly string[],
        said?: Said,
      ): void => {
        rows[row]!.push(
          fixture(
            `app/${kind} over app/${layout}`,
            `${group}/shop`,
            { [layout]: above, [kind]: own },
            said === undefined ? [] : [said],
          ),
        )
      }
      add('a', INVERTED, [CONSUMER_FILE], stops)
      add('b', [LAYERS_FILE], [CONSUMER_FILE], listed)
      add('c', [LAYERS_FILE], [sheet('settled')])
      add('d', INVERTED, [sheet('settled')], stops)
      add('e', INVERTED, INVERTED, stops)
    }
  }
  return rows
}
