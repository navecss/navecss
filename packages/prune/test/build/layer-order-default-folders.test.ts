/**
 * The layer order check on real `next build` runs of an app with folders of its App Router
 * directory that are symbolic links: the pages in them are judged, and named, as those of the same
 * app with real folders. Each route is under a root layout of its own.
 */
import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import {
  invertedRoutes,
  LAYERS_FIRST,
  naveImports,
  nestedLayout,
  pageIn,
  rootLayout,
  SHARED_FILES,
  sheetImport,
} from '../helpers/layer-order-placed-apps.ts'
import {
  both,
  buildSplit,
  configOf,
  stopCount,
  textLines,
} from '../helpers/layer-order-strict-next.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { noteNextCrash, RETRY_ON_NEXT_CRASH } from '../helpers/next-crash.ts'
import { linkAll } from '../helpers/symlinks.ts'
import { createUnorderedApp } from '../helpers/unordered-app.ts'

const TIMEOUT = 900_000
const suffix = SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

/**
 * What a file in `directory` imports to register `overrides` and `components.consumer` ahead of
 * Nave's layers.
 */
const outOfOrder = (directory: string): string[] => [
  sheetImport(directory, 'app/early.css'),
  ...naveImports(directory),
]

/**
 * The root layout of a route group, with a stylesheet that registers no layer.
 */
const plainRoot = (group: string): string => rootLayout([sheetImport(group, 'app/plain.css')])

/**
 * The files of the folder a link leads to, written for `directory`: a relative import is looked for
 * from there.
 */
const FOLDERS: Readonly<Record<string, (directory: string) => Record<string, string>>> = {
  // A page in order.
  'shared/ordered': (at) => ({ [`${at}/page.jsx`]: pageIn(at, naveImports(at)) }),
  // A page out of order.
  'shared/single': (at) => ({ [`${at}/page.jsx`]: pageIn(at, outOfOrder(at)) }),
  // The same, for two routes.
  'shared/pair': (at) => ({ [`${at}/page.jsx`]: pageIn(at, outOfOrder(at)) }),
  // A root layout out of order, and a page below it.
  'shared/site': (at) => ({
    [`${at}/layout.jsx`]: rootLayout(outOfOrder(at)),
    [`${at}/site/page.jsx`]: pageIn(`${at}/site`),
  }),
}

const FILES: Readonly<Record<string, string>> = {
  ...SHARED_FILES,
  'app/plain.css': '.plain {\n  color: blue;\n}\n',
  'app/(ordered)/layout.jsx': rootLayout(),
  'app/(single)/layout.jsx': plainRoot('app/(single)'),
  // Of the two routes with one page, this one has a layout that registers all seven first.
  'app/(pair)/two/layout.jsx': nestedLayout([LAYERS_FIRST]),
  'app/(pair)/layout.jsx': plainRoot('app/(pair)'),
}

const LINKS: Readonly<Record<string, string>> = {
  'app/(ordered)/ordered': 'shared/ordered',
  'app/(single)/single': 'shared/single',
  'app/(pair)/one/x': 'shared/pair',
  'app/(pair)/two/x': 'shared/pair',
  'app/(site)': 'shared/site',
}

const INVERTED = ['/one/x', '/single', '/site']

/**
 * An app on the cell with none of the files an app starts with in `app/`, removed after the test.
 */
async function emptyApp(cell: Cell): Promise<NextApp> {
  const app = createUnorderedApp(configOf('absent'), { nextRoot: await nextRootOf(cell) })
  apps.push(app)
  app.delete('app')
  return app
}

/**
 * Builds the app and checks that it stops on each of the routes, and says nothing else.
 */
async function expectStops(app: NextApp, cell: Cell, routes: readonly string[]): Promise<void> {
  const run = await buildSplit(app, cell)
  noteNextCrash(run.stderr)

  expect(run.code, both(run)).not.toBe(0)
  expect(invertedRoutes(run.stderr), both(run)).toEqual(routes)
  expect(stopCount(run.stderr), both(run)).toBe(routes.length)
  expect(textLines(run.stderr), both(run)).toHaveLength(routes.length)
  expect(textLines(run.stdout), both(run)).toEqual([])
}

describe.skipIf(SKIP_REASON !== undefined)(
  `pages in a linked folder, on real builds${suffix}`,
  () => {
    describe.each(cells().map((cell) => [cell.name, cell] as const))(
      '%s',
      { retry: RETRY_ON_NEXT_CRASH },
      (_name, cell) => {
        it(
          'AC-layer-order-default-42: rows a, b and f, and a root layout: the build stops on each route out of order and names no other',
          async () => {
            expect.hasAssertions()
            const app = await emptyApp(cell)
            app.write(FILES)
            for (const [folder, filesAt] of Object.entries(FOLDERS)) app.write(filesAt(folder))
            linkAll(app.dir, LINKS)
            await expectStops(app, cell, INVERTED)
          },
          TIMEOUT,
        )

        it(
          'AC-layer-order-default-42: the same app with real folders stops on the same routes',
          async () => {
            expect.hasAssertions()
            const app = await emptyApp(cell)
            app.write(FILES)
            for (const [place, target] of Object.entries(LINKS)) app.write(FOLDERS[target]!(place))
            await expectStops(app, cell, INVERTED)
          },
          TIMEOUT,
        )

        it(
          'AC-layer-order-default-42: row i: src itself a link: the build stops on the route out of order',
          async () => {
            expect.hasAssertions()
            const app = await emptyApp(cell)
            const page = 'app/single/page.jsx'
            const files = {
              ...SHARED_FILES,
              'app/plain.css': FILES['app/plain.css']!,
              'app/layout.jsx': plainRoot('app'),
              [page]: pageIn('app/single', outOfOrder('app/single')),
            }
            app.write(
              Object.fromEntries(
                Object.entries(files).map(([file, text]) => [`web/${file}`, text]),
              ),
            )
            linkAll(app.dir, { src: 'web' })
            await expectStops(app, cell, ['/single'])
          },
          TIMEOUT,
        )
      },
    )
  },
)
