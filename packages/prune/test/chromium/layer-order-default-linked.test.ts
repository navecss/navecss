/**
 * The layer order check on real `next build` runs of an app whose pages are symbolic links to a
 * file, read in Chromium: a linked page in order is not named, and one out of order stops the build
 * as a real page does, wherever the file it leads to is, on every cell. Each route is under a root
 * layout of its own.
 */
import { describe, expect, it } from 'vitest'

import type { AppFiles } from '../helpers/symlinks.ts'

import { HAS_CHROMIUM } from '../helpers/chromium.ts'
import {
  invertedRoutes,
  naveImports,
  pageIn,
  rootLayout,
  sheetImport,
  withGuarded,
} from '../helpers/layer-order-placed-apps.ts'
import { plainReading } from '../helpers/layer-order-placed-served.ts'
import { both, stopCount, textLines } from '../helpers/layer-order-strict-next.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells } from '../helpers/next-cells.ts'

const TIMEOUT = 900_000
const SKIP = SKIP_REASON ?? (HAS_CHROMIUM ? undefined : 'Chromium is not installed')
const suffix = SKIP === undefined ? '' : ` (skipped: ${SKIP})`

/**
 * A page in `directory` that registers `overrides` and `components.consumer` ahead of Nave's layers.
 */
function invertedPage(directory: string): string {
  return pageIn(directory, [sheetImport(directory, 'app/early.css'), ...naveImports(directory)])
}

/**
 * The root layout of a route's group, with a stylesheet that registers no layer.
 */
function plainLayout(route: string): AppFiles {
  const group = `app/(${route})`
  return { [`${group}/layout.jsx`]: rootLayout([sheetImport(group, 'app/plain.css')]) }
}

const APP: AppFiles = {
  'app/plain.css': '.plain {\n  color: blue;\n}\n',
  // A page in order, whose stylesheets are the only ones of its route.
  'app/(ordered)/layout.jsx': rootLayout(),
  'app/(ordered)/ordered/page.jsx': { linkTo: 'shared/ordered.jsx' },
  'shared/ordered.jsx': pageIn('shared', naveImports('shared')),
  // A page linked to a file outside the App Router directory.
  ...plainLayout('outside'),
  'app/(outside)/outside/page.jsx': { linkTo: 'shared/outside.jsx' },
  'shared/outside.jsx': invertedPage('shared'),
  // A page linked to a component beside it.
  ...plainLayout('view'),
  'app/(view)/view/page.jsx': { linkTo: 'app/(view)/view/view.jsx' },
  'app/(view)/view/view.jsx': invertedPage('app/(view)/view'),
  // A page and a component linked to one file.
  ...plainLayout('twice'),
  'app/(twice)/twice/page.jsx': { linkTo: 'shared/twice.jsx' },
  'app/(twice)/twice/index.jsx': { linkTo: 'shared/twice.jsx' },
  'shared/twice.jsx': invertedPage('shared'),
  // A page linked to the `default` beside it.
  ...plainLayout('fallback'),
  'app/(fallback)/fallback/page.jsx': { linkTo: 'app/(fallback)/fallback/default.jsx' },
  'app/(fallback)/fallback/default.jsx': invertedPage('app/(fallback)/fallback'),
  // The same as a real page.
  ...plainLayout('real'),
  'app/(real)/real/page.jsx': invertedPage('app/(real)/real'),
}

const INVERTED = ['/fallback', '/outside', '/real', '/twice', '/view']

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-default-28, AC-layer-order-default-30: a linked page is judged as a real one${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-default-28, AC-layer-order-default-30: ${cell.name}: the build stops on each page out of order and prints nothing else, under either value`,
        async () => {
          expect.hasAssertions()
          await withGuarded(cell, APP, 'absent', async ({ run, said }) => {
            expect(run.code, both(run)).not.toBe(0)
            expect(invertedRoutes(run.stderr), both(run)).toEqual(INVERTED)
            expect(textLines(run.stderr), both(run)).toHaveLength(INVERTED.length)
            expect(textLines(run.stdout), both(run)).toEqual([])
            expect(stopCount(run.stderr), both(run)).toBe(INVERTED.length)
            expect(said.warn.warnings).toEqual([])
            expect(said.error).toEqual(said.warn)
            await Promise.resolve()
          })
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-default-28, AC-layer-order-default-30: ${cell.name}: in Chromium the page in order holds and each other is inverted`,
        async () => {
          const { orders } = await plainReading(cell, APP, ['/ordered', ...INVERTED])

          expect(orders).toEqual({
            '/ordered': 'holds',
            ...Object.fromEntries(INVERTED.map((route) => [route, 'inverted'])),
          })
        },
        TIMEOUT,
      )
    }
  },
)
