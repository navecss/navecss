/**
 * The apps the real-build rows of `uncheckedLayerOrder` build: a route registering some of Nave's
 * layers, a CSS Module imported by `loading`, apps with a stylesheet in each root boundary, the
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

const LOADING_CSS = '.root {\n  color: red;\n}\n'

/**
 * An app whose `/shop` route has a `loading` that imports a CSS Module, or, with `isFixed`, a
 * layout that imports the module in place of `loading`. `module` is the module's text and
 * `layout` the root layout's imports.
 */
export function writeShop(
  app: NextApp,
  options: { isFixed?: boolean; layout?: readonly string[]; module?: string } = {},
): void {
  const { isFixed = false, layout = ["import './app.css'", HEADER], module = LOADING_CSS } = options
  const loading = isFixed
    ? 'export default function Loading() {\n  return <p>loading</p>\n}\n'
    : "import styles from './loading.module.css'\n\nexport default function Loading() {\n  return <p className={styles.root}>loading</p>\n}\n"
  app.write({
    ...HEADER_FILES,
    'app/layout.jsx': layoutOf(layout),
    'app/shop/page.jsx': PAGE,
    'app/shop/loading.jsx': loading,
    'app/shop/loading.module.css': module,
    ...(isFixed && {
      'app/shop/layout.jsx':
        "import './loading.module.css'\n\nexport default function ShopLayout({ children }) {\n  return children\n}\n",
    }),
  })
}

export const OVERRIDES_MODULE = '@layer overrides {\n  .root {\n    color: red;\n  }\n}\n'

/**
 * The root boundaries, each with an id and a class from `style` (`styles.x` of its CSS Module, or
 * a plain class name), and, for the modules, the module's text.
 */
function boundaryFiles(kind: 'global' | 'module'): Record<string, string> {
  const use = kind === 'module' ? '{styles.x}' : '"bx"'
  const importOf = (file: string): string =>
    kind === 'module' ? `import styles from './${file}.module.css'\n` : ''
  const files: Record<string, string> = {
    'app/error.jsx': `'use client'\n${importOf('error')}\nexport default function Error() {\n  return <p id="b-error" className=${use}>error</p>\n}\n`,
    'app/loading.jsx': `${importOf('loading')}\nexport default function Loading() {\n  return <p id="b-loading" className=${use}>loading</p>\n}\n`,
    'app/not-found.jsx': `${importOf('not-found')}\nexport default function NotFound() {\n  return <p id="b-missing" className=${use}>missing</p>\n}\n`,
  }
  if (kind === 'module') {
    for (const name of ['error', 'loading', 'not-found']) {
      files[`app/${name}.module.css`] = '.x {\n  color: red;\n}\n'
    }
  } else {
    files['app/boundaries.css'] = '.bx {\n  color: red;\n}\n'
  }
  return files
}

export type Order = 'bad' | 'good'
export type Move = 'move-1' | 'move-2' | 'written'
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

/**
 * The files of a root-boundary app (a CSS Module in each of a root `error`, `loading` and
 * `not-found`, each module's class used by its boundary), in the shape a move gives it.
 * `written`: as is. `move-1`: the boundaries as they are, and the root layout imports the same
 * three modules too, after Nave's layers. `move-2`: the boundaries import no stylesheet, and take
 * their class from a stylesheet the root layout imports.
 */
export function boundaryApp(order: Order, size: Size, move: Move): Record<string, string> {
  const sheet = ["import './app.css'", HEADER]
  const imports = order === 'good' ? sheet : [HEADER, "import './app.css'"]
  const modules = ['error', 'loading', 'not-found'].map((name) => `import './${name}.module.css'`)
  const extra: Record<Move, string[]> = {
    'move-1': modules,
    'move-2': ["import './boundaries.css'"],
    written: [],
  }
  const layout = [...imports, ...extra[move]]
  const files: Record<string, string> = {
    ...HEADER_FILES,
    'app/layout.jsx': layoutOf(layout),
    ...boundaryFiles(move === 'move-2' ? 'global' : 'module'),
  }
  if (size === 'two') {
    files['app/about/page.jsx'] = PAGE
    return files
  }
  for (let index = 1; index <= 11; index += 1) {
    const dir = index === 2 || index === 3 ? `app/(group)/r${index}` : `app/r${index}`
    files[`${index === 4 ? `${dir}/[id]` : dir}/page.jsx`] = PAGE
  }
  return files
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
 * A root layout of `imports` that renders no header.
 */
function withoutHeader(imports: readonly string[]): string {
  return layoutOf(imports).replace('<Header />', '')
}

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
