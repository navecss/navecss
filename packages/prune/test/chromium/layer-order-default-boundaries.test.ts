/**
 * AC-layer-order-default-06 on real `next build` runs, read in Chromium: a stylesheet a root
 * boundary, a root `template` or a slot brings no longer hides an inversion, nor warns an app whose
 * layers are in order, on every cell. One build per kind of file.
 */
import { describe, expect, it } from 'vitest'

import type { EntrySpec } from '../helpers/layer-order-placed-apps.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { nextOtherEntry, nextSomeLayers } from '../../src/layer-order-texts.ts'
import { HAS_CHROMIUM } from '../helpers/chromium.ts'
import {
  entryFiles,
  entryNames,
  invertedRoutes,
  listedIn,
  naveImports,
  nestedLayout,
  pageIn,
  rootLayout,
  sheetImport,
  withGuarded,
} from '../helpers/layer-order-placed-apps.ts'
import { plainReading, servedReading } from '../helpers/layer-order-placed-served.ts'
import { both, orderLines, stopCount, textLines } from '../helpers/layer-order-strict-next.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells } from '../helpers/next-cells.ts'

const TIMEOUT = 900_000
const SKIP = SKIP_REASON ?? (HAS_CHROMIUM ? undefined : 'Chromium is not installed')
const suffix = SKIP === undefined ? '' : ` (skipped: ${SKIP})`

const ROUTES = ['/', '/shop']

type Placed = Pick<EntrySpec, 'directory' | 'kind' | 'slotFiles'>

/**
 * The files that bring the stylesheet, one build each. A root slot has a page for each route.
 */
const PLACED: readonly Placed[] = [
  { directory: 'app', kind: 'error' },
  { directory: 'app', kind: 'loading' },
  { directory: 'app', kind: 'not-found' },
  { directory: 'app', kind: 'template (server)' },
  { directory: 'app', kind: 'slot', slotFiles: ['page', 'shop/page'] },
  { directory: 'app/shop', kind: 'loading' },
  { directory: 'app/shop', kind: 'slot' },
]

/**
 * What the root layout and each page import: Nave's layers first in the root layout (`good`),
 * after a stylesheet that registers two of them (`bad`), or in each page and not in the root layout
 * (`pages`).
 */
type Imports = 'bad' | 'good' | 'pages'

const ROOT_IMPORTS: Readonly<Record<Imports, readonly string[]>> = {
  bad: [sheetImport('app', 'app/early.css'), sheetImport('app', 'app/setup.css')],
  good: [sheetImport('app', 'app/setup.css'), sheetImport('app', 'app/early.css')],
  pages: [],
}

/**
 * The app of the routes `/` and `/shop` with a stylesheet brought by `placed`, or by nothing.
 */
function appOf(
  imports: Imports,
  placed: Placed | undefined,
  layer?: string,
): Record<string, string> {
  const isPages = imports === 'pages'
  const hasRootSlot = placed?.kind === 'slot' && placed.directory === 'app'
  const hasNestedSlot = placed?.kind === 'slot' && placed.directory === 'app/shop'
  return {
    'app/layout.jsx': rootLayout(ROOT_IMPORTS[imports], hasRootSlot),
    'app/page.jsx': pageIn('app', isPages ? naveImports('app') : []),
    'app/shop/page.jsx': pageIn('app/shop', isPages ? naveImports('app/shop') : []),
    ...(hasNestedSlot && { 'app/shop/layout.jsx': nestedLayout([], true) }),
    ...(placed !== undefined &&
      entryFiles({ ...placed, style: 'module', ...(layer !== undefined && { layer }) })),
  }
}

/**
 * What a build that passes warns of. Next.js gives a slot's page a manifest of its own under the
 * route's address, without the layers the route's page brings and, on webpack, with every route's
 * slot page, so a route with one can be read twice and be listed for some of its layers too.
 */
function warningsOf(stderr: string): { files: string[]; reasons: string[]; routes: string[] } {
  const others = textLines(stderr).filter((line) => line.includes(nextOtherEntry(listedIn(line))))
  const some = textLines(stderr).filter((line) => line.includes(nextSomeLayers(listedIn(line))))
  const listed = others.flatMap((line) => listedIn(line))
  return {
    files: listed.flatMap((item) => item.replaceAll(/^\S+ \(|\)$/gu, '').split(', ')),
    reasons: [...others.map(() => 'other entry'), ...some.map(() => 'some layers')],
    routes: [...new Set(listed.map((item) => item.split(' ', 1)[0]!))].toSorted((a, b) =>
      a.localeCompare(b),
    ),
  }
}

/**
 * A build that prints nothing, whose routes hold.
 */
async function expectSilent(cell: Cell, files: Record<string, string>): Promise<void> {
  await withGuarded(cell, files, 'absent', async ({ run }, app) => {
    expect(run.code, both(run)).toBe(0)
    expect([...orderLines(run.stdout), ...orderLines(run.stderr)], both(run)).toEqual([])
    const { orders } = await servedReading(app, ROUTES)
    expect(orders).toEqual({ '/': 'holds', '/shop': 'holds' })
  })
}

/**
 * A build that stops on both routes and says nothing else, whose routes are inverted.
 */
async function expectInversions(cell: Cell, files: Record<string, string>): Promise<void> {
  await withGuarded(cell, files, 'absent', async ({ run }) => {
    expect(run.code, both(run)).not.toBe(0)
    expect(invertedRoutes(run.stderr), both(run)).toEqual(ROUTES)
    expect(textLines(run.stderr), both(run)).toHaveLength(2)
    expect(stopCount(run.stderr), both(run)).toBe(2)
    await Promise.resolve()
  })
  const { orders } = await plainReading(cell, files, ROUTES)
  expect(orders).toEqual({ '/': 'inverted', '/shop': 'inverted' })
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-default-06: a stylesheet outside the layouts and page neither hides an inversion nor warns an app in order${suffix}`,
  () => {
    for (const cell of cells()) {
      for (const placed of PLACED) {
        const where = `${cell.name}: ${placed.directory}, ${placed.kind}`

        it(
          `AC-layer-order-default-06: ${where}: (a) a quiet stylesheet and the layers in order: exit 0, nothing printed, the browser holds`,
          async () => {
            expect.hasAssertions()
            await expectSilent(cell, appOf('good', placed))
          },
          TIMEOUT,
        )

        it(
          `AC-layer-order-default-06: ${where}: (b) a quiet stylesheet and the layers out of order: the build stops on each route, the browser is inverted`,
          async () => {
            expect.hasAssertions()
            await expectInversions(cell, appOf('bad', placed))
          },
          TIMEOUT,
        )

        it(
          `AC-layer-order-default-06: ${where}: (c) a stylesheet in components.consumer below a root layout that opens with the layers: exit 0, nothing printed, the browser holds`,
          async () => {
            expect.hasAssertions()
            await expectSilent(cell, appOf('good', placed, 'components.consumer'))
          },
          TIMEOUT,
        )

        it(
          `AC-layer-order-default-06: ${where}: (d) the same stylesheet where only the pages bring the layers: exit 0 with one warning naming that file only`,
          async () => {
            expect.hasAssertions()
            const files = appOf('pages', placed, 'components.consumer')
            await withGuarded(cell, files, 'absent', async ({ run }) => {
              expect(run.code, both(run)).toBe(0)
              const { files: named, reasons, routes } = warningsOf(run.stderr)
              expect(textLines(run.stderr), both(run)).toHaveLength(reasons.length)
              expect(reasons.slice(0, 1), both(run)).toEqual(['other entry'])
              expect(reasons.slice(1), both(run)).toEqual(
                placed.kind === 'slot' && reasons.length > 1 ? ['some layers'] : [],
              )
              expect(routes, both(run)).toEqual(placed.directory === 'app' ? ROUTES : ['/shop'])
              expect(new Set(named), both(run)).toEqual(
                new Set(entryNames({ ...placed, style: 'module' })),
              )
              await Promise.resolve()
            })
          },
          TIMEOUT,
        )
      }

      it(
        `AC-layer-order-default-06: ${cell.name}: control: (b) without the stylesheet stops on the same routes`,
        async () => {
          expect.hasAssertions()
          await expectInversions(cell, appOf('bad', undefined))
        },
        TIMEOUT,
      )
    }
  },
)
