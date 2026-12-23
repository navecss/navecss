/**
 * The apps the real-build rows of `uncheckedLayerOrder` build: a route registering some of Nave's
 * layers, a `loading` with a CSS Module that registers one, apps with a stylesheet in each root boundary, the
 * Pages Router apps, and the apps of a build with no record from `@navecss/prune/postcss`. Not a
 * test file and registers no tests. It reaches no browser.
 */
import type { NextApp } from './next-app.ts'

import { HEADER_FILES, layoutOf, PROBE_CSS, SETUP_CSS } from './layer-order-next-apps.ts'

const PAGE = 'export default function Page() {\n  return <main />\n}\n'

/**
 * Makes `app/layout` and `app/page` of the app absent, for an app of route groups.
 */
function withoutRootFiles(app: NextApp): void {
  app.delete('app/layout.jsx')
  app.delete('app/page.jsx')
}

const HEADER = "import { Header } from './header'"

/**
 * A root layout of `imports` that renders no header.
 */
function withoutHeader(imports: readonly string[]): string {
  return layoutOf(imports).replace('<Header />', '')
}

/**
 * An app with two root layouts, as route groups: `/` has Nave's CSS, and `/plain` registers the
 * two layers of the probe stylesheet only (a route registering only `components.consumer` and
 * `overrides`). With `isFixed`, `@navecss/core/layers` is the first import of the plain layout.
 */
export function writeSomeLayers(app: NextApp, isFixed = false): void {
  const { 'app/page.jsx': headerPage = '', ...headerFiles } = HEADER_FILES
  withoutRootFiles(app)
  app.write({
    ...headerFiles,
    'app/(nave)/layout.jsx': layoutOf([
      "import '../app.css'",
      "import { Header } from '../header'",
    ]),
    'app/(nave)/page.jsx': headerPage,
    'app/(plain)/layout.jsx': layoutOf([
      ...(isFixed ? ["import '@navecss/core/layers'"] : []),
      "import { Header } from '../header'",
    ]),
    'app/(plain)/plain/page.jsx': headerPage,
  })
}

/**
 * A page that opens with Nave's order statement and holds the probes, in `directory`.
 */
function navePage(directory: string): string {
  const up = '../'.repeat(directory.split('/').length - 1) || './'
  return `import '@navecss/core/layers'\nimport '${up}app.css'\nimport { Header } from '${up}header'\n\nexport default function Page() {\n  return (\n    <main>\n      <Header />\n    </main>\n  )\n}\n`
}

/**
 * The root layout of `/shop`'s app: no Nave stylesheet (`none`), Nave's order statement first
 * (`layers`), or a stylesheet that registers `overrides` ahead of Nave's layers (`inverted`).
 */
export type ShopRoot = 'inverted' | 'layers' | 'none'

const SHOP_ROOTS: Readonly<Record<ShopRoot, readonly string[]>> = {
  inverted: ["import './early.css'", "import './app.css'"],
  layers: ["import '@navecss/core/layers'"],
  none: [],
}

/**
 * An app whose `/shop` route has a page that opens with Nave's order statement, and a `loading`
 * that imports a CSS Module registering `components.consumer`. `root` is the root layout.
 */
export function shopFiles(root: ShopRoot): Record<string, string> {
  return {
    ...HEADER_FILES,
    'app/early.css': '@layer overrides {\n  .early {\n    color: red;\n  }\n}\n',
    'app/layout.jsx': withoutHeader(SHOP_ROOTS[root]),
    'app/shop/page.jsx': navePage('app/shop'),
    'app/shop/loading.jsx':
      "import styles from './loading.module.css'\n\nexport default function Loading() {\n  return <p className={styles.root}>loading</p>\n}\n",
    'app/shop/loading.module.css':
      '@layer components.consumer {\n  .root {\n    color: red;\n  }\n}\n',
  }
}

const ROOT_BOUNDARIES = ['error', 'loading', 'not-found'] as const

/**
 * The root boundaries, each with an id and a class of the CSS Module it imports. The class is in
 * `layer`, or in none.
 */
export function rootBoundaryFiles(layer?: string): Record<string, string> {
  const rule = '.x {\n  color: red;\n}\n'
  const css = layer === undefined ? rule : `@layer ${layer} {\n${rule}}\n`
  const use = '{styles.x}'
  return Object.fromEntries(
    ROOT_BOUNDARIES.flatMap((name) => [
      [
        `app/${name}.jsx`,
        `${name === 'error' ? "'use client'\n" : ''}import styles from './${name}.module.css'\n\nexport default function Boundary() {\n  return <p id="b-${name}" className=${use}>${name}</p>\n}\n`,
      ],
      [`app/${name}.module.css`, css],
    ]),
  )
}

/**
 * The shapes of a root-boundary app. `quiet-good` and `quiet-bad`: the boundaries' modules register
 * no layer, and the root layout imports Nave's stylesheets first, or after the probes'.
 * `registering`: the modules register `components.consumer`, the root layout imports no Nave
 * stylesheet and each page opens with Nave's order statement. `fixed`: `registering` with that
 * statement first in the root layout.
 */
export type BoundaryShape = 'fixed' | 'quiet-bad' | 'quiet-good' | 'registering'
export type Size = 'twelve' | 'two'

/**
 * The routes of an app of the given size, as the check names them.
 */
export function routesOfSize(size: Size): string[] {
  if (size === 'two') return ['/', '/about']
  return ['/', ...Array.from({ length: 11 }, (_, index) => `/r${index + 1}`)].map((route) =>
    route === '/r4' ? '/r4/[id]' : route,
  )
}

/**
 * A route to request for each route name, dynamic segments filled in.
 */
export function requestOf(route: string): string {
  return route.replace('[id]', 'x')
}

const BOUNDARY_ROOTS: Readonly<Record<BoundaryShape, string>> = {
  fixed: withoutHeader(["import '@navecss/core/layers'"]),
  'quiet-bad': layoutOf([HEADER, "import './app.css'"]),
  'quiet-good': layoutOf(["import './app.css'", HEADER]),
  registering: withoutHeader([]),
}

/**
 * The files of a root-boundary app of the given size: a CSS Module in each of a root `error`,
 * `loading` and `not-found`, each module's class used by its boundary.
 */
export function boundaryApp(shape: BoundaryShape, size: Size): Record<string, string> {
  const isQuiet = shape === 'quiet-bad' || shape === 'quiet-good'
  const pageIn = (directory: string): string => (isQuiet ? PAGE : navePage(directory))
  const directories = ['app']
  if (size === 'two') directories.push('app/about')
  for (let index = 1; size === 'twelve' && index <= 11; index += 1) {
    const directory = index === 2 || index === 3 ? `app/(group)/r${index}` : `app/r${index}`
    directories.push(index === 4 ? `${directory}/[id]` : directory)
  }
  return {
    ...HEADER_FILES,
    'app/layout.jsx': BOUNDARY_ROOTS[shape],
    ...rootBoundaryFiles(isQuiet ? undefined : 'components.consumer'),
    ...Object.fromEntries(
      directories.map((directory) => [`${directory}/page.jsx`, pageIn(directory)]),
    ),
  }
}

/**
 * Extra routes of a measuring build, which the boundaries render on: a page that throws, and a
 * page that stays suspended for a few seconds.
 */
export function renderingRoutes(): Record<string, string> {
  return {
    'app/boom/page.jsx':
      "export const dynamic = 'force-dynamic'\n\nexport default function Boom() {\n  throw new Error('boom')\n}\n",
    'app/slow/page.jsx':
      "export const dynamic = 'force-dynamic'\n\nexport default async function Slow() {\n  await new Promise((resolve) => setTimeout(resolve, 6000))\n  return <main>slow</main>\n}\n",
  }
}

/**
 * The rows of an app whose PostCSS config does not list `@navecss/prune/postcss`.
 */
export type NoRecordRow = 'a' | 'b' | 'c' | 'd'

/**
 * The CSS of the no-record rows of an App Router app: a route registering only
 * `components.consumer` and `overrides` and no atom (a), one that registers `overrides` before
 * Nave's statement and no atom (b), no CSS at all (c), and Nave's stylesheets with their atoms (d).
 */
export function noRecordFiles(row: NoRecordRow): Record<string, string> {
  const base = { 'app/page.jsx': PAGE }
  switch (row) {
    case 'a': {
      return {
        ...base,
        'app/probe.css': PROBE_CSS,
        'app/layout.jsx': withoutHeader(["import './probe.css'"]),
      }
    }
    case 'b': {
      return {
        ...base,
        'app/probe.css': PROBE_CSS,
        'app/order.css': "@import url('@navecss/core/layers');\n",
        'app/layout.jsx': withoutHeader(["import './probe.css'", "import './order.css'"]),
      }
    }
    case 'c': {
      return { ...base, 'app/layout.jsx': withoutHeader([]) }
    }
    case 'd': {
      return {
        ...base,
        'app/app.css': SETUP_CSS,
        'app/layout.jsx': withoutHeader(["import './app.css'"]),
      }
    }
  }
}
