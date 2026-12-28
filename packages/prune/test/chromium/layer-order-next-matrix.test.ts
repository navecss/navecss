/* eslint-disable no-console, vitest/no-conditional-expect -- a row records what each bundler's manifest lists in the test output, and some assertions hold on one bundler only */
/**
 * The layer order check on real `next build` runs, on the four cells, with Chromium's computed
 * style as the oracle. Each fixture is built twice: under `withNave()`, where the check may stop
 * the build, and without it, with core's own PostCSS plugin, so the build always completes and its
 * page can be served and read. The check is then run on that second build's own `.next`, so the
 * browser and the check judge the same bytes.
 *
 * AC-layer-order-guard-14, -16 and -18.
 */
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'
import type { Mutations } from '../layer-order-next-variant.ts'

import { nextUnreadableManifest, nextUnreadableVersion } from '../../src/layer-order-texts.ts'
import { checkLayerOrder } from '../../src/layer-order.ts'
import { HAS_CHROMIUM } from '../helpers/chromium.ts'
import { readManifestFile, writeManifestFile } from '../helpers/layer-order-manifest-files.ts'
import { oracleOf } from '../helpers/layer-order-next-apps-browser.ts'
import { guardedBuild } from '../helpers/layer-order-next-apps-builds.ts'
import { manifestPaths } from '../helpers/layer-order-next-apps-readers.ts'
import {
  checkLines,
  CORE_POSTCSS,
  type Fixture,
  FIXTURES,
  hasCheckOutput,
  linkedSheets,
  PLAIN_CONFIG,
  writeFixture,
} from '../helpers/layer-order-next-apps.ts'
import { remedyProblems } from '../helpers/layer-order-next-remedy.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { NEXT_ROOT } from '../helpers/next-process.ts'
import { endedBy, isStopBuild } from '../helpers/next-stop.ts'
import { createUnorderedApp } from '../helpers/unordered-app.ts'
import { loadVariant, removeVariants } from '../layer-order-next-variant.ts'

const TIMEOUT = 900_000
const SKIP = SKIP_REASON ?? (HAS_CHROMIUM ? undefined : 'Chromium is not installed')
const suffix = SKIP === undefined ? '' : ` (skipped: ${SKIP})`

const FAILING: ReadonlySet<Fixture> = new Set(['bad', 'inline', 'prec'])
const GREEN: readonly Fixture[] = FIXTURES.filter((fixture) => !FAILING.has(fixture))

/**
 * The version a `next` directory holds.
 */
function versionAt(root: string): string {
  return (JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')) as { version: string })
    .version
}

const CHAIN = 'const chain = chainNames.map((entry) => ({ entry, files: listed.get(entry) ?? [] }))'

/**
 * Scratch copies of the check's manifest reader: one reads every entry its manifest lists, in the
 * order the manifest lists them, and the page last when the manifest does not list it; the other
 * reads the chain from the page up.
 */
const F_ALL: Mutations = {
  'layer-order-manifests': [
    [
      CHAIN,
      'const chain = [...new Set([...listed.keys(), ...chainNames.slice(-1)])].map((entry) => ({ entry, files: listed.get(entry) ?? [] }))',
    ],
  ],
}
const PAGE_FIRST: Mutations = {
  'layer-order-manifests': [
    [
      CHAIN,
      'const chain = chainNames.toReversed().map((entry) => ({ entry, files: listed.get(entry) ?? [] }))',
    ],
  ],
}

afterAll(removeVariants)

/**
 * Builds the fixture with core's own PostCSS plugin and no wrapper, and keeps the app for the
 * caller to read and remove.
 */
async function builtApp(cell: Cell, fixture: Fixture): Promise<NextApp> {
  const app = createUnorderedApp(PLAIN_CONFIG, { nextRoot: await nextRootOf(cell) })
  try {
    app.write({ 'postcss.config.mjs': CORE_POSTCSS })
    writeFixture(app, fixture)
    const run = await app.next(['build', ...cell.flags])
    if (run.code !== 0) throw new Error(`${fixture} on ${cell.name}: build failed:\n${run.output}`)
    return app
  } catch (error) {
    await app.remove()
    throw error
  }
}

/**
 * Doctors the manifest of `key` so that it lists the `/` page's entry ahead of its own, as a
 * bundler that listed it would.
 */
function listPageFirst(app: NextApp, key: string): void {
  const files = manifestPaths(app)
  const own = files.find((file) => readManifestFile(file)[key] !== undefined)
  const home = files.find((file) => readManifestFile(file)['/page'] !== undefined)
  if (own === undefined || home === undefined) throw new Error(`no manifest of ${key} and /`)
  const homeEntries = readManifestFile(home)['/page']?.entryCSSFiles ?? {}
  const pageKey = Object.keys(homeEntries).find((name) => /[/\\]app[/\\]page$/u.test(name))
  if (pageKey === undefined) throw new Error('the manifest of / lists no app/page entry')
  const manifests = readManifestFile(own)
  const entries = manifests[key]?.entryCSSFiles ?? {}
  delete entries[pageKey]
  manifests[key] = {
    ...manifests[key],
    entryCSSFiles: { [pageKey]: homeEntries[pageKey], ...entries },
  }
  writeManifestFile(own, manifests)
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-guard-14: next build fails an inverted App Router route${suffix}`,
  () => {
    for (const cell of cells()) {
      describe(`cell ${cell.name}`, () => {
        for (const fixture of FAILING) {
          it(
            `AC-layer-order-guard-14: ${fixture} fails the build, and the browser and the check agree it is inverted`,
            async () => {
              const run = await guardedBuild(cell, fixture)
              expect(isStopBuild(run, cell), `${endedBy(run)}\n${run.output}`).toBe(true)
              const [line] = checkLines(run.output)
              expect(line, run.output).toBeDefined()
              expect(checkLines(run.output)).toHaveLength(1)
              // The route, the layer and the stylesheet it is registered in.
              expect(line).toContain('the layers on route / are out of')
              expect(line).toContain('@layer overrides is registered in')
              expect(run.namedSheetExists, 'the stylesheet the message names is in .next').toBe(
                true,
              )
              // The remedy: the root layout's path, the restating @import, and the inline style
              // that does not fix it.
              expect(remedyProblems(line!), line).toEqual([])

              const oracle = await oracleOf(cell, fixture)
              expect(
                oracle.verdict,
                `${fixture} on ${cell.name}: the browser computes ${JSON.stringify(oracle.display)}`,
              ).toBe('inverted')
              expect(oracle.check.stops, 'the check, run on the oracle build').toHaveLength(1)
              expect(oracle.check.stops[0]).toContain('@layer overrides')
            },
            TIMEOUT,
          )
        }

        for (const fixture of GREEN) {
          it(
            `AC-layer-order-guard-14: ${fixture} builds green with no output from the check, and holds in the browser`,
            async () => {
              const run = await guardedBuild(cell, fixture)
              expect(run.code, run.output).toBe(0)
              expect(hasCheckOutput(run.output), run.output).toBe(false)
              const oracle = await oracleOf(cell, fixture)
              expect(
                oracle.verdict,
                `${fixture} on ${cell.name}: the browser computes ${JSON.stringify(oracle.display)}`,
              ).toBe('holds')
              expect(oracle.check, 'the check, run on the oracle build').toEqual({
                stops: [],
                warnings: [],
              })
            },
            TIMEOUT,
          )
        }

        it(
          'AC-layer-order-guard-14: a root layout in a route group is named app/(shop)/layout',
          async () => {
            const run = await guardedBuild(cell, 'group')
            expect(isStopBuild(run, cell), `${endedBy(run)}\n${run.output}`).toBe(true)
            const [line] = checkLines(run.output)
            expect(line, run.output).toContain('the first import of app/(shop)/layout.')
          },
          TIMEOUT,
        )

        for (const fixture of ['bad', 'good'] as const) {
          it(
            `AC-layer-order-guard-14: ${fixture}: the hook another wrapper set runs only when the check lets the build go on`,
            async () => {
              const app = createUnorderedApp(PLAIN_CONFIG, { nextRoot: await nextRootOf(cell) })
              try {
                const marker = path.join(app.top, 'recorder-ran')
                // The config reads where to write from a file at run time: no path is spliced
                // into its source.
                app.write({
                  'recorder-marker.json': JSON.stringify({ marker }),
                  'next.config.mjs': [
                    "import { readFileSync, writeFileSync } from 'node:fs'",
                    "import { withNave } from '@navecss/prune'",
                    '',
                    "const { marker } = JSON.parse(readFileSync(new URL('./recorder-marker.json', import.meta.url), 'utf8'))",
                    '',
                    'const withRecorder = (config) => ({',
                    '  ...config,',
                    '  compiler: {',
                    '    ...config.compiler,',
                    "    runAfterProductionCompile: () => writeFileSync(marker, 'ran'),",
                    '  },',
                    '})',
                    '',
                    'export default withNave(withRecorder({}))',
                    '',
                  ].join('\n'),
                })
                writeFixture(app, fixture)
                const run = await app.next(['build', ...cell.flags])
                expect(
                  fixture === 'bad' ? isStopBuild(run, cell) : run.code === 0,
                  `${endedBy(run)}\n${run.output}`,
                ).toBe(true)
                // The marker is the control: the recorder does run on the build that passes.
                expect(existsSync(marker), run.output).toBe(fixture === 'good')
              } finally {
                await app.remove()
              }
            },
            TIMEOUT,
          )
        }
      })
    }
  },
)

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-guard-16: a route reads its own segment chain, in layout order${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-guard-16: ${cell.name}: the stylesheets read for /nested equal the rendered links, in order`,
        async () => {
          const oracle = await oracleOf(cell, 'nested')
          expect(oracle.route).toBe('/nested')
          // The chain is the root layout, the nested layout and the page, and nothing else.
          expect(oracle.chainEntries).toEqual([
            'app/layout',
            'app/nested/layout',
            'app/nested/page',
          ])
          expect(oracle.linked.length).toBeGreaterThan(0)
          expect(oracle.chain).toEqual(oracle.linked)
          // The page checked by the same reading holds, in the browser and in the check.
          expect(oracle.verdict).toBe('holds')
          expect(oracle.check.stops).toEqual([])

          // The other route of the same build reads only its own entries, and its files are the
          // links its own HTML renders.
          const root = oracle.manifests.find((route) => route.route === '/')
          expect(root, 'the manifest of /').toBeDefined()
          expect(root!.chain.map((entry) => entry.entry)).toEqual(['app/layout', 'app/page'])
          const rootFiles = [...new Set(root!.chain.flatMap((entry) => entry.files))]
          expect(rootFiles).toEqual(linkedSheets(oracle.rootHtml))
          // Every entry of every route's chain is inside app/: Next.js's own keys are not read.
          for (const route of oracle.manifests) {
            for (const entry of route.chain) expect(entry.entry).toMatch(/^app\//u)
          }
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-guard-16: ${cell.name}: the manifest of / lists nothing of /nested, on either bundler`,
        async () => {
          const oracle = await oracleOf(cell, 'nested')
          const keys = oracle.entryKeys['/page'] ?? []
          console.info(
            `AC-layer-order-guard-16 ${cell.name}: the manifest of / lists ${keys.length} entries (${keys.join(', ')})`,
          )
          expect(keys.length).toBeGreaterThan(0)
          expect(keys.some((key) => key.includes('nested'))).toBe(false)
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-guard-16: ${cell.name}: the entries read for /other hold no app/page, where webpack lists it and where Turbopack does not, and /other holds`,
        async () => {
          const oracle = await oracleOf(cell, 'other')
          expect(oracle.route).toBe('/other')
          const keys = oracle.entryKeys['/other/page'] ?? []
          const isListsPage = keys.some((key) => /[/\\]app[/\\]page$/u.test(key))
          console.info(
            `AC-layer-order-guard-16 ${cell.name}: the manifest of /other lists ${keys.length} entries (${keys.join(', ')}), ${isListsPage ? 'including' : 'without'} the / page`,
          )
          expect(isListsPage).toBe(cell.bundler === 'webpack')
          expect(oracle.chainEntries).toEqual(['app/layout', 'app/other/layout', 'app/other/page'])
          expect(oracle.chainEntries).not.toContain('app/page')
          expect(oracle.verdict).toBe('holds')
          expect(oracle.check.stops).toEqual([])
          expect(oracle.check.warnings).toEqual([])
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-guard-16: ${cell.name}: control: a feeder that reads every entry fails /other on a webpack manifest that lists the / page ahead of its chain, and passes it on the real Turbopack build`,
        async () => {
          const app = await builtApp(cell, 'other')
          try {
            const feeder = await loadVariant(F_ALL)
            const real = checkLayerOrder(app.dir, '.next')
            expect(real.stops).toEqual([])
            if (cell.bundler === 'turbopack') {
              // Its manifest lists no entry of another route: reading all of it reads the chain.
              console.info(
                `AC-layer-order-guard-16 ${cell.name}: the feeder reads the real manifest of /other and stops ${feeder.checkLayerOrder(app.dir, '.next').stops.length} routes`,
              )
              expect(feeder.checkLayerOrder(app.dir, '.next').stops).toEqual([])
              return
            }
            listPageFirst(app, '/other/page')
            // The check reads the chain only, so the doctored copy is still green for it.
            expect(checkLayerOrder(app.dir, '.next').stops).toEqual([])
            const stopped = feeder.checkLayerOrder(app.dir, '.next').stops
            expect(stopped.join('\n')).toContain('route /other')
          } finally {
            await app.remove()
          }
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-guard-16: ${cell.name}: control: a hook that reads the page before the layouts reads a different order for /nested on webpack and the same order on Turbopack`,
        async () => {
          const app = await builtApp(cell, 'nested')
          try {
            const reversed = await loadVariant(PAGE_FIRST)
            const real = checkLayerOrder(app.dir, '.next')
            const changed = reversed.checkLayerOrder(app.dir, '.next')
            console.info(
              `AC-layer-order-guard-16 ${cell.name}: the page-first reading stops ${changed.stops.length} routes, the check ${real.stops.length}`,
            )
            expect(real.stops).toEqual([])
            if (cell.bundler === 'webpack') {
              expect(changed.stops.join('\n')).toContain('route /nested')
            } else {
              // The lists are cumulative: the page's entry lists the layouts' files before its own.
              expect(changed.stops).toEqual([])
            }
          } finally {
            await app.remove()
          }
        },
        TIMEOUT,
      )
    }
  },
)

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-guard-18: the matrix: the check's verdict equals the browser's on every fixture${suffix}`,
  () => {
    it('AC-layer-order-guard-18: the floor resolves 16.2.0 and the newest cell resolves the workspace next, read from next/package.json', async () => {
      const [newest, floor] = [cells(['newest'])[0]!, cells(['floor'])[0]!]
      expect(versionAt(await nextRootOf(floor))).toBe('16.2.0')
      expect(versionAt(await nextRootOf(newest))).toBe(versionAt(NEXT_ROOT!))
      expect(versionAt(NEXT_ROOT!)).toMatch(/^16\./u)
    })

    for (const cell of cells()) {
      for (const fixture of FIXTURES) {
        it(
          `AC-layer-order-guard-18: ${cell.name}: ${fixture}: fail, warn or pass as the browser says, and no route or built-in route is named as unread`,
          async () => {
            const run = await guardedBuild(cell, fixture)
            const oracle = await oracleOf(cell, fixture)
            const isFailed = run.code !== 0
            expect(
              isFailed,
              `${fixture} on ${cell.name}: the browser computes ${oracle.verdict}`,
            ).toBe(oracle.verdict === 'inverted')
            const lines = checkLines(run.output)
            // Only a stop is printed, and a green fixture prints nothing, no warning of any kind.
            expect(lines).toHaveLength(isFailed ? 1 : 0)
            expect(run.output).not.toMatch(/could not be read|was not checked/u)
            // Built-in routes are never named in what the check printed.
            for (const line of lines) expect(line).not.toMatch(/\/_(?:not-found|global-error)/u)
            for (const text of [...oracle.check.stops, ...oracle.check.warnings]) {
              expect(text).not.toMatch(/\/_(?:not-found|global-error)/u)
            }
          },
          TIMEOUT,
        )
      }

      it(
        `AC-layer-order-guard-18: ${cell.name}: control: manifests whose keys are in the other bundler's shape give no route, and fire the warning that names the page's file and the build-level warning on the real build`,
        async () => {
          const oracle = await oracleOf(cell, 'good')
          expect(oracle.check.warnings, 'the real good build').toEqual([])
          const version = versionAt(await nextRootOf(cell))
          expect(oracle.doctored.stops).toEqual([])
          expect(oracle.doctored.warnings).toEqual([
            nextUnreadableManifest(
              ['server/app/page_client-reference-manifest.js'],
              '.next',
              version,
            ),
            nextUnreadableVersion(version),
          ])
        },
        TIMEOUT,
      )
    }
  },
)
