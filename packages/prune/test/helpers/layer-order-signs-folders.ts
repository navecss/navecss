/**
 * The builds of an app with a linked folder in its App Router directory, with what the check says
 * of each: what it says of the twin, the same app with a real folder in each link's place. Not a
 * test file and registers no tests.
 */
import type { RouteSpec } from './layer-order-next.ts'
import type { LinkedApp } from './layer-order-signs-linked.ts'
import type { SignRow, SignRows } from './layer-order-signs.ts'

import { CONSUMER_FILE, LAYERS_FILE, PLAIN_FILE } from './layer-order-next.ts'
import { INVERTED, otherOf, stopOf } from './layer-order-placed-rows.ts'
import { linkedRow, pageRoute } from './layer-order-signs-linked.ts'

/**
 * A route at `dir` with the lists of its entries over a root layout with a plain stylesheet.
 */
const routeAt = (dir: string, entries: RouteSpec['entries']): RouteSpec => ({
  dir,
  entries: { layout: [PLAIN_FILE], ...entries },
})

/**
 * The same app with a copy of what each link leads to in its place. A link comes before those it is
 * reached through.
 */
function twinOf({ orderedPage: _inLink, ...app }: LinkedApp): LinkedApp {
  let { files } = app
  for (const [place, target] of Object.entries(app.links)) {
    const reached = files.filter((file) => file === target || file.startsWith(`${target}/`))
    files = [...files, ...reached.map((file) => `${place}${file.slice(target.length)}`)]
  }
  return { ...app, files, links: {} }
}

const STOPS_SHOP = [stopOf('/shop', 'app/layout')]
const SHOP = { 'app/shop': 'shared/shop' }

type Case = readonly [name: string, app: LinkedApp, says: SignRow['says']]

/**
 * One page folder that two routes of a segment each lead to, where only the layout of `ordered`
 * registers all seven first.
 */
const twoRoutes = (ordered: 'one' | 'two', stopped: string): Case => [
  `one folder in two routes, in order below app/${ordered} alone`,
  {
    files: ['shared/x/page.tsx', `app/${ordered}/layout.tsx`],
    links: { 'app/one/x': 'shared/x', 'app/two/x': 'shared/x' },
    routes: ['one', 'two'].map((name) =>
      routeAt(`${name}/x`, {
        ...(name === ordered && { [`${name}/layout`]: [LAYERS_FILE] }),
        [`${name}/x/page`]: INVERTED,
      }),
    ),
  },
  [stopOf(stopped, 'app/layout')],
]

const CASES: Readonly<Record<string, readonly Case[]>> = {
  a: [
    [
      'a page in order',
      {
        files: ['shared/shop/page.tsx'],
        links: SHOP,
        routes: [routeAt('shop', { 'shop/page': [LAYERS_FILE, CONSUMER_FILE] })],
      },
      [],
    ],
  ],
  b: [
    [
      'a page out of order',
      { files: ['shared/shop/page.tsx'], links: SHOP, routes: [pageRoute('shop', INVERTED)] },
      STOPS_SHOP,
    ],
  ],
  c: [
    [
      'a layout',
      {
        files: ['shared/shop/layout.tsx', 'shared/shop/in/page.tsx'],
        links: SHOP,
        routes: [routeAt('shop/in', { 'shop/layout': INVERTED, 'shop/in/page': [] })],
      },
      [stopOf('/shop/in', 'app/layout')],
    ],
    [
      'a template',
      {
        files: ['shared/shop/template.tsx', 'shared/shop/page.tsx'],
        links: SHOP,
        routes: [routeAt('shop', { 'shop/template': INVERTED, 'shop/page': [] })],
      },
      [otherOf('/shop', 'app/shop/template')],
    ],
  ],
  d: [
    [
      'a slot',
      {
        files: ['shared/side/page.tsx', 'app/shop/page.tsx'],
        links: { 'app/shop/@side': 'shared/side' },
        routes: [routeAt('shop', { 'shop/@side/page': INVERTED, 'shop/page': [] })],
      },
      [otherOf('/shop', 'app/shop/@side/page')],
    ],
    [
      'a dynamic segment',
      {
        files: ['shared/item/page.tsx'],
        links: { 'app/shop/[id]': 'shared/item' },
        routes: [pageRoute('shop/[id]', INVERTED)],
      },
      [stopOf('/shop/[id]', 'app/layout')],
    ],
    [
      'a route group',
      {
        files: ['shared/group/shop/page.tsx'],
        links: { 'app/(group)': 'shared/group' },
        routes: [pageRoute('(group)/shop', INVERTED)],
      },
      STOPS_SHOP,
    ],
  ],
  e: [
    [
      'a linked folder in a linked folder',
      {
        files: ['other/page.tsx', 'shared/shop/page.tsx'],
        links: { 'shared/shop/in': 'other', ...SHOP },
        routes: [pageRoute('shop/in', INVERTED)],
      },
      [stopOf('/shop/in', 'app/layout')],
    ],
    [
      'a linked file in a linked folder',
      {
        files: ['other/shown.tsx', 'shared/shop/in/page.tsx'],
        links: { 'shared/shop/page.tsx': 'other/shown.tsx', ...SHOP },
        routes: [pageRoute('shop', INVERTED)],
      },
      STOPS_SHOP,
    ],
  ],
  f: [twoRoutes('two', '/one/x')],
  g: [twoRoutes('one', '/two/x')],
  h: [
    [
      'a link to another folder of the App Router directory',
      {
        files: ['app/y/page.tsx'],
        links: { 'app/x': 'app/y' },
        routes: [pageRoute('x', INVERTED), pageRoute('y', INVERTED)],
      },
      [stopOf('/x', 'app/layout'), stopOf('/y', 'app/layout')],
    ],
  ],
  i: [
    [
      'a folder of src/app/',
      {
        appDirectory: 'src/app',
        files: ['shared/shop/page.tsx'],
        links: { 'src/app/shop': 'shared/shop' },
        routes: [pageRoute('shop', INVERTED)],
      },
      [stopOf('/shop', 'src/app/layout')],
    ],
  ],
}

/**
 * `src` itself the link.
 */
const SOURCE_LINKED: Case = [
  'src itself',
  {
    appDirectory: 'src/app',
    files: ['web/app/shop/page.tsx'],
    links: { src: 'web' },
    orderedPage: 'web/app/ok/page.tsx',
    routes: [pageRoute('shop', INVERTED)],
  },
  [stopOf('/shop', 'src/app/layout')],
]

const rowsOf = (letter: string, [name, app, says]: Case): SignRows => [
  linkedRow(`${letter}, ${name}`, app, says),
  linkedRow(`${letter}, ${name}, real folders`, twinOf(app), says),
]

/**
 * The rows, by letter: each app with its links, then its twin.
 */
export const FOLDER_ROWS: Readonly<Record<string, SignRows>> = {
  ...Object.fromEntries(
    Object.entries(CASES).map(([letter, cases]) => [
      letter,
      cases.flatMap((one) => rowsOf(letter, one)),
    ]),
  ),
  'i, src': rowsOf('i', SOURCE_LINKED),
}
