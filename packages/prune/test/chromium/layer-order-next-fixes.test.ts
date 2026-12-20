/**
 * The offenders and the fixes the layer order check's messages print, on real `next build` runs:
 * AC-layer-order-guard-40 (the condition clause, rows a to g) and AC-layer-order-guard-41 (the
 * fixes of the two warnings). Each offender is built into an App Router route and the printed
 * message is read; the fix the message names (Nave's layers first in the root layout) is applied,
 * and Chromium says whether the page then holds.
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
  HEADER_FILES,
  layoutOf,
  PLAIN_CONFIG,
} from '../helpers/layer-order-next-apps.ts'
import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { endedBy, isStopBuild } from '../helpers/next-stop.ts'

const TIMEOUT = 900_000
const SKIP = SKIP_REASON ?? (HAS_CHROMIUM ? undefined : 'Chromium is not installed')
const suffix = SKIP === undefined ? '' : ` (skipped: ${SKIP})`

const HEADER = "import { Header } from './header'"

/**
 * The text with whitespace removed, so a minifier's spacing does not matter when a condition is
 * compared with what the message prints.
 */
function squeezed(text: string): string {
  return text.replaceAll(/\s/gu, '')
}

interface Row {
  /**
   * The conditions the message must print, outermost first, whitespace aside; none for an
   * unconditional offender.
   */
  readonly conditions: readonly string[]
  /**
   * The stylesheet: the registration of the two layers the probes sit in, written empty so the
   * probes' own stylesheet (which comes after Nave's layers) supplies the `display: block`.
   */
  readonly css: string
  readonly name: string
  readonly title: string
}

const BODY =
  '@layer overrides { .x { color: inherit } }\n@layer components.consumer { .y { color: inherit } }\n'

const ROWS: readonly Row[] = [
  {
    name: 'a',
    title: '@media (min-width: 600px)',
    conditions: ['@media (min-width: 600px)'],
    css: `@media (min-width: 600px) {\n${BODY}}\n`,
  },
  {
    name: 'b',
    title: '@supports (display: grid)',
    conditions: ['@supports (display: grid)'],
    css: `@supports (display: grid) {\n${BODY}}\n`,
  },
  // Turbopack's minifier writes `0px` as `0`, so the condition is written with a unit it keeps.
  {
    name: 'c',
    title: '@container (min-width: 1px)',
    conditions: ['@container (min-width: 1px)'],
    css: `@container (min-width: 1px) {\n${BODY}}\n`,
  },
  {
    name: 'e',
    title: '@media screen { @supports (display: grid) { ... } }',
    conditions: ['@media screen', '@supports (display: grid)'],
    css: `@media screen {\n  @supports (display: grid) {\n${BODY}  }\n}\n`,
  },
  { name: 'f', title: 'unconditional', conditions: [], css: BODY },
  {
    name: 'g',
    title: 'a layer nested in a style rule',
    conditions: [],
    css: '.a {\n  @layer overrides { color: inherit }\n  @layer components.consumer { color: inherit }\n}\n',
  },
]

/**
 * The files of a route that imports the offender before Nave's layers, or after them when `isFixed`.
 */
function offenderFiles(css: string, isFixed: boolean): Record<string, string> {
  return {
    ...HEADER_FILES,
    'app/offender.css': css,
    'app/layout.jsx': layoutOf(
      isFixed
        ? ["import './app.css'", "import './offender.css'", HEADER]
        : ["import './offender.css'", "import './app.css'", HEADER],
    ),
  }
}

/**
 * Builds `files` under `withNave()` on the cell, then, if `isServed`, serves the build and reads
 * the probes in Chromium.
 */
async function buildWith(
  cell: Cell,
  files: Record<string, string>,
  isServed: boolean,
  route = '/',
): Promise<Run & { verdict?: 'holds' | 'inverted' }> {
  const app = createNextApp(undefined, { nextRoot: await nextRootOf(cell) })
  try {
    // A file may stand where the app has its own layout and page: those go first.
    if ('app/(plain)/layout.jsx' in files) {
      app.delete('app/layout.jsx')
      app.delete('app/page.jsx')
    }
    app.write(files)
    const run = await app.next(['build', ...cell.flags])
    if (!isServed || run.code !== 0) return run
    const server = await app.start()
    // The server binds its port a moment after it starts: the first request waits for it.
    await server.get('/')
    try {
      const display = await displayAt(server.origin, 'good', route)
      return { ...run, verdict: verdictOrThrow(display, `${cell.name}, fixed`) }
    } finally {
      await server.stop()
    }
  } finally {
    await app.remove()
  }
}

/**
 * The browser's probes on a build that no check stops (no `withNave()`, core's own plugin).
 */
async function browserOf(
  cell: Cell,
  files: Record<string, string>,
): Promise<{ consumer: string; overrides: string }> {
  const app: NextApp = createNextApp(PLAIN_CONFIG, { nextRoot: await nextRootOf(cell) })
  try {
    app.write({ ...files, 'postcss.config.mjs': CORE_POSTCSS })
    const run = await app.next(['build', ...cell.flags])
    expect(run.code, run.output).toBe(0)
    const server = await app.start()
    // The server binds its port a moment after it starts: the first request waits for it.
    await server.get('/')
    try {
      return await displayAt(server.origin, 'good', '/')
    } finally {
      await server.stop()
    }
  } finally {
    await app.remove()
  }
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-guard-40: the condition clause on a Next.js route, and the fix that clears it${suffix}`,
  () => {
    for (const cell of cells()) {
      for (const row of ROWS) {
        it(
          `AC-layer-order-guard-40: ${cell.name}: row ${row.name} (${row.title}): the message ${row.conditions.length > 0 ? 'holds the condition clause' : 'holds no condition clause'}, and the layers import first clears it`,
          async () => {
            const built = await buildWith(cell, offenderFiles(row.css, false), false)
            expect(isStopBuild(built, cell), `${endedBy(built)}\n${built.output}`).toBe(true)
            const [line] = checkLines(built.output)
            expect(line, built.output).toBeDefined()
            expect(line).toContain('@layer overrides is registered in')
            const hasClause = line!.includes('It is registered under')
            expect(hasClause).toBe(row.conditions.length > 0)
            const flat = squeezed(line!)
            let at = -1
            for (const condition of row.conditions) {
              const found = flat.indexOf(squeezed(condition), at + 1)
              expect(found, `${condition} in the message of ${row.name}`).toBeGreaterThan(at)
              at = found
            }

            const fixed = await buildWith(cell, offenderFiles(row.css, true), true)
            expect(fixed.code, fixed.output).toBe(0)
            expect(hasCheckOutput(fixed.output), fixed.output).toBe(false)
            expect(fixed.verdict).toBe('holds')
          },
          TIMEOUT,
        )
      }

      // A stylesheet a route imports cannot carry a media attribute, so row d has no App Router
      // form: it is listed as skipped, not left out.
      it.todo(
        `AC-layer-order-guard-40: ${cell.name}: row d (a stylesheet linked with media="print"): no App Router form`,
      )

      it(
        `AC-layer-order-guard-40: ${cell.name}: control: row f is inverted in the browser, and row a with a condition that is false where it is viewed (a stated residual: the build counts it) fails the build while the page computes holds`,
        async () => {
          const unconditional = await browserOf(cell, offenderFiles(ROWS[4]!.css, false))
          expect(verdictOrThrow(unconditional, `row f on ${cell.name}`)).toBe('inverted')

          // The residual: the reader does not evaluate conditions, so a false one is counted, the
          // build fails and the browser, which never registers the layers, holds.
          const never = `@media (min-width: 99999px) {\n${BODY}}\n`
          const built = await buildWith(cell, offenderFiles(never, false), false)
          expect(isStopBuild(built, cell), `${endedBy(built)}\n${built.output}`).toBe(true)
          expect(squeezed(checkLines(built.output)[0] ?? '')).toContain('min-width:99999px')
          const held = await browserOf(cell, offenderFiles(never, false))
          expect(verdictOrThrow(held, `the false condition on ${cell.name}`)).toBe('holds')
        },
        TIMEOUT,
      )
    }
  },
)

const SHOP_PAGE = 'export default function Page() {\n  return <main />\n}\n'
const LOADING_CSS = '.root {\n  color: red;\n}\n'
const LOADING = (isImporting: boolean): string =>
  `${isImporting ? "import styles from './loading.module.css'\n\n" : ''}export default function Loading() {\n  return <p${isImporting ? ' className={styles.root}' : ''}>loading</p>\n}\n`

/**
 * An app whose `/shop` route has a `loading` that imports a CSS Module, or, when `isFixed`, a
 * layout that imports it in place of `loading`. The root layout is `layout`, and `module` is the
 * CSS Module's text.
 */
function shopFiles(options: {
  isFixed: boolean
  layout: readonly string[]
  module: string
}): Record<string, string> {
  const { isFixed, layout, module } = options
  return {
    ...HEADER_FILES,
    'app/layout.jsx': layoutOf(layout),
    'app/shop/page.jsx': SHOP_PAGE,
    'app/shop/loading.jsx': LOADING(!isFixed),
    'app/shop/loading.module.css': module,
    ...(isFixed && {
      'app/shop/layout.jsx':
        "import './loading.module.css'\n\nexport default function ShopLayout({ children }) {\n  return children\n}\n",
    }),
  }
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-guard-41: the fixes the Next warnings print make the warning go away${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-guard-41: ${cell.name}: (a) a route registering only components.consumer and overrides warns once, and Nave's layers first in the root layout clears it`,
        async () => {
          // Two root layouts, as route groups: `/` has Nave's CSS, which gives the plugin a record
          // to check against, and `/plain` registers the two layers of the probe stylesheet only.
          const { 'app/page.jsx': headerPage = '', ...headerFiles } = HEADER_FILES
          const written = {
            ...headerFiles,
            'app/(nave)/layout.jsx': layoutOf([
              "import '../app.css'",
              "import { Header } from '../header'",
            ]),
            'app/(nave)/page.jsx': headerPage,
            'app/(plain)/layout.jsx': layoutOf(["import { Header } from '../header'"]),
            'app/(plain)/plain/page.jsx': headerPage,
          }
          const as = await buildWith(cell, written, false)
          expect(as.code, as.output).toBe(0)
          const lines = checkLines(as.output)
          expect(lines, as.output).toHaveLength(1)
          expect(lines[0]).toContain(
            'the layer order was not checked on 1 App Router route: /plain.',
          )
          expect(lines[0]).toContain('register some of Nave')
          expect(lines[0]).toContain('@navecss/core/layers')

          const fixed = await buildWith(
            cell,
            {
              ...written,
              'app/(plain)/layout.jsx': layoutOf([
                "import '@navecss/core/layers'",
                "import { Header } from '../header'",
              ]),
            },
            true,
            '/plain',
          )
          expect(fixed.code, fixed.output).toBe(0)
          expect(hasCheckOutput(fixed.output), fixed.output).toBe(false)
          expect(fixed.verdict).toBe('holds')
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-guard-41: ${cell.name}: (b) a CSS Module imported by loading warns once, and the same module imported from the route's layout clears it`,
        async () => {
          const layout = ["import './app.css'", HEADER]
          const as = await buildWith(
            cell,
            shopFiles({ isFixed: false, layout, module: LOADING_CSS }),
            false,
          )
          expect(as.code, as.output).toBe(0)
          const lines = checkLines(as.output)
          expect(lines, as.output).toHaveLength(1)
          expect(lines[0]).toContain(
            'the layer order was not checked on 1 App Router route: /shop (app/shop/loading)',
          )

          const fixed = await buildWith(
            cell,
            shopFiles({ isFixed: true, layout, module: LOADING_CSS }),
            true,
            '/shop',
          )
          expect(fixed.code, fixed.output).toBe(0)
          expect(hasCheckOutput(fixed.output), fixed.output).toBe(false)
          expect(fixed.verdict).toBe('holds')
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-guard-41: ${cell.name}: control: a loading CSS Module that registers overrides warns as written, and after the fix fails the build as an inversion`,
        async () => {
          const module = '@layer overrides {\n  .root {\n    color: red;\n  }\n}\n'
          const layout = ["import './app.css'", HEADER]
          const as = await buildWith(cell, shopFiles({ isFixed: false, layout, module }), false)
          expect(as.code, as.output).toBe(0)
          expect(checkLines(as.output), as.output).toHaveLength(1)
          expect(checkLines(as.output)[0]).toContain('app/shop/loading')

          // The fix hands the route to the check: the module is imported by the root layout,
          // ahead of Nave's layers, where the check reads it whole.
          const files = {
            ...shopFiles({ isFixed: true, layout, module }),
            'app/layout.jsx': layoutOf([
              "import './shop/loading.module.css'",
              "import './app.css'",
              HEADER,
            ]),
          }
          const fixed = await buildWith(cell, files, false)
          expect(isStopBuild(fixed, cell), `${endedBy(fixed)}\n${fixed.output}`).toBe(true)
          expect(checkLines(fixed.output)[0]).toContain('@layer overrides is registered in')
          const display = await browserOf(cell, files)
          // The overrides probe sits in the layer the module registered first, so it loses.
          expect(display.overrides).toBe('none')
        },
        TIMEOUT,
      )
    }
  },
)
