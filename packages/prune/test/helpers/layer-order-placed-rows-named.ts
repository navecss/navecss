/**
 * The rows of a stylesheet a template, a boundary or a slot brings, continued from
 * `layer-order-placed-rows-own.ts`: the printed fix, which entries a listing names, a stylesheet an
 * entry shares, the build-level reason, and every fixture of all the rows. Not a test file and
 * registers no tests.
 */
import type { RouteSpec } from './layer-order-next.ts'
import type { Rows } from './layer-order-placed-rows.ts'
import type { Fixture, Said } from './layer-order-placed.ts'

import {
  BOUNDARY_FILE,
  CONSUMER_FILE,
  LAYERS_FILE,
  OVERRIDES_FILE,
  TOKENS_FILE,
} from './layer-order-next.ts'
import { selfOrderingRows } from './layer-order-placed-rows-own.ts'
import {
  aboveRows,
  countingRows,
  FAILURE_KINDS,
  fixture,
  INVERTED,
  LOAD_KINDS,
  MISSING_FILE,
  otherOf,
  placeRows,
  SHEETS,
  SHOP,
  UNKNOWN_KINDS,
  unreadRows,
} from './layer-order-placed-rows.ts'
import { sheet } from './layer-order-placed.ts'

/**
 * An entry above the root layout, whose stylesheet registers `components.consumer`, over a root
 * layout that registers the two token layers and `atomic` only: as written, with each of the two
 * steps of the printed fix alone, and with both.
 */
export function fixRows(): Rows {
  const steps = {
    i: { isListed: true, layout: [sheet('some')], own: [CONSUMER_FILE] },
    ii: { isListed: true, layout: [LAYERS_FILE, sheet('some')], own: [CONSUMER_FILE] },
    iii: { isListed: true, layout: [sheet('some')], own: [sheet('settled')] },
    iv: { isListed: false, layout: [LAYERS_FILE, sheet('some')], own: [sheet('settled')] },
  }
  return Object.fromEntries(
    Object.entries(steps).map(([row, { isListed, layout, own }]) => [
      row,
      ['template', 'loading', 'error', 'not-found', '@side/page'].map((kind) =>
        fixture(
          `app/${kind}`,
          '(g)/shop',
          { '(g)/layout': layout, [kind]: own },
          isListed ? [otherOf('/shop', `app/${kind}`)] : [],
        ),
      ),
    ]),
  )
}

const NAMED_ENTRIES: RouteSpec['entries'] = {
  template: [CONSUMER_FILE],
  'shop/loading': [CONSUMER_FILE],
  'shop/error': [BOUNDARY_FILE],
  'shop/not-found': [sheet('settled')],
  'shop/@side/page': [CONSUMER_FILE],
}

/**
 * Which reason a route gets when its layouts are out of order with only some of the seven and a
 * stylesheet is missing.
 */
function someOfSevenRows(): Rows {
  return {
    g: [
      fixture(
        'out of order with some of the seven, then a missing file, and no entry to place',
        'shop',
        { layout: [OVERRIDES_FILE, CONSUMER_FILE], 'shop/page': [MISSING_FILE] },
        [{ kind: 'some', listed: ['/shop'] }],
      ),
    ],
    h: [
      fixture(
        'out of order with some of the seven, then a missing file, then a layer',
        'shop',
        {
          layout: [OVERRIDES_FILE, CONSUMER_FILE],
          template: [MISSING_FILE],
          'shop/loading': [sheet('bare')],
        },
        [{ kind: 'missing', listed: [`/shop (${MISSING_FILE})`] }],
      ),
    ],
  }
}

/**
 * Which entries a listing names.
 */
export function namedRows(): Rows {
  return {
    a: [
      fixture(
        'all seven below the template',
        'shop',
        { ...NAMED_ENTRIES, 'shop/layout': [LAYERS_FILE] },
        [otherOf('/shop', 'app/template')],
      ),
    ],
    b: [
      fixture('all seven in the page', 'shop', { ...NAMED_ENTRIES, 'shop/page': [LAYERS_FILE] }, [
        otherOf('/shop', 'app/template', SHOP, 'app/shop/@side/page'),
      ]),
    ],
    c: [
      fixture(
        'the layouts are out of order with some of the seven, and the template completes them',
        'shop',
        { layout: [OVERRIDES_FILE, CONSUMER_FILE], template: [LAYERS_FILE] },
        [otherOf('/shop', 'app/template')],
      ),
    ],
    d: [
      fixture(
        'a route folder named error is not a failure file',
        'error',
        { 'error/page': INVERTED, 'error/template': [CONSUMER_FILE] },
        [otherOf('/error', 'app/error/template')],
      ),
    ],
    e: [
      fixture(
        'an inversion of some of the seven does not stop ahead of a failure file',
        'shop',
        { 'shop/page': [OVERRIDES_FILE, CONSUMER_FILE], 'shop/error': [CONSUMER_FILE] },
        [otherOf('/shop', 'app/shop/error')],
      ),
    ],
    f: [
      fixture(
        'a folder with an @ inside its name is not a slot',
        'a@b',
        { 'a@b/layout': [LAYERS_FILE], 'a@b/template': [CONSUMER_FILE] },
        [],
      ),
    ],
    ...someOfSevenRows(),
  }
}

/**
 * A stylesheet an entry shares with a layout or the page.
 */
export function sharedRows(): Rows {
  const X = sheet('shared')
  const shared = (
    name: string,
    dir: string,
    entries: RouteSpec['entries'],
    ...says: Said[]
  ): Fixture => ({
    ...fixture(name, dir, entries, says),
    sheets: { ...SHEETS, [X]: '@layer components.consumer {\n  .x {\n    color: red;\n  }\n}\n' },
  })
  return {
    i: [
      shared(
        'the page lists it too',
        'n',
        { template: [X], 'n/layout': [LAYERS_FILE], 'n/page': [X] },
        otherOf('/n', 'app/template'),
      ),
    ],
    ii: [
      shared('the root layout lists it after all seven', 'n', {
        layout: [LAYERS_FILE, X],
        template: [X],
        'n/layout': [LAYERS_FILE],
        'n/page': [X],
      }),
    ],
    above: [
      fixture(
        'the root layout lists it alone',
        'n',
        { layout: [sheet('two-names')], template: [sheet('two-names')] },
        [{ kind: 'some', listed: ['/n'] }],
      ),
    ],
  }
}

/**
 * The build-level reason, where the build's CSS holds an atom.
 */
export function buildLevelRows(): Rows {
  const version: Said = { kind: 'version', listed: [] }
  const ATOMS = {
    [sheet('atoms')]: '@layer atomic {\n  .nave-flex {\n    display: flex;\n  }\n}\n',
  }
  const shop = (name: string, page: readonly string[], own: string, ...says: Said[]): Fixture[] => [
    {
      ...fixture(name, 'shop', { 'shop/page': page, template: [own] }, says),
      sheets: { ...SHEETS, ...ATOMS },
    },
  ]
  return {
    a: shop(
      'the template registers all seven',
      [sheet('atoms')],
      LAYERS_FILE,
      otherOf('/shop', 'app/template'),
    ),
    b: shop(
      'the template is quiet',
      [sheet('atoms')],
      BOUNDARY_FILE,
      { kind: 'some', listed: ['/shop'] },
      version,
    ),
    c: shop(
      'the template registers two more',
      [TOKENS_FILE, sheet('atoms')],
      sheet('two-names'),
      otherOf('/shop', 'app/template'),
      version,
    ),
  }
}

/**
 * Every fixture of the rows, each named with the group and row it is of.
 */
export function everyPlacedFixture(): Fixture[] {
  const groups: Readonly<Record<string, Rows>> = {
    counting: countingRows(),
    unread: unreadRows(),
    place: placeRows([...LOAD_KINDS, ...FAILURE_KINDS]),
    above: aboveRows(),
    'self-ordering': selfOrderingRows(),
    named: namedRows(),
    shared: sharedRows(),
    unknown: placeRows(UNKNOWN_KINDS),
    'build level': buildLevelRows(),
    fix: fixRows(),
  }
  return Object.entries(groups).flatMap(([group, rows]) =>
    Object.entries(rows).flatMap(([row, fixtures]) =>
      fixtures.map((item) => ({ ...item, name: `${group} ${row}: ${item.name}` })),
    ),
  )
}
