/* eslint-disable vitest/no-conditional-expect -- a row reads what each cell printed, and a few assertions hold only where a build was stopped */
/**
 * AC-layer-order-strict-02, -05, -26 and -31 on real `next build` runs, on the cells of
 * `next-cells.ts`: the refusal of another value while the config loads, the written default
 * against the absent option, the option never reaching the plugin's record, and nothing the option
 * adds reaching a browser.
 */
import { readdirSync, readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Shape, Split } from '../helpers/layer-order-strict-next.ts'
import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { staleOptions } from '../../src/texts.ts'
import { isLine } from '../helpers/layer-order-line.ts'
import { externalFiles, serveExternal } from '../helpers/layer-order-next-apps-external.ts'
import { writeFixture } from '../helpers/layer-order-next-apps.ts'
import { boundaryApp, shopFiles, writeSomeLayers } from '../helpers/layer-order-strict-apps.ts'
import {
  both,
  buildSplit,
  configOf,
  INLINE_CSS,
  isCompiling,
  lineFaultOf,
  linesHolding,
  orderLines,
} from '../helpers/layer-order-strict-next.ts'
import { writeMixed } from '../helpers/layer-order-strict-pages-apps.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { scratchLogOf, scratchRuns, useScratchPluginKeepingHook } from '../helpers/s3-used-atoms.ts'
import { createUnorderedApp } from '../helpers/unordered-app.ts'

const TIMEOUT = 900_000
const suffix = SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`

const NEWEST = cells(['newest'])
const REFUSAL = "withNave(): uncheckedLayerOrder must be 'warn' or 'error'."

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-strict-02: another value is refused while next.config loads${suffix}`,
  () => {
    for (const cell of NEWEST) {
      it(
        `AC-layer-order-strict-02: ${cell.name}: next build with uncheckedLayerOrder: true exits non-zero before compiling, with the refusal once on stderr`,
        async () => {
          const app = createUnorderedApp(
            "import { withNave } from '@navecss/prune'\n\nexport default withNave({}, { uncheckedLayerOrder: true })\n",
            { nextRoot: await nextRootOf(cell) },
          )
          try {
            writeFixture(app, 'good')
            const run = await buildSplit(app, cell)
            expect(run.code, both(run)).not.toBe(0)
            expect(linesHolding(run.stderr, REFUSAL), both(run)).toBe(1)
            expect(isCompiling(run), both(run)).toBe(false)
            expect(run.stdout).not.toContain(REFUSAL)
          } finally {
            await app.remove()
          }
        },
        TIMEOUT,
      )
    }
  },
)

/**
 * A fixture of the pairs: how its app is written, and the config's inner text.
 */
interface Fixture {
  readonly inner?: string
  readonly name: string
  readonly write: (app: NextApp, externalUrl: string) => void
}

const FIXTURES: readonly Fixture[] = [
  { name: 'AC-layer-order-guard-41 app (a)', write: (app) => writeSomeLayers(app) },
  { name: 'AC-layer-order-guard-41 app (b)', write: (app) => app.write(shopFiles('none')) },
  {
    name: 'AC-layer-order-guard-44 one-route app',
    write: (app, url) => app.write(externalFiles('import-first', url)),
  },
  {
    name: 'AC-layer-order-guard-47 two routes, a registering module in each root boundary',
    write: (app) => app.write(boundaryApp('registering', 'two')),
  },
  {
    name: 'AC-layer-order-guard-28 Pages Router control app with a Sass file',
    write: (app) => writeMixed(app),
  },
  {
    name: 'AC-layer-order-guard-36 bad with experimental.inlineCss',
    inner: INLINE_CSS,
    write: (app) => writeFixture(app, 'bad'),
  },
]

/**
 * Builds the fixture on the cell in a fresh app, under `shape`.
 */
async function buildShape(
  cell: Cell,
  fixture: Fixture,
  shape: Shape,
  externalUrl: string,
): Promise<Split> {
  const app = createUnorderedApp(configOf(shape, fixture.inner), {
    nextRoot: await nextRootOf(cell),
  })
  try {
    fixture.write(app, externalUrl)
    return await buildSplit(app, cell)
  } finally {
    await app.remove()
  }
}

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-strict-05: the written default ends a build as the absent option does${suffix}`,
  () => {
    for (const cell of cells()) {
      for (const fixture of FIXTURES) {
        it(
          `AC-layer-order-strict-05: ${cell.name}: ${fixture.name}: the written default and the absent option end alike, and the opt-in differs`,
          async () => {
            const external = await serveExternal()
            try {
              const absent = await buildShape(cell, fixture, 'absent', external.url)
              const written = await buildShape(cell, fixture, 'default', external.url)
              expect(written.code, both(written)).toBe(absent.code)
              expect(written.signal).toBe(absent.signal)
              expect(orderLines(written.stdout)).toEqual(orderLines(absent.stdout))
              expect(orderLines(written.stderr)).toEqual(orderLines(absent.stderr))
              for (const run of [absent, written]) {
                // The one line that names the option follows the warnings of a build that warns.
                expect(lineFaultOf(run), both(run)).toBeUndefined()
                const others = `${run.stdout}\n${run.stderr}`
                  .split('\n')
                  .filter((text) => !isLine(text))
                  .join('\n')
                expect(linesHolding(others, 'uncheckedLayerOrder'), both(run)).toBe(0)
                expect(linesHolding(others, "'error'"), both(run)).toBe(0)
              }

              // The control: with the opt-in in place of the default, the exit status differs, so
              // the comparison reads something.
              const optIn = await buildShape(cell, fixture, 'opt-in', external.url)
              expect(
                [optIn.code, optIn.signal],
                `the opt-in must end differently\n${both(optIn)}`,
              ).not.toEqual([absent.code, absent.signal])
            } finally {
              await external.stop()
            }
          },
          TIMEOUT,
        )
      }
    }
  },
)

/**
 * A config that reads the options from `nave.json` beside it, so a change to the options is no
 * change to a source file.
 */
const OPTIONS_FROM_FILE = [
  "import { readFileSync } from 'node:fs'",
  "import { withNave } from '@navecss/prune'",
  '',
  "const options = JSON.parse(readFileSync(new URL('./nave.json', import.meta.url), 'utf8'))",
  '',
  'export default withNave({}, options)',
  '',
].join('\n')

/**
 * The options file for a shape of the option, holding `keep`.
 */
function optionsFor(shape: Shape, keep: readonly string[]): string {
  const option =
    shape === 'absent' ? {} : { uncheckedLayerOrder: shape === 'default' ? 'warn' : 'error' }
  return JSON.stringify({ keep, ...option })
}

const STALE = staleOptions('').split(' Delete ', 1)[0]!

/**
 * Builds the kept cache through the options in turn, each a shape of the option with its `keep`;
 * returns each build's run.
 */
async function rebuilds(
  app: NextApp,
  cell: Cell,
  steps: readonly (readonly [Shape, readonly string[]])[],
): Promise<(Split & { readonly pluginRuns: number })[]> {
  const runs: (Split & { readonly pluginRuns: number })[] = []
  for (const [shape, keep] of steps) {
    app.write({ 'nave.json': optionsFor(shape, keep) })
    const run = await buildSplit(app, cell)
    runs.push({ ...run, pluginRuns: scratchRuns(app).length })
  }
  return runs
}

/**
 * The app of these rows: `good`, its options in `nave.json`, and, with `isKept`, the scratch copy
 * of the plugin that returns none of its dependency messages, so the bundler's cache keeps the
 * stylesheets the plugin ran over and the plugin does not run again on a warm build.
 */
async function warmApp(cell: Cell, isKept: boolean): Promise<NextApp> {
  const app = createUnorderedApp(OPTIONS_FROM_FILE, { nextRoot: await nextRootOf(cell) })
  writeFixture(app, 'good')
  if (isKept) useScratchPluginKeepingHook(app, 'both')
  return app
}

const SEQUENCE: readonly (readonly [Shape, readonly string[]])[] = [
  ['absent', ['flex']],
  ['default', ['flex']],
  ['opt-in', ['flex']],
  ['absent', ['flex']],
]

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-strict-26: changing the option on a warm cache never reads as changed options${suffix}`,
  () => {
    for (const cell of cells()) {
      // Turbopack runs the plugin again whenever the options change, so only webpack keeps it
      // from running on a warm build, the way the record-staleness rows already do.
      const kinds = cell.bundler === 'webpack' ? [false, true] : [false]
      for (const isKept of kinds) {
        const plugin = isKept ? 'the plugin not run again' : 'the plugin run again'
        it(
          `AC-layer-order-strict-26: ${cell.name}: with ${plugin}, rebuilds on a kept cache under the written default, the opt-in and the absent option print neither the stale-options text nor a layer order text`,
          async () => {
            const app = await warmApp(cell, isKept)
            try {
              const runs = await rebuilds(app, cell, SEQUENCE)
              for (const [index, run] of runs.entries()) {
                const where = `build ${index + 1} (${SEQUENCE[index]![0]})\n${both(run)}`
                expect(run.code, where).toBe(0)
                expect(`${run.stdout}\n${run.stderr}`, where).not.toContain(STALE)
                expect(orderLines(run.stdout), where).toEqual([])
                expect(orderLines(run.stderr), where).toEqual([])
              }
              if (isKept) {
                // The plugin ran in the cold build and in no rebuild after it.
                expect(runs[0]!.pluginRuns, 'the plugin ran over atomic.css').toBeGreaterThan(0)
                expect(runs.at(-1)!.pluginRuns, 'the plugin ran again').toBe(runs[0]!.pluginRuns)
              }
            } finally {
              rmSync(scratchLogOf(app), { force: true })
              await app.remove()
            }
          },
          TIMEOUT,
        )
      }

      it.skipIf(cell.bundler !== 'webpack')(
        `AC-layer-order-strict-26: ${cell.name}: control: the same sequence with keep changed on the second rebuild, the plugin not run again, stops it with the stale-options text`,
        async () => {
          const app = await warmApp(cell, true)
          try {
            const [cold, first, second] = await rebuilds(app, cell, [
              ['absent', ['flex']],
              ['default', ['flex']],
              ['opt-in', ['flex', 'block']],
            ])
            expect(cold!.code, both(cold!)).toBe(0)
            expect(first!.code, both(first!)).toBe(0)
            expect(second!.code, both(second!)).not.toBe(0)
            expect(`${second!.stdout}\n${second!.stderr}`, both(second!)).toContain(STALE)
          } finally {
            rmSync(scratchLogOf(app), { force: true })
            await app.remove()
          }
        },
        TIMEOUT,
      )
    }
  },
)

/**
 * What a build wrote under `.next/static`: its CSS, and every file's text.
 */
function staticOf(app: NextApp): { css: string; files: Map<string, string> } {
  const root = path.join(app.dir, '.next/static')
  const files = new Map<string, string>()
  const entries = readdirSync(root, { recursive: true, withFileTypes: true })
  for (const entry of entries) {
    if (!entry.isFile()) continue
    const file = path.join(entry.parentPath, entry.name)
    files.set(path.relative(root, file), readFileSync(file, 'utf8'))
  }
  return { css: app.builtCss(), files }
}

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-strict-31: nothing the option adds reaches a browser${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-strict-31: ${cell.name}: good builds to the same CSS under the default and the opt-in, and nothing under .next/static names the option`,
        async () => {
          const built: Record<'default' | 'opt-in', { css: string; files: Map<string, string> }> = {
            default: { css: '', files: new Map() },
            'opt-in': { css: '', files: new Map() },
          }
          for (const shape of ['default', 'opt-in'] as const) {
            const app = createUnorderedApp(configOf(shape), { nextRoot: await nextRootOf(cell) })
            try {
              writeFixture(app, 'good')
              const run = await buildSplit(app, cell)
              expect(run.code, both(run)).toBe(0)
              built[shape] = staticOf(app)
            } finally {
              await app.remove()
            }
          }
          expect(built['opt-in'].css.length).toBeGreaterThan(0)
          expect(built['opt-in'].css).toBe(built.default.css)
          for (const shape of ['default', 'opt-in'] as const) {
            const { files } = built[shape]
            for (const [file, text] of files) {
              expect(text, `${shape}: ${file}`).not.toContain('uncheckedLayerOrder')
              expect(text, `${shape}: ${file}`).not.toContain("'error'")
              expect(text, `${shape}: ${file}`).not.toContain('the build stops because')
            }
          }
        },
        TIMEOUT,
      )
    }
  },
)
