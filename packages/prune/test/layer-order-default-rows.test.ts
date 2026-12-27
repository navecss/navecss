/**
 * A stylesheet that a template, a boundary or a slot brings is judged: it is ignored when it
 * registers none of Nave's names or their parents, and any other counts as one the build cannot
 * read, placed right after the layouts above it. Each row is a set of synthetic builds in both
 * bundlers' key shapes, checked under both values of `uncheckedLayerOrder`, and what the check
 * returns is compared whole.
 */
import { describe, expect, it } from 'vitest'

import type { Rows } from './helpers/layer-order-placed-rows.ts'

import { checkLayerOrder } from '../src/layer-order.ts'
import { SHAPES } from './helpers/layer-order-next.ts'
import { registerParity } from './helpers/layer-order-parity.ts'
import {
  buildLevelRows,
  fixRows,
  namedRows,
  sharedRows,
} from './helpers/layer-order-placed-rows-named.ts'
import { selfOrderingRows } from './helpers/layer-order-placed-rows-own.ts'
import { slotRows } from './helpers/layer-order-placed-rows-slot.ts'
import {
  aboveRows,
  countingRows,
  FAILURE_KINDS,
  LOAD_KINDS,
  otherOf,
  placeRows,
  UNKNOWN_KINDS,
  unreadRows,
} from './helpers/layer-order-placed-rows.ts'
import { buildFixture, differences, expectedCheck } from './helpers/layer-order-placed.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'

registerIsolation()
registerParity()

/**
 * Registers a test per row, each comparing every fixture of the row.
 */
function registerRows(id: string, rows: Rows, says: Readonly<Record<string, string>>): void {
  it(`${id}: the rows hold the letters this file describes, each with fixtures`, () => {
    expect(Object.keys(rows)).toEqual(Object.keys(says))
    for (const fixtures of Object.values(rows)) expect(fixtures.length).toBeGreaterThan(0)
  })

  it.each(Object.entries(says))(`${id}: row %s, %s`, (row) => {
    expect(differences(rows[row]!)).toEqual({})
  })
}

describe('a stylesheet is ignored only when it is quiet, and a parent’s name is enough to count', () => {
  registerRows('AC-layer-order-default-01', countingRows(), {
    a: 'plain rules are ignored, so the inverted page stops the build',
    b: 'layers that are none of Nave’s names or parents are ignored, so the page stops the build',
    c: 'a bare components counts, so the route is listed',
    d: 'a bare tokens counts, so the route is listed',
    e: 'a sublayer of a parent counts, so the route is listed',
    f: 'each of the seven names counts, so the route is listed',
    g: 'a name under a condition counts, so the route is listed',
    h: 'a missing file counts, and is listed as missing',
    i: 'an import from another site counts, and is listed with its URL',
    j: 'an item with no path counts, and is listed as missing',
  })
})

describe('a missing or external stylesheet of an entry is listed under its own reason', () => {
  registerRows('AC-layer-order-default-01', unreadRows(), {
    a: 'a missing file is listed as missing and not under the entry’s reason',
    b: 'an import from another site is listed with its URL',
    c: 'a missing file after all seven changes nothing',
    d: 'an import from another site after all seven changes nothing',
    e: 'a layer placed ahead of a missing file is the one reason listed',
    f: 'a missing file placed ahead of a layer is the one reason listed',
    g: 'a missing file below all seven changes nothing',
    h: 'an import with no scheme is external and is listed with its URL',
  })
})

const PLACE_ROWS = {
  a: 'an inversion in a layout at or above the entry’s segment stops the build',
  b: 'an inversion below the place stops the build past a failure file, and is listed past any other',
  c: 'all seven registered above the place silence the entry',
  d: 'all seven above silence the entry when the page registers names again',
  e: 'all seven above only under a condition leave the entry listed',
  f: 'all seven registered only below the place leave the entry listed',
  g: 'some of the seven above the place leave the entry listed',
} as const

describe('an entry’s stylesheet is placed right after the layouts at or above its segment', () => {
  registerRows(
    'AC-layer-order-default-02',
    placeRows([...LOAD_KINDS, ...FAILURE_KINDS]),
    PLACE_ROWS,
  )
})

describe('an entry above the root layout has no layout above it', () => {
  registerRows('AC-layer-order-default-02', aboveRows(), {
    a: 'an inverted root layout under a failure file stops the build, and is listed under any other',
    b: 'an entry that registers one name is listed though the root layout registers all seven',
    c: 'an entry that orders itself is silent over a root layout that registers all seven',
    d: 'an entry that orders itself over an inverted root layout is listed, or stops for a failure file',
    e: 'an entry that lists the inverted layout’s own files is listed, or stops for a failure file',
  })
})

describe('an entry that orders itself is dropped only on a chain that does too, or registers nothing', () => {
  registerRows('AC-layer-order-default-02', selfOrderingRows(), {
    h1: 'one stylesheet that opens with the statement is dropped',
    h1x: 'the same is listed on a chain of token layers or of a bare parent only',
    h2: 'two stylesheets that order themselves together are dropped',
    h3: 'the same two the other way round are listed',
    h4: 'it is listed on a chain that holds and registers two names only',
    h5: 'an inversion at or above it stops the build',
    h6: 'an inversion below a template is listed, and below an error stops the build',
    h7: 'all seven under a condition, in another order, or one short of them, are listed',
    h8: 'of two entries the listing names the one that does not order itself',
  })
})

describe('above the root layout both steps of the printed fix clear the listing, and neither does alone', () => {
  registerRows('AC-layer-order-default-08', fixRows(), {
    i: 'as written it is listed',
    ii: 'the layers first in the root layout alone leave it listed',
    iii: 'its own stylesheet opened with the layers alone leaves it listed',
    iv: 'both together silence it',
  })
})

describe('the listing names each entry that would list the route on its own', () => {
  registerRows('AC-layer-order-default-03', namedRows(), {
    a: 'with all seven in the nested layout only the template is named',
    b: 'with all seven in the page the template, the loading and the slot are named',
    c: 'layouts out of order with some of the seven, a template that completes them, names the template',
    d: 'a route folder named error is judged as any other',
    e: 'an inversion of some of the seven stops nothing when only a failure file follows',
    f: 'a folder name that holds an @ is not a slot',
    g: 'with no entry to place, layouts out of order with some of the seven keep that reason',
    h: 'of two stylesheets not read, the first gives the reason',
  })

  it.each(SHAPES)(
    'AC-layer-order-default-03: a slot’s own manifest that repeats the route gives its listing once (%s)',
    (shape) => {
      const [fixture] = namedRows().a!
      const [route] = fixture!.routes
      const slot = { ...route!, dir: 'shop/@side' }
      const project = buildFixture({ ...fixture!, routes: [route!, slot] }, shape)

      expect(checkLayerOrder(project.dir, '.next')).toEqual(
        expectedCheck([otherOf('/shop', 'app/template')], 'warn'),
      )
    },
  )

  it('AC-layer-order-default-03: a listing is never without a name, when the entry that comes first is a failure file and the next one has a missing stylesheet', () => {
    const [fixture] = placeRows(['error']).b!
    const [route] = fixture!.routes
    const entries = { ...route!.entries, loading: ['static/chunks/not-there.css'] }
    const both = {
      ...fixture!,
      routes: [{ ...route!, entries }],
      says: [otherOf('/shop/cart', 'app/error')],
    }

    expect(differences([both])).toEqual({})
  })
})

describe('a stylesheet shared with a deeper layout or the page stays the entry’s', () => {
  registerRows('AC-layer-order-default-04', sharedRows(), {
    i: 'a template’s stylesheet the page lists too is listed with the template',
    ii: 'the same one is silent when the root layout lists it after all seven',
    above: 'one the root layout alone lists is that layout’s, and no entry is named',
  })
})

describe('an entry of a kind this package has never heard of is judged as a template is', () => {
  registerRows('AC-layer-order-default-05', placeRows(UNKNOWN_KINDS), PLACE_ROWS)

  it('AC-layer-order-default-05: a quiet stylesheet of such an entry leaves the route as if the entry were absent', () => {
    const quiet = Object.values(placeRows(UNKNOWN_KINDS)).flatMap((fixtures) =>
      fixtures.map((fixture) => {
        const [route] = fixture.routes
        const chain = Object.entries(route!.entries).filter(([entry]) =>
          /(?:^|\/)(?:layout|page)$/u.test(entry),
        )
        const others = Object.keys(route!.entries).filter((entry) =>
          chain.every(([name]) => name !== entry),
        )
        return { chain: Object.fromEntries(chain), fixture, others, route: route! }
      }),
    )

    for (const { chain, fixture, others, route } of quiet) {
      const silenced = Object.fromEntries(
        others.map((entry) => [entry, ['static/chunks/boundary.css']]),
      )
      expect(others, fixture.name).toHaveLength(1)
      for (const shape of SHAPES) {
        const [without, withQuiet] = [chain, { ...chain, ...silenced }].map((entries) => {
          const { dir } = buildFixture({ ...fixture, routes: [{ ...route, entries }] }, shape)
          return checkLayerOrder(dir, '.next')
        })
        expect(withQuiet, `${fixture.name} (${shape})`).toEqual(without)
      }
    }
  })
})

describe('a slot’s page is judged with the page it is shown beside', () => {
  registerRows('AC-layer-order-default-27', slotRows(), {
    a: 'an inverted slot beside a page in order is listed and does not stop',
    b: 'and beside a page with no stylesheet',
    c: 'and beside a page that is out of order itself',
    d: 'a slot that registers overrides only is listed once, with no second listing',
    e: 'a slot with no stylesheet under a layout with four names prints nothing',
    f: 'a slot below a root layout in order prints nothing',
    g: 'a slot with no page of the same URL stops',
    h: 'a slot beside a page whose manifest cannot be read stops, and that file is named',
    i: 'a slot whose manifest cannot be read is named, and the route is listed with its page',
    j: 'the page may be in a route group',
    k: 'the slot’s page may be in a route group',
    l: 'a page outside the folder that holds the slot does not set it aside',
    m: 'two slots that no page shares print one stop',
    n: 'a page of another URL does not set it aside',
  })
})

describe('for the build-level reason, what the other entries register counts', () => {
  registerRows('AC-layer-order-default-26', buildLevelRows(), {
    a: 'a template that registers all seven keeps the build-level text away',
    b: 'a quiet template leaves the build-level text printed',
    c: 'a template that registers two of the names the chain lacks leaves it printed',
  })
})
