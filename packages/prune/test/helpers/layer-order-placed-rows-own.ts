/**
 * The rows of a stylesheet a template, a boundary or a slot brings, continued from
 * `layer-order-placed-rows.ts`: an entry that orders itself. Not a test file and registers no tests.
 */
import type { RouteSpec } from './layer-order-next.ts'
import type { Rows } from './layer-order-placed-rows.ts'
import type { Fixture, Said } from './layer-order-placed.ts'

import { CONSUMER_FILE, LAYERS_FILE, PLAIN_FILE, TOKENS_FILE } from './layer-order-next.ts'
import {
  CART,
  CART_PAGE,
  fixture,
  INVERTED,
  otherOf,
  PLACES,
  stopOf,
} from './layer-order-placed-rows.ts'
import { sheet } from './layer-order-placed.ts'

/**
 * A place of an entry that orders itself, at the root, nested, or above a root layout in a group.
 */
interface OwnPlace {
  readonly dir: string
  readonly entry: string
  readonly name: string
  readonly page: string
  /**
   * The layouts at or above the entry, and those below it.
   */
  readonly above: readonly string[]
  readonly below: readonly string[]
}

/**
 * The places of a `template` or an `error`.
 */
function ownPlacesOf(kind: string): OwnPlace[] {
  return [
    ...PLACES.map((place) => ({
      ...place,
      dir: CART,
      entry: `${place.segment}${kind}`,
      page: CART_PAGE,
    })),
    {
      name: 'above the root layout',
      dir: `(g)/${CART}`,
      entry: kind,
      page: `(g)/${CART_PAGE}`,
      above: [],
      below: ['(g)/layout', '(g)/shop/layout'],
    },
  ]
}

/**
 * An entry whose own stylesheets may register all seven in order, on chains that do, do not, or
 * register nothing.
 */
export function selfOrderingRows(): Rows {
  const rows: Record<string, Fixture[]> = {
    h1: [],
    h1x: [],
    h2: [],
    h3: [],
    h4: [],
    h5: [],
    h6: [],
    h7: [],
    h8: [],
  }
  for (const kind of ['template', 'error']) {
    for (const place of ownPlacesOf(kind)) addSelfOrdering(rows, kind, place)
  }
  return rows
}

/**
 * Adds to each row its fixtures of one kind at one place.
 */
function addSelfOrdering(rows: Record<string, Fixture[]>, kind: string, place: OwnPlace): void {
  const { dir, entry, page } = place
  const add = (
    row: string,
    own: readonly string[],
    chain: RouteSpec['entries'],
    ...says: readonly Said[]
  ): void => {
    const name = `${kind} ${place.name}: ${own.join(' + ')}, ${JSON.stringify(chain)}`
    rows[row]!.push(fixture(name, dir, { ...chain, [entry]: own }, says))
  }
  const listed = otherOf('/shop/cart', `app/${entry}`)
  const nearest = place.above.slice(-1)
  const safe: RouteSpec['entries'][] = [
    ...[...place.below, page, ...nearest].map((at) => ({ [at]: [LAYERS_FILE] })),
    {},
    { [page]: [PLAIN_FILE] },
  ]
  for (const chain of safe) {
    add('h1', [sheet('settled')], chain)
    add('h2', [LAYERS_FILE, CONSUMER_FILE], chain)
  }
  const all = [{ [page]: [LAYERS_FILE] }, {}]
  for (const chain of all) add('h3', [CONSUMER_FILE, LAYERS_FILE], chain, listed)
  for (const at of [page, place.below.at(-1)!, ...nearest]) {
    add('h1x', [sheet('settled')], { [at]: [TOKENS_FILE] }, listed)
    add('h1x', [sheet('settled')], { [at]: [sheet('bare')] }, listed)
    add('h4', [sheet('settled')], { [at]: [sheet('two-names')] }, listed)
  }
  for (const at of place.above) {
    add('h5', [sheet('settled')], { [at]: INVERTED }, stopOf('/shop/cart', `app/${at}`))
  }
  for (const at of [...place.below, page]) {
    const root = at === page ? 'app/layout' : `app/${at}`
    const said = kind === 'error' ? stopOf('/shop/cart', root) : listed
    add('h6', [sheet('settled')], { [at]: INVERTED }, said)
  }
  for (const own of ['media-seven', 'reordered', 'six']) {
    add('h7', [sheet(own)], { [page]: [LAYERS_FILE] }, listed)
  }
  const second = entry.replace(kind, 'loading')
  rows.h8!.push(
    fixture(
      `${kind} ${place.name}`,
      dir,
      { [entry]: [sheet('settled')], [second]: [CONSUMER_FILE] },
      [otherOf('/shop/cart', `app/${second}`)],
    ),
  )
}
