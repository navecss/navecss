/**
 * AC-layer-order-guard-47, the real half: a CSS Module in a boundary at the app's root, which
 * Next.js includes in every route, puts every route under the other-entry warning, so the build
 * stops on none, though the browser computes the inverted order on each. The same app without
 * the modules stops the build on both routes.
 */
import { describe, expect, it } from 'vitest'

import { HAS_CHROMIUM } from '../helpers/chromium.ts'
import { displayAt, verdictOrThrow } from '../helpers/layer-order-next-apps-browser.ts'
import {
  checkLines,
  CORE_POSTCSS,
  PLAIN_CONFIG,
  WITH_NAVE,
  writeFixture,
} from '../helpers/layer-order-next-apps.ts'
import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { endedBy, isStopBuild } from '../helpers/next-stop.ts'

const TIMEOUT = 900_000
const SKIP = SKIP_REASON ?? (HAS_CHROMIUM ? undefined : 'Chromium is not installed')
const suffix = SKIP === undefined ? '' : ` (skipped: ${SKIP})`

const PAGE = 'export default function Page() {\n  return <main />\n}\n'

/**
 * The root boundaries, each importing a CSS Module: `error` (a client component), `loading` and
 * `not-found`.
 */
const BOUNDARIES: Record<string, string> = {
  'app/error.jsx':
    "'use client'\nimport styles from './error.module.css'\n\nexport default function Error() {\n  return <p className={styles.x}>error</p>\n}\n",
  'app/error.module.css': '.x {\n  color: red;\n}\n',
  'app/loading.jsx':
    "import styles from './loading.module.css'\n\nexport default function Loading() {\n  return <p className={styles.x}>loading</p>\n}\n",
  'app/loading.module.css': '.x {\n  color: red;\n}\n',
  'app/not-found.jsx':
    "import styles from './not-found.module.css'\n\nexport default function NotFound() {\n  return <p className={styles.x}>missing</p>\n}\n",
  'app/not-found.module.css': '.x {\n  color: red;\n}\n',
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-guard-47: a boundary stylesheet at the app's root puts every route under one warning${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-guard-47: ${cell.name}: two routes, the bad order and three root boundaries with CSS Modules: one other-entry warning listing both routes, no stop, the browser inverted on both`,
        async () => {
          const guarded = createNextApp(WITH_NAVE, { nextRoot: await nextRootOf(cell) })
          try {
            writeFixture(guarded, 'bad')
            guarded.write({ 'app/about/page.jsx': PAGE, ...BOUNDARIES })
            const run = await guarded.next(['build', ...cell.flags])

            expect(run.code, run.output).toBe(0)
            const lines = checkLines(run.output)
            expect(lines, run.output).toHaveLength(1)
            expect(lines[0]).toContain('the layer order was not checked on 2 App Router routes: ')
            expect(lines[0]).toMatch(/\/ \(app\/[\w/, -]+\)/u)
            expect(lines[0]).toMatch(/\/about \(app\/[\w/, -]+\)/u)
            for (const name of ['app/error', 'app/loading', 'app/not-found']) {
              expect(lines[0], name).toContain(name)
            }
          } finally {
            await guarded.remove()
          }

          const plain = createNextApp(PLAIN_CONFIG, { nextRoot: await nextRootOf(cell) })
          try {
            plain.write({ 'postcss.config.mjs': CORE_POSTCSS })
            writeFixture(plain, 'bad')
            plain.write({ 'app/about/page.jsx': PAGE, ...BOUNDARIES })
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
        `AC-layer-order-guard-47: ${cell.name}: control: the same two routes without the CSS Modules stop the build on both`,
        async () => {
          const app = createNextApp(WITH_NAVE, { nextRoot: await nextRootOf(cell) })
          try {
            writeFixture(app, 'bad')
            app.write({ 'app/about/page.jsx': PAGE })
            const run = await app.next(['build', ...cell.flags])

            expect(isStopBuild(run, cell), `${endedBy(run)}\n${run.output}`).toBe(true)
            const lines = checkLines(run.output)
            expect(lines, run.output).toHaveLength(2)
            expect(lines.some((line) => line.includes('the layers on route / are out of'))).toBe(
              true,
            )
            expect(
              lines.some((line) => line.includes('the layers on route /about are out of')),
            ).toBe(true)
          } finally {
            await app.remove()
          }
        },
        TIMEOUT,
      )
    }
  },
)
