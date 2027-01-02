/**
 * The mixed app whose Nave CSS only the Pages Router loads, on real `next build` runs. Where the App
 * Router loads none of Nave's CSS the layer order check prints nothing under either value of
 * `uncheckedLayerOrder`, and where prune cannot show that, the message that no route registers all
 * seven stays as it was. On a kept cache the answer follows the code.
 */
import { afterAll, afterEach, describe, expect, it } from 'vitest'

import type { AddedRow } from '../helpers/layer-order-pages-only-apps.ts'
import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'
import type { Edits } from '../helpers/source-variant.ts'

import { nextUnreadableVersionStop } from '../../src/layer-order-stops.ts'
import { nextUnreadableVersion } from '../../src/layer-order-texts.ts'
import {
  layoutWith,
  mixedApp,
  OWN_CSS,
  PAGES_APP,
  QUIET_APPS,
  recheck,
  rerecord,
  UNSETTLED_APPS,
} from '../helpers/layer-order-pages-only-apps.ts'
import { setSays } from '../helpers/layer-order-pages-only-builds.ts'
import { ASSETS_UNKNOWN, PARENTS_COUNTED } from '../helpers/layer-order-pages-only-mutants.ts'
import { both, buildSplit, textLines, versionOf } from '../helpers/layer-order-strict-next.ts'
import { isBesideNext, SKIP_REASON } from '../helpers/next-app.ts'
import { cells } from '../helpers/next-cells.ts'
import { skipReason } from '../helpers/preconditions.ts'
import { removeSourceVariants } from '../helpers/source-variant.ts'

const TIMEOUT = 900_000
const SKIP =
  SKIP_REASON ?? skipReason(isBesideNext('sass') ? undefined : 'sass is not installed beside next')
const suffix = SKIP === undefined ? '' : ` (skipped: ${SKIP})`

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

afterAll(removeSourceVariants)

/**
 * A mistake in how the record judges stylesheets that the app of a row catches, by row.
 */
const MISTAKES: Readonly<Record<string, Edits>> = { e: PARENTS_COUNTED, f: ASSETS_UNKNOWN }

const NEWEST = cells(['newest'])

/**
 * The rows built on a cell: the first two on the oldest Next.js, all of them on the newest.
 */
const quietRowsOf = (cell: Cell): [string, AddedRow][] =>
  Object.entries(QUIET_APPS).slice(0, cell.version === 'floor' ? 2 : undefined)

const NOTHING = { isStopped: false, texts: [] }

/**
 * Builds the app on the cell, which has to pass, and returns the layer order lines it printed.
 */
async function linesOfBuild(app: NextApp, cell: Cell): Promise<string[]> {
  const run = await buildSplit(app, cell)

  expect(run.code, both(run)).toBe(0)
  return textLines(`${run.stdout}\n${run.stderr}`)
}

/**
 * The mixed app with a row's files, removed after the test.
 */
async function made(...input: Parameters<typeof mixedApp>): Promise<NextApp> {
  const app = await mixedApp(...input)
  apps.push(app)
  return app
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-default-47: an App Router that loads none of Nave's CSS builds in silence${suffix}`,
  () => {
    for (const cell of cells()) {
      for (const [id, row] of quietRowsOf(cell)) {
        it(
          `AC-layer-order-default-47: ${cell.name}: row ${id}, ${row.name}: no layer order text under either value`,
          async () => {
            const app = await made(cell, row)

            expect(await linesOfBuild(app, cell)).toEqual([])
            expect(await recheck(app, 'error')).toEqual(NOTHING)
            if (id === 'g') return
            // Control: without the answer in the record, the same build is the case.
            setSays(app, undefined)

            expect(await recheck(app, 'warn')).toEqual({
              isStopped: false,
              texts: [nextUnreadableVersion(versionOf(app))],
            })
            expect(await recheck(app, 'error')).toEqual({
              isStopped: true,
              texts: [nextUnreadableVersionStop(versionOf(app))],
            })
            const mistake = MISTAKES[id]
            if (mistake === undefined) return
            await rerecord(app)
            expect(await recheck(app, 'warn')).toEqual(NOTHING)
            await rerecord(app, mistake)
            expect(await recheck(app, 'warn')).toEqual({
              isStopped: false,
              texts: [nextUnreadableVersion(versionOf(app))],
            })
          },
          TIMEOUT,
        )
      }
    }
  },
)

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-default-48: where prune cannot show it, the message and its stop stay${suffix}`,
  () => {
    for (const cell of NEWEST) {
      for (const [id, row] of Object.entries(UNSETTLED_APPS)) {
        it(
          `AC-layer-order-default-48: ${cell.name}: row ${id}, ${row.name}: the message once, its stop once, and the other texts as without the record's answer`,
          async () => {
            const app = await made(cell, row)
            const message = nextUnreadableVersion(versionOf(app))
            const stop = nextUnreadableVersionStop(versionOf(app))
            const lines = await linesOfBuild(app, cell)

            expect(lines.filter((line) => line.includes(message))).toHaveLength(1)
            const warned = await recheck(app, 'warn')
            const stopped = await recheck(app, 'error')
            expect(warned.texts).toHaveLength(lines.length)
            expect(warned.texts.filter((text) => text === message)).toHaveLength(1)
            expect(stopped.isStopped).toBe(true)
            expect(stopped.texts.filter((text) => text === stop)).toHaveLength(1)

            setSays(app, undefined)
            expect(await recheck(app, 'warn')).toEqual(warned)
            expect(await recheck(app, 'error')).toEqual(stopped)
          },
          TIMEOUT,
        )
      }
    }
  },
)

/**
 * What the record the last build wrote says of the App Router, and how that build ended.
 */
async function rebuilt(
  app: NextApp,
  cell: Cell,
  files: Readonly<Record<string, string>>,
): Promise<{ readonly code: number | null; readonly output: string; readonly says: unknown }> {
  app.write({ ...files })
  const run = await buildSplit(app, cell)
  return { code: run.code, output: both(run), says: app.record()?.isAppRouterWithoutNave }
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-default-52: on a kept cache the answer follows the code${suffix}`,
  () => {
    for (const cell of NEWEST) {
      it(
        `AC-layer-order-default-52: ${cell.name}: it is given, taken back when the App Router's stylesheet gains core's layers, and given again when it loses them`,
        async () => {
          const app = await made(cell, QUIET_APPS.b)
          const first = await rebuilt(app, cell, {})
          const gained = await rebuilt(app, cell, {
            'app/own.css': `@import url('@navecss/core/layers');\n${OWN_CSS}`,
          })
          const lost = await rebuilt(app, cell, { 'app/own.css': OWN_CSS })

          expect(first, first.output).toMatchObject({ code: 0, says: true })
          expect(gained, gained.output).toMatchObject({ code: 0, says: false })
          expect(lost, lost.output).toMatchObject({ code: 0, says: true })
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-default-52: ${cell.name}: after core's import moves from pages/_app to the root layout, no build passes on the answer of the code before`,
        async () => {
          const app = await made(cell, QUIET_APPS.b)
          const first = await rebuilt(app, cell, {})
          const moved = await rebuilt(app, cell, {
            'pages/_app.jsx': PAGES_APP['without core'],
            'app/layout.jsx': layoutWith("import '@navecss/core'", "import './own.css'"),
          })

          expect(first, first.output).toMatchObject({ code: 0, says: true })
          const isStale = moved.code !== 0 && /changed after .* read it/u.test(moved.output)
          expect(isStale || (moved.code === 0 && moved.says === false), moved.output).toBe(true)
        },
        TIMEOUT,
      )
    }
  },
)
