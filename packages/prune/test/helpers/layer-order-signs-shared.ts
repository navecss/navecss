/**
 * The builds of an app where entry files share a file through a symbolic link, with what the check
 * says of each: one Turbopack key stands for each entry that shares the file and that the page shows,
 * and for no file that is not an entry. Not a test file and registers no tests.
 */
import type { LinkedApp } from './layer-order-signs-linked.ts'
import type { SignRow, SignRows } from './layer-order-signs.ts'

import { CONSUMER_FILE, PLAIN_FILE } from './layer-order-next.ts'
import { INVERTED, otherOf, stopOf } from './layer-order-placed-rows.ts'
import { linkedRow, pageRoute } from './layer-order-signs-linked.ts'

const PAGE_EXTENSIONS: readonly string[] = ['page.jsx', 'page.js']

/**
 * One file linked as the page of two routes, out of order.
 */
const two = (appDirectory: 'app' | 'src/app'): LinkedApp => ({
  appDirectory,
  files: ['shared/both.tsx'],
  links: {
    [`${appDirectory}/one/page.tsx`]: 'shared/both.tsx',
    [`${appDirectory}/two/page.tsx`]: 'shared/both.tsx',
  },
  routes: [pageRoute('one', INVERTED), pageRoute('two', INVERTED)],
})

/**
 * A page beside another entry of its route that is a link and registers a layer.
 */
const beside = (entry: string): LinkedApp => ({
  files: ['shared/beside.tsx', 'app/shop/page.tsx'],
  links: { [`app/shop/${entry}.tsx`]: 'shared/beside.tsx' },
  routes: [
    { dir: 'shop', entries: { 'shop/page': [PLAIN_FILE], [`shop/${entry}`]: [CONSUMER_FILE] } },
  ],
})

/**
 * The rows of a key that stands for each entry that shares its file and that the page shows, by
 * letter.
 */
export const SHARED_FILE_ROWS: Readonly<Record<string, SignRows>> = {
  a: [
    linkedRow(
      'a, a linked layout',
      {
        files: ['shared/frame.tsx', 'app/shop/page.tsx'],
        links: { 'app/shop/layout.tsx': 'shared/frame.tsx' },
        routes: [
          {
            dir: 'shop',
            entries: { layout: [PLAIN_FILE], 'shop/layout': INVERTED, 'shop/page': [] },
          },
        ],
      },
      [stopOf('/shop', 'app/layout')],
    ),
  ],
  b: [
    linkedRow('b, a linked template', beside('template'), [otherOf('/shop', 'app/shop/template')]),
    linkedRow('b, a linked slot page', beside('@side/page'), [
      otherOf('/shop', 'app/shop/@side/page'),
    ]),
  ],
  c: [
    linkedRow('c, one file linked as the page of two routes', two('app'), [
      stopOf('/one', 'app/layout'),
      stopOf('/two', 'app/layout'),
    ]),
  ],
  d: [
    linkedRow(
      'd, one file linked as the layout and the page of one route',
      {
        files: ['shared/both.tsx'],
        links: {
          'app/shop/layout.tsx': 'shared/both.tsx',
          'app/shop/page.tsx': 'shared/both.tsx',
        },
        routes: [
          {
            dir: 'shop',
            entries: { layout: [PLAIN_FILE], 'shop/layout': INVERTED, 'shop/page': INVERTED },
          },
        ],
      },
      [stopOf('/shop', 'app/layout')],
    ),
  ],
  e: [
    linkedRow(
      'e, a page linked to the page of another route',
      {
        files: ['app/y/page.jsx'],
        links: { 'app/x/page.jsx': 'app/y/page.jsx' },
        routes: [pageRoute('x', INVERTED), pageRoute('y', INVERTED)],
      },
      [stopOf('/x', 'app/layout'), stopOf('/y', 'app/layout')],
    ),
  ],
  f: [
    linkedRow(
      'f, the target above the project',
      {
        directory: 'apps/web',
        files: ['../../shared/shop.tsx'],
        links: { 'app/shop/page.tsx': '../../shared/shop.tsx' },
        routes: [pageRoute('shop', INVERTED)],
      },
      [stopOf('/shop', 'app/layout')],
    ),
  ],
  h: [
    {
      ...linkedRow(
        'h, pageExtensions with a dot',
        {
          files: ['shared/thing.page.jsx'],
          links: { 'app/shop/page.page.jsx': 'shared/thing.page.jsx' },
          pageExtensions: PAGE_EXTENSIONS,
          routes: [pageRoute('shop', INVERTED)],
        },
        [stopOf('/shop', 'app/layout')],
      ),
      config: { pageExtensions: PAGE_EXTENSIONS },
    },
  ],
  i: [
    linkedRow('i, one file linked as the page of two routes of src/app', two('src/app'), [
      stopOf('/one', 'src/app/layout'),
      stopOf('/two', 'src/app/layout'),
    ]),
  ],
}

const linked = (files: LinkedApp['files'], links: LinkedApp['links']): LinkedApp => ({
  files,
  links,
  routes: [pageRoute('x', INVERTED)],
})
const says = [stopOf('/x', 'app/layout')]
const real = (name: string, files: readonly string[]): SignRow =>
  linkedRow(
    `${name}, a real page in the link’s place`,
    linked(['app/x/page.jsx', ...files], {}),
    says,
  )

/**
 * The rows of a link that makes no entry Next.js does not show, by letter: a linked page of `/x` out
 * of order, and the same app with a real page in the link's place.
 */
export const NO_OTHER_ENTRY_ROWS: Readonly<Record<string, SignRows>> = {
  a: [
    linkedRow(
      'a, a page linked to a component beside it',
      linked(['app/x/view.jsx'], { 'app/x/page.jsx': 'app/x/view.jsx' }),
      says,
    ),
    real('a', ['app/x/view.jsx']),
  ],
  b: [
    linkedRow(
      'b, a page and a component linked to one file',
      linked(['shared/x.jsx'], {
        'app/x/page.jsx': 'shared/x.jsx',
        'app/x/index.jsx': 'shared/x.jsx',
      }),
      says,
    ),
    real('b', ['app/x/index.jsx', 'shared/x.jsx']),
  ],
  c: [
    linkedRow(
      'c, a page linked to the default beside it',
      linked(['app/x/default.jsx'], { 'app/x/page.jsx': 'app/x/default.jsx' }),
      says,
    ),
    real('c', ['app/x/default.jsx']),
  ],
}
