/**
 * AC-layer-order-strict-10, -11, -13, -17 and -18 on real `next build` runs: the build-level case
 * on a Pages Router app, with and without a route handler in the App Router, the mixed app and its fix, the readings the check vouches for under the
 * opt-in, and builds with no record from `@navecss/prune/postcss`.
 */
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Fixture } from '../helpers/layer-order-next-apps.ts'
import type { NoRecordRow } from '../helpers/layer-order-strict-apps.ts'
import type { Shape, Split } from '../helpers/layer-order-strict-next.ts'
import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { routeManifests } from '../../src/layer-order-manifests.ts'
import { nextSomeLayersStop, nextUnreadableVersionStop } from '../../src/layer-order-stops.ts'
import { nextInversion, nextUnreadableVersion } from '../../src/layer-order-texts.ts'
import { NO_RECORD } from '../../src/texts.ts'
import { readerVerdict, textsOf } from '../helpers/layer-order-next-apps-readers.ts'
import {
  CORE_POSTCSS,
  HEADER_FILES,
  layoutOf,
  PROBE_CSS,
  SETUP_CSS,
  writeFixture,
} from '../helpers/layer-order-next-apps.ts'
import { noRecordFiles } from '../helpers/layer-order-strict-apps.ts'
import {
  both,
  buildSplit,
  configOf,
  INLINE_CSS,
  lineFaultOf,
  linesHolding,
  orderLines,
  stopCount,
  textLines,
  versionOf,
} from '../helpers/layer-order-strict-next.ts'
import {
  writeHandlerApp,
  writeMixed,
  writeMixedFixed,
  writePagesOnly,
  writeTwoRoots,
} from '../helpers/layer-order-strict-pages-apps.ts'
import { isBesideNext, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { skipReason } from '../helpers/preconditions.ts'
import { createUnorderedApp } from '../helpers/unordered-app.ts'

const TIMEOUT = 900_000
const suffix = SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`
// The mixed app imports a Sass file, and sass is an optional peer of Next.js.
const SASS_SKIP =
  SKIP_REASON ?? skipReason(isBesideNext('sass') ? undefined : 'sass is not installed beside next')
const sassSuffix = SASS_SKIP === undefined ? '' : ` (skipped: ${SASS_SKIP})`

/**
 * Builds an app the `write` function describes, under `shape`, on the cell, and hands the run and
 * the app to `read` before the app is removed.
 */
async function built<Result>(
  cell: Cell,
  shape: Shape,
  write: (app: NextApp) => void,
  read: (run: Split, app: NextApp) => Result | Promise<Result>,
): Promise<Result> {
  const app = createUnorderedApp(configOf(shape), { nextRoot: await nextRootOf(cell) })
  try {
    write(app)
    return await read(await buildSplit(app, cell), app)
  } finally {
    await app.remove()
  }
}

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-strict-10: a Pages Router-only app passes under the opt-in${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-strict-10: ${cell.name}: control: an app of the Pages Router alone exits 0 under the opt-in with nothing printed from the check`,
        async () => {
          await built(cell, 'opt-in', writePagesOnly, (run) => {
            expect(run.code, both(run)).toBe(0)
            expect(orderLines(run.stdout), both(run)).toEqual([])
            expect(orderLines(run.stderr), both(run)).toEqual([])
          })
        },
        TIMEOUT,
      )
    }
  },
)

/**
 * The names of the manifest files the build wrote under `server/app`, leaving out Next.js's own
 * routes, whose directories start with `_`.
 */
function ownManifestNames(app: NextApp): string[] {
  const server = path.join(app.dir, '.next/server/app')
  return readdirSync(server, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('_client-reference-manifest.js') && !file.startsWith('_'))
    .map((file) => file.split(path.sep).join('/'))
}

const INLINE_BUILDS = [
  ['AC-layer-order-strict-10 and AC-layer-order-default-13', '', '{}'],
  [
    'AC-layer-order-strict-18 and AC-layer-order-default-13',
    ' and experimental.inlineCss',
    INLINE_CSS,
  ],
] as const

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-strict-10: a Pages Router app with one route handler passes under both values${suffix}`,
  () => {
    for (const cell of cells()) {
      for (const [criterion, flag, inner] of INLINE_BUILDS) {
        it.each(['opt-in', 'default'] as const)(
          `${criterion}: ${cell.name}: the handler app${flag}, %s, exits 0 and prints nothing from the check, the handler's manifest file written and no page's`,
          async (shape) => {
            const app = createUnorderedApp(configOf(shape, inner), {
              nextRoot: await nextRootOf(cell),
            })
            try {
              writeHandlerApp(app)
              const run = await buildSplit(app, cell)

              expect(run.code, both(run)).toBe(0)
              expect(ownManifestNames(app)).toEqual(['api/route_client-reference-manifest.js'])
              expect(textLinesOf(run), both(run)).toEqual([])
            } finally {
              await app.remove()
            }
          },
          TIMEOUT,
        )
      }
    }
  },
)

describe.skipIf(SASS_SKIP !== undefined)(
  `AC-layer-order-strict-11: the mixed app stops under the opt-in, and the fix its text names clears it${sassSuffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-strict-11: ${cell.name}: the as-written app stops with the build-level stop once, listing no route and naming the Pages Router case and its fix`,
        async () => {
          await built(cell, 'opt-in', writeMixed, (run, app) => {
            const text = nextUnreadableVersionStop(versionOf(app))
            expect(run.code, both(run)).not.toBe(0)
            expect(linesHolding(run.stderr, text), both(run)).toBe(1)
            expect(textLinesOf(run)).toHaveLength(1)
            expect(stopCount(run.stderr), both(run)).toBe(1)
            expect(text).toContain('only your Pages Router loads Nave')
            expect(text).toContain(
              'import @navecss/core/layers first in each App Router root layout',
            )
            expect(text).not.toMatch(/\d+ App Router routes?: /u)
            // No Pages Router route is named by what the check prints.
            expect(textLinesOf(run).join('\n')).not.toContain('legacy')
            expect(textLinesOf(run).join('\n')).not.toContain('/about')
          })
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-strict-11: ${cell.name}: with @navecss/core/layers the first CSS import of the root layout the build exits 0 in silence, and the route lists, under the root layout, a stylesheet that registers all seven`,
        async () => {
          await built(cell, 'opt-in', writeMixedFixed, (run, app) => {
            expect(run.code, both(run)).toBe(0)
            expect(orderLines(run.stdout), both(run)).toEqual([])
            expect(orderLines(run.stderr), both(run)).toEqual([])
            const route = routeManifests(app.dir, '.next').find((item) => item.route === '/about')
            const layout = route?.chain.find((entry) => entry.entry === 'app/layout')
            const sheets = textsOf(app, layout?.files ?? [])
            expect(
              sheets.map((sheet) => readerVerdict([sheet]).registered.length),
              'the manifest of /about under app/layout',
            ).toContain(7)
          })
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-strict-11: ${cell.name}: with two App Router root layouts and the fix in one only, the build exits 0 in silence`,
        async () => {
          await built(cell, 'opt-in', writeTwoRoots, (run) => {
            expect(run.code, both(run)).toBe(0)
            expect(orderLines(run.stdout), both(run)).toEqual([])
            expect(orderLines(run.stderr), both(run)).toEqual([])
          })
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-strict-11: ${cell.name}: default control: the as-written app exits 0 with the build-level warning once and the line after it`,
        async () => {
          await built(cell, 'absent', writeMixed, (run, app) => {
            expect(run.code, both(run)).toBe(0)
            const warning = nextUnreadableVersion(versionOf(app))
            expect(linesHolding(run.stderr, warning), both(run)).toBe(1)
            expect(textLinesOf(run)).toHaveLength(1)
            expect(lineFaultOf(run), both(run)).toBeUndefined()
          })
        },
        TIMEOUT,
      )
    }
  },
)

/**
 * The lines of either stream that hold a layer order text, without the stop line.
 */
function textLinesOf(run: Split): string[] {
  return textLines(`${run.stdout}\n${run.stderr}`)
}

const GREEN: readonly Fixture[] = [
  'good',
  'jsfirst',
  'tokensfirst',
  'coreonly',
  'pagecss',
  'nested',
]

type PlainRow = 'a' | 'b' | 'c'

const PLAIN_LAYOUT = (imports: readonly string[]): string =>
  layoutOf(imports).replace('<Header />', '')

/**
 * An app of two root layouts in route groups: `(main)` holds `good`'s root layout and page, and
 * `(plain)` holds route `/x`. `row` says what `(plain)` loads; `isMore` adds a route of one more root
 * layout, `(more)`, that registers only `components.consumer`.
 */
function writeTwoRootApp(app: NextApp, row: PlainRow, isMore = false): void {
  app.delete('app/layout.jsx')
  app.delete('app/page.jsx')
  const imports: Record<PlainRow, string[]> = {
    a: ["import './plain.css'"],
    b: ["import './plain.css'"],
    c: [],
  }
  const sheets: Record<PlainRow, Record<string, string>> = {
    a: { 'app/(plain)/plain.css': '.plain {\n  color: red;\n}\n' },
    b: { 'app/(plain)/plain.css': '@layer tokens.defaults, tokens.presets;\n' },
    c: {
      'app/(plain)/x/loading.jsx':
        'export default function Loading() {\n  return <p>loading</p>\n}\n',
    },
  }
  app.write({
    'app/(main)/app.css': SETUP_CSS,
    'app/(main)/header.css': PROBE_CSS,
    'app/(main)/header.jsx': HEADER_FILES['app/header.jsx']!,
    'app/(main)/page.jsx': HEADER_FILES['app/page.jsx']!,
    'app/(main)/layout.jsx': layoutOf(["import './app.css'", "import { Header } from './header'"]),
    'app/(plain)/layout.jsx': PLAIN_LAYOUT(imports[row]),
    'app/(plain)/x/page.jsx': HEADER_FILES['app/page.jsx']!,
    ...sheets[row],
    ...(isMore && {
      'app/(more)/more.css': '@layer components.consumer {\n  .more {\n    color: blue;\n  }\n}\n',
      'app/(more)/layout.jsx': PLAIN_LAYOUT(["import './more.css'"]),
      'app/(more)/more/page.jsx': HEADER_FILES['app/page.jsx']!,
    }),
  })
}

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-strict-13: the readings the check vouches for pass in silence under the opt-in${suffix}`,
  () => {
    for (const cell of cells()) {
      for (const fixture of GREEN) {
        it(
          `AC-layer-order-strict-13: ${cell.name}: ${fixture} exits 0 and prints nothing from the check`,
          async () => {
            await built(
              cell,
              'opt-in',
              (app) => writeFixture(app, fixture),
              (run) => {
                expect(run.code, both(run)).toBe(0)
                expect(orderLines(run.stdout), both(run)).toEqual([])
                expect(orderLines(run.stderr), both(run)).toEqual([])
              },
            )
          },
          TIMEOUT,
        )
      }

      for (const row of ['a', 'b', 'c'] as const) {
        it(
          `AC-layer-order-strict-13: ${cell.name}: row ${row}: the plain root layout's route exits 0 in silence, and with one more route that registers only components.consumer the build stops on that route alone`,
          async () => {
            await built(
              cell,
              'opt-in',
              (app) => writeTwoRootApp(app, row),
              (run) => {
                expect(run.code, both(run)).toBe(0)
                expect(orderLines(run.stdout), both(run)).toEqual([])
                expect(orderLines(run.stderr), both(run)).toEqual([])
              },
            )
            await built(
              cell,
              'opt-in',
              (app) => writeTwoRootApp(app, row, true),
              (run) => {
                expect(run.code, both(run)).not.toBe(0)
                expect(linesHolding(run.stderr, nextSomeLayersStop(['/more'])), both(run)).toBe(1)
                expect(stopCount(run.stderr), both(run)).toBe(1)
              },
            )
          },
          TIMEOUT,
        )
      }
    }
  },
)

/**
 * Writes the app of a no-record row, with core's own PostCSS plugin and no `@navecss/prune/postcss`.
 */
function write(row: NoRecordRow): (app: NextApp) => void {
  return (app) => {
    app.delete('app/globals.css')
    app.write({ ...noRecordFiles(row), 'postcss.config.mjs': CORE_POSTCSS })
  }
}

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-strict-17: a build with no record from @navecss/prune/postcss is checked under the opt-in${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-strict-17: ${cell.name}: row a, a route registering only components.consumer and overrides and no atom: the opt-in stops on it, the default prints nothing`,
        async () => {
          await built(cell, 'opt-in', write('a'), (run) => {
            expect(run.code, both(run)).not.toBe(0)
            expect(linesHolding(run.stderr, nextSomeLayersStop(['/'])), both(run)).toBe(1)
            expect(stopCount(run.stderr), both(run)).toBe(1)
          })
          await built(cell, 'default', write('a'), (run) => {
            expect(run.code, both(run)).toBe(0)
            expect(textLinesOf(run), both(run)).toEqual([])
          })
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-strict-17: ${cell.name}: row b, overrides registered before Nave's statement and no atom: the opt-in stops with the inversion text, the default prints nothing`,
        async () => {
          await built(cell, 'opt-in', write('b'), (run) => {
            expect(run.code, both(run)).not.toBe(0)
            const stylesheet = /registered in (\S+\.css) before/u.exec(run.stderr)?.[1]
            expect(stylesheet, both(run)).toBeDefined()
            const text = nextInversion({
              conditions: [],
              layer: 'overrides',
              layout: 'app/layout',
              route: '/',
              stylesheet: stylesheet!,
            })
            expect(linesHolding(run.stderr, text), both(run)).toBe(1)
            expect(textLinesOf(run), both(run)).toHaveLength(1)
            expect(stopCount(run.stderr), both(run)).toBe(1)
          })
          await built(cell, 'default', write('b'), (run) => {
            expect(run.code, both(run)).toBe(0)
            expect(textLinesOf(run), both(run)).toEqual([])
          })
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-strict-17: ${cell.name}: row c, no CSS at all: both values exit 0 and print nothing from the check`,
        async () => {
          for (const shape of ['opt-in', 'default'] as const) {
            await built(cell, shape, write('c'), (run) => {
              expect(run.code, both(run)).toBe(0)
              expect(textLinesOf(run), both(run)).toEqual([])
            })
          }
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-strict-17: ${cell.name}: row d, good with no record and its atoms in the CSS: both values stop with the no-record text, as before`,
        async () => {
          for (const shape of ['opt-in', 'default'] as const) {
            await built(cell, shape, write('d'), (run) => {
              expect(run.code, both(run)).not.toBe(0)
              expect(linesHolding(run.stderr, NO_RECORD), both(run)).toBeGreaterThanOrEqual(1)
              expect(textLinesOf(run), both(run)).toEqual([])
            })
          }
        },
        TIMEOUT,
      )
    }
  },
)
