/**
 * AC-layer-order-guard-47, the real half: a CSS Module that registers no layer, in each boundary at
 * the app's root, which Next.js includes in every route, changes nothing. The build stops on both
 * routes when the root layout's order is inverted, as Chromium computes it, and prints nothing when
 * the order holds.
 */
import { describe, expect, it } from 'vitest'

import type { NextApp, Run } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { HAS_CHROMIUM } from '../helpers/chromium.ts'
import { displayAt, verdictOrThrow } from '../helpers/layer-order-next-apps-browser.ts'
import {
  checkLines,
  CORE_POSTCSS,
  hasCheckOutput,
  PLAIN_CONFIG,
  WITH_NAVE,
  writeFixture,
} from '../helpers/layer-order-next-apps.ts'
import { rootBoundaryFiles } from '../helpers/layer-order-strict-apps.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { endedBy, isStopBuild } from '../helpers/next-stop.ts'
import { createUnorderedApp } from '../helpers/unordered-app.ts'

const TIMEOUT = 900_000
const SKIP = SKIP_REASON ?? (HAS_CHROMIUM ? undefined : 'Chromium is not installed')
const suffix = SKIP === undefined ? '' : ` (skipped: ${SKIP})`

const PAGE = 'export default function Page() {\n  return <main />\n}\n'

/**
 * The two-route app with a CSS Module in each root boundary, in one order.
 */
function writeBoundaries(app: NextApp, order: 'bad' | 'good'): void {
  writeFixture(app, order)
  app.write({ 'app/about/page.jsx': PAGE, ...rootBoundaryFiles() })
}

/**
 * Both routes, by the inversion texts of a build.
 */
function expectBothInverted(run: Run, cell: Cell): void {
  expect(isStopBuild(run, cell), `${endedBy(run)}\n${run.output}`).toBe(true)
  const lines = checkLines(run.output)
  expect(lines, run.output).toHaveLength(2)
  for (const route of ['/', '/about']) {
    expect(
      lines.some((line) => line.includes(`the layers on route ${route} are out of`)),
      route,
    ).toBe(true)
  }
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-guard-47: a quiet stylesheet in a boundary at the app's root changes no verdict${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-guard-47: ${cell.name}: two routes, the bad order and three root boundaries with CSS Modules: the build stops naming both routes, as the browser computes`,
        async () => {
          const guarded = createUnorderedApp(WITH_NAVE, { nextRoot: await nextRootOf(cell) })
          try {
            writeBoundaries(guarded, 'bad')
            expect.hasAssertions()
            expectBothInverted(await guarded.next(['build', ...cell.flags]), cell)
          } finally {
            await guarded.remove()
          }

          const plain = createUnorderedApp(PLAIN_CONFIG, { nextRoot: await nextRootOf(cell) })
          try {
            plain.write({ 'postcss.config.mjs': CORE_POSTCSS })
            writeBoundaries(plain, 'bad')
            const built = await plain.next(['build', ...cell.flags])
            expect(built.code, built.output).toBe(0)
            const server = await plain.start()
            try {
              for (const route of ['/', '/about']) {
                await server.get(route)
                const display = await displayAt(server.origin, 'bad', route)
                expect(verdictOrThrow(display, `${route} on ${cell.name}`), route).toBe('inverted')
              }
            } finally {
              await server.stop()
            }
          } finally {
            await plain.remove()
          }
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-guard-47: ${cell.name}: the same app in the good order builds and prints nothing`,
        async () => {
          const app = createUnorderedApp(WITH_NAVE, { nextRoot: await nextRootOf(cell) })
          try {
            writeBoundaries(app, 'good')
            const run = await app.next(['build', ...cell.flags])

            expect(run.code, run.output).toBe(0)
            expect(hasCheckOutput(run.output), run.output).toBe(false)
          } finally {
            await app.remove()
          }
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-guard-47: ${cell.name}: control: the same two routes without the CSS Modules stop the build on both`,
        async () => {
          const app = createUnorderedApp(WITH_NAVE, { nextRoot: await nextRootOf(cell) })
          try {
            writeFixture(app, 'bad')
            app.write({ 'app/about/page.jsx': PAGE })
            expect.hasAssertions()
            expectBothInverted(await app.next(['build', ...cell.flags]), cell)
          } finally {
            await app.remove()
          }
        },
        TIMEOUT,
      )
    }
  },
)
