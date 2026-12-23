/**
 * The rows of a slot's page that has a manifest of its own, continued from
 * `layer-order-placed-rows.ts`: it is judged with the page it is shown beside, and alone only when
 * the build could read no such page. Not a test file and registers no tests.
 */
import type { RouteSpec } from './layer-order-next.ts'
import type { Rows } from './layer-order-placed-rows.ts'
import type { Fixture, Said } from './layer-order-placed.ts'

import { LAYERS_FILE, OVERRIDES_FILE } from './layer-order-next.ts'
import { INVERTED, otherOf, SHEETS, stopOf } from './layer-order-placed-rows.ts'
import { sheet } from './layer-order-placed.ts'
import { refuseManifest } from './layer-order-strict-synth-builds.ts'

const IN_ORDER: readonly string[] = [LAYERS_FILE]
const SLOT = 'shop/@side'

/**
 * A page of the app at `dir`, shown beside the slot's page at `slotDir`: its manifest lists both.
 */
function beside(
  dir: string,
  page: readonly string[],
  slotDir: string,
  slot: readonly string[],
): RouteSpec {
  return { dir, entries: { [`${dir}/page`]: page, [`${slotDir}/page`]: slot } }
}

/**
 * The page of a slot's own manifest: the layouts and that page.
 */
function ownPage(slotDir: string, slot: readonly string[]): RouteSpec {
  return { dir: slotDir, entries: { [`${slotDir}/page`]: slot } }
}

/**
 * The two manifests of a slot's page at `slotDir` beside the page at `dir`.
 */
function pair(
  dir: string,
  page: readonly string[],
  slotDir: string,
  slot: readonly string[],
): RouteSpec[] {
  return [beside(dir, page, slotDir, slot), ownPage(slotDir, slot)]
}

/**
 * The routes under a root layout that lists `root`.
 */
function withRoot(root: readonly string[], routes: readonly RouteSpec[]): RouteSpec[] {
  return routes.map((route) => ({ ...route, entries: { layout: root, ...route.entries } }))
}

/**
 * One row's fixture.
 */
function slotFixture(
  name: string,
  routes: readonly RouteSpec[],
  says: readonly Said[],
  prepare?: Fixture['prepare'],
): Fixture[] {
  return [{ name, routes, sheets: SHEETS, says, ...(prepare !== undefined && { prepare }) }]
}

const unreadable = (dir: string): Said => ({
  kind: 'unreadable',
  listed: [`server/app/${dir}/page_client-reference-manifest.js`],
})

/**
 * The rows where no page shares the URL of a slot's page.
 */
function noSharedPageRows(): Rows {
  return {
    m: slotFixture(
      'two slots and no page',
      withRoot([], [ownPage('@side/only', INVERTED), ownPage('@other/only', INVERTED)]),
      [stopOf('/only', 'app/layout')],
    ),
    n: slotFixture(
      'a page of another URL below the folder that holds the slot',
      withRoot(
        [],
        [{ dir: 'shop', entries: { 'shop/page': IN_ORDER } }, ownPage('@side/only', INVERTED)],
      ),
      [stopOf('/only', 'app/layout')],
    ),
  }
}

/**
 * The rows, by their letters.
 */
export function slotRows(): Rows {
  const listed = otherOf('/shop', `app/${SLOT}/page`)
  const shop = (page: readonly string[], slot: readonly string[]): RouteSpec[] =>
    withRoot([], pair('shop', page, SLOT, slot))
  const half = [sheet('half')]
  return {
    a: slotFixture('page in order, slot inverted', shop(IN_ORDER, INVERTED), [listed]),
    b: slotFixture('page with no stylesheet', shop([], INVERTED), [listed]),
    c: slotFixture('page inverted too', shop(INVERTED, INVERTED), [listed]),
    d: slotFixture('slot registers overrides only', shop(IN_ORDER, [OVERRIDES_FILE]), [listed]),
    e: slotFixture(
      'slot with no stylesheet under a layout with four names',
      withRoot(half, pair('shop', IN_ORDER, SLOT, [])),
      [],
    ),
    f: slotFixture(
      'root layout in order, slot inverted',
      withRoot(IN_ORDER, pair('shop', [], SLOT, INVERTED)),
      [],
    ),
    g: slotFixture('no page has the URL', withRoot([], [ownPage('@side/only', INVERTED)]), [
      stopOf('/only', 'app/layout'),
    ]),
    h: slotFixture(
      'the page’s manifest cannot be read',
      shop(IN_ORDER, INVERTED),
      [stopOf('/shop', 'app/layout'), unreadable('shop')],
      (project) => refuseManifest(project, 'shop'),
    ),
    i: slotFixture(
      'the slot’s manifest cannot be read',
      shop(IN_ORDER, INVERTED),
      [listed, unreadable(SLOT)],
      (project) => refuseManifest(project, SLOT),
    ),
    j: slotFixture(
      'the page in a route group',
      withRoot([], pair('(g)/shop', IN_ORDER, '@side/shop', INVERTED)),
      [otherOf('/shop', 'app/@side/shop/page')],
    ),
    k: slotFixture(
      'the slot’s page in a route group',
      withRoot([], pair('shop', IN_ORDER, '@side/(g)/shop', INVERTED)),
      [otherOf('/shop', 'app/@side/(g)/shop/page')],
    ),
    l: slotFixture(
      'the page is not below the folder that holds the slot',
      pair('(b)/shop', IN_ORDER, '(a)/@side/shop', INVERTED),
      [stopOf('/shop', 'app/layout')],
    ),
    ...noSharedPageRows(),
  }
}
