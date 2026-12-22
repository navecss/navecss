/**
 * AC-layer-order-strict-08 on real `next build` runs, read in Chromium: under the opt-in the build
 * stops on each route it could not check, and each fix its text prints clears the stop, with the
 * route holding in the browser.
 */
import { describe, expect, it } from 'vitest'

import type { Shape, Split } from '../helpers/layer-order-strict-next.ts'
import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import {
  nextExternalImportStop,
  nextOtherEntryStop,
  nextSomeLayersStop,
} from '../../src/layer-order-stops.ts'
import { nextExternalImport, nextOtherEntry, nextSomeLayers } from '../../src/layer-order-texts.ts'
import { HAS_CHROMIUM } from '../helpers/chromium.ts'
import { displayAt, verdictOrThrow } from '../helpers/layer-order-next-apps-browser.ts'
import { externalFiles, serveExternal } from '../helpers/layer-order-next-apps-external.ts'
import { HEADER_FILES, layoutOf } from '../helpers/layer-order-next-apps.ts'
import { OVERRIDES_MODULE, writeShop, writeSomeLayers } from '../helpers/layer-order-strict-apps.ts'
import {
  both,
  buildSplit,
  configOf,
  linesHolding,
  orderLines,
  stopCount,
  textLines,
} from '../helpers/layer-order-strict-next.ts'
import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'

const TIMEOUT = 900_000
const SKIP = SKIP_REASON ?? (HAS_CHROMIUM ? undefined : 'Chromium is not installed')
const suffix = SKIP === undefined ? '' : ` (skipped: ${SKIP})`

const SHOP = '/shop (app/shop/loading)'

/**
 * Builds the app `write` describes under `shape` on the cell, then hands the run and the app to
 * `read` before the app is removed.
 */
async function built<Result>(
  cell: Cell,
  shape: Shape,
  write: (app: NextApp) => void,
  read: (run: Split, app: NextApp) => Result | Promise<Result>,
): Promise<Result> {
  const app = createNextApp(configOf(shape), { nextRoot: await nextRootOf(cell) })
  try {
    write(app)
    return await read(await buildSplit(app, cell), app)
  } finally {
    await app.remove()
  }
}

/**
 * What Chromium computes for the route of a build that exited 0, served with `next start`.
 */
async function verdictAt(app: NextApp, cell: Cell, route: string): Promise<'holds' | 'inverted'> {
  const server = await app.start()
  try {
    // The server binds its port a moment after it starts: the first request waits for it.
    await server.get('/')
    return verdictOrThrow(await displayAt(server.origin, 'good', route), `${route} on ${cell.name}`)
  } finally {
    await server.stop()
  }
}

/**
 * The checks a stop row makes of one run: it ended non-zero, its text is once on stderr followed by
 * the stop line counting 1, and the same reason's warning is on neither stream.
 */
function expectStopped(run: Split, stop: string, warning: string): void {
  expect(run.code, both(run)).not.toBe(0)
  expect(linesHolding(run.stderr, stop), both(run)).toBe(1)
  expect(stopCount(run.stderr), both(run)).toBe(1)
  expect(linesHolding(run.stdout, warning) + linesHolding(run.stderr, warning), both(run)).toBe(0)
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-strict-08: under the opt-in the build stops on each route it cannot check, and each printed fix clears the stop${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-strict-08: ${cell.name}: app (a), a route registering only components.consumer and overrides: stops with the some-layers text, the default warns, the fix clears it and the route holds`,
        async () => {
          await built(
            cell,
            'opt-in',
            (app) => writeSomeLayers(app),
            (run) => {
              expectStopped(run, nextSomeLayersStop(['/plain']), nextSomeLayers(['/plain']))
            },
          )
          await built(
            cell,
            'default',
            (app) => writeSomeLayers(app),
            (run) => {
              expect(run.code, both(run)).toBe(0)
              expect(linesHolding(run.stderr, nextSomeLayers(['/plain'])), both(run)).toBe(1)
              expect(textLines(run.stderr)).toHaveLength(1)
            },
          )
          await built(
            cell,
            'opt-in',
            (app) => writeSomeLayers(app, true),
            async (run, app) => {
              expect(run.code, both(run)).toBe(0)
              expect(orderLines(run.stdout), both(run)).toEqual([])
              expect(orderLines(run.stderr), both(run)).toEqual([])
              expect(await verdictAt(app, cell, '/plain')).toBe('holds')
            },
          )
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-strict-08: ${cell.name}: app (b), a CSS Module imported by loading: stops with the other-entry text, the default warns, the module imported from the layout clears it and the route holds`,
        async () => {
          await built(
            cell,
            'opt-in',
            (app) => writeShop(app),
            (run) => {
              expectStopped(run, nextOtherEntryStop([SHOP]), nextOtherEntry([SHOP]))
            },
          )
          await built(
            cell,
            'default',
            (app) => writeShop(app),
            (run) => {
              expect(run.code, both(run)).toBe(0)
              expect(linesHolding(run.stderr, nextOtherEntry([SHOP])), both(run)).toBe(1)
              expect(textLines(run.stderr)).toHaveLength(1)
            },
          )
          await built(
            cell,
            'opt-in',
            (app) => writeShop(app, { isFixed: true }),
            async (run, app) => {
              expect(run.code, both(run)).toBe(0)
              expect(orderLines(run.stdout), both(run)).toEqual([])
              expect(orderLines(run.stderr), both(run)).toEqual([])
              expect(await verdictAt(app, cell, '/shop')).toBe('holds')
            },
          )
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-strict-08: ${cell.name}: control: a loading CSS Module that registers overrides stops with the other-entry text as written, and after the fix with inversion texts alone`,
        async () => {
          const layout = ["import './app.css'", "import { Header } from './header'"]
          await built(
            cell,
            'opt-in',
            (app) => writeShop(app, { module: OVERRIDES_MODULE }),
            (run) => {
              expectStopped(run, nextOtherEntryStop([SHOP]), nextOtherEntry([SHOP]))
            },
          )
          await built(
            cell,
            'opt-in',
            (app) => {
              writeShop(app, { isFixed: true, layout, module: OVERRIDES_MODULE })
              app.write({
                'app/layout.jsx': layoutOf([
                  "import './shop/loading.module.css'",
                  "import './app.css'",
                  "import { Header } from './header'",
                ]),
                ...HEADER_FILES,
              })
            },
            (run) => {
              expect(run.code, both(run)).not.toBe(0)
              const texts = textLines(run.stderr)
              expect(texts.length, both(run)).toBeGreaterThan(0)
              for (const line of texts) expect(line).toContain("are out of Nave's order")
              expect(run.stderr).not.toContain('the layer order was not checked')
              expect(stopCount(run.stderr), both(run)).toBe(texts.length)
            },
          )
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-strict-08: ${cell.name}: the one-route app with an external @import at byte 0: stops with the external-import text, the default warns, the <link> fix clears it and the route holds`,
        async () => {
          const external = await serveExternal()
          const listed = [`/ (${external.url})`]
          try {
            await built(
              cell,
              'opt-in',
              (app) => app.write(externalFiles('import-first', external.url)),
              (run) => {
                expectStopped(run, nextExternalImportStop(listed), nextExternalImport(listed))
              },
            )
            await built(
              cell,
              'default',
              (app) => app.write(externalFiles('import-first', external.url)),
              (run) => {
                expect(run.code, both(run)).toBe(0)
                expect(linesHolding(run.stderr, nextExternalImport(listed)), both(run)).toBe(1)
                expect(textLines(run.stderr)).toHaveLength(1)
              },
            )
            await built(
              cell,
              'opt-in',
              (app) => app.write(externalFiles('link', external.url)),
              async (run, app) => {
                expect(run.code, both(run)).toBe(0)
                expect(orderLines(run.stdout), both(run)).toEqual([])
                expect(orderLines(run.stderr), both(run)).toEqual([])
                expect(await verdictAt(app, cell, '/')).toBe('holds')
              },
            )
          } finally {
            await external.stop()
          }
        },
        TIMEOUT,
      )
    }
  },
)
