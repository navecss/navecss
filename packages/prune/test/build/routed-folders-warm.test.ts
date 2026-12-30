/* eslint-disable vitest/expect-expect -- `expectChangesToShip` makes the assertions of the rows */
/**
 * Real builds that keep `.next/cache` when a page or a folder of pages whose name starts with a dot
 * appears, changes or goes. Webpack leaves such names out when it reads a directory the plugin
 * declared, so the wrapper has it build the stylesheet again; without that, a new one stops the
 * build as stale.
 */
import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp, Run } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { installPackageNotTellingWebpack, recordTime } from '../helpers/file-links.ts'
import { rendering } from '../helpers/linked-entries.ts'
import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { noteNextCrash, RETRY_ON_NEXT_CRASH } from '../helpers/next-crash.ts'
import { layerAtoms } from '../helpers/s3-used-atoms.ts'

const TIMEOUT = 900_000

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

interface Change {
  /**
   * The atoms that ship after it, beside the `flex` of the app's own page.
   */
  readonly atoms: readonly string[]
  readonly make: (app: NextApp) => void
}

interface WarmRow {
  /**
   * The pages there from the start, each with its atom.
   */
  readonly before: Readonly<Record<string, string>>
  readonly changes: readonly Change[]
  readonly what: string
}

const page = (file: string, atom: string) => (app: NextApp) =>
  app.write({ [file]: rendering(atom) })
const gone = (file: string) => (app: NextApp) => app.delete(file)

const WELL_KNOWN = { 'app/.well-known/x/page.jsx': 'grid' }
const PAGES_DOT = { 'pages/.dot/y.jsx': 'block' }

/**
 * The rows in which webpack is not told of the change by what it watches itself.
 */
const UNSEEN_ROWS: Readonly<Record<string, WarmRow>> = {
  j: {
    what: 'the first dot folder of app/ is added',
    before: {},
    changes: [{ make: page('app/.well-known/x/page.jsx', 'grid'), atoms: ['grid'] }],
  },
  k: {
    what: 'another dot folder of app/ is added',
    before: WELL_KNOWN,
    changes: [{ make: page('app/.new/page.jsx', 'gap'), atoms: ['gap', 'grid'] }],
  },
  l: {
    what: 'a dot folder is added to a folder that is there',
    before: { 'app/plain/page.jsx': 'block' },
    changes: [{ make: page('app/plain/.in/page.jsx', 'grid'), atoms: ['block', 'grid'] }],
  },
  m: {
    what: 'another dot folder of pages/ is added',
    before: PAGES_DOT,
    changes: [{ make: page('pages/.new/n.jsx', 'relative'), atoms: ['block', 'relative'] }],
  },
  n: {
    what: 'a dot-named page is added',
    before: { 'pages/o.jsx': 'block' },
    changes: [{ make: page('pages/.file.jsx', 'grid'), atoms: ['block', 'grid'] }],
  },
}

const SEEN_ROWS: Readonly<Record<string, WarmRow>> = {
  o: {
    what: 'a page is added to a dot folder that is there, then edited',
    before: WELL_KNOWN,
    changes: [
      { make: page('app/.well-known/more/page.jsx', 'hidden'), atoms: ['grid', 'hidden'] },
      { make: page('app/.well-known/more/page.jsx', 'relative'), atoms: ['grid', 'relative'] },
    ],
  },
  p: {
    what: 'a dot folder of app/ is removed, then one of pages/',
    before: { ...WELL_KNOWN, ...PAGES_DOT },
    changes: [
      { make: gone('app/.well-known'), atoms: ['block'] },
      { make: gone('pages/.dot'), atoms: [] },
    ],
  },
}

async function newApp(cell: Cell, { before }: Pick<WarmRow, 'before'>): Promise<NextApp> {
  const app = createNextApp(undefined, { nextRoot: await nextRootOf(cell) })
  apps.push(app)
  for (const [file, atom] of Object.entries(before)) page(file, atom)(app)
  return app
}

async function build(app: NextApp, cell: Cell): Promise<Run> {
  const run = await app.next(['build', ...cell.flags])
  noteNextCrash(run.output)
  return run
}

const withFlex = (atoms: readonly string[]): string[] =>
  [...atoms, 'flex'].toSorted((a, b) => a.localeCompare(b))

/**
 * Builds the app from nothing, and expects it to ship the atoms of the pages it starts with.
 */
async function buildCold(app: NextApp, cell: Cell, { before }: WarmRow): Promise<void> {
  const cold = await build(app, cell)
  expect(cold.code, cold.output).toBe(0)
  expect(layerAtoms(app.builtCss()), 'the first build').toEqual(withFlex(Object.values(before)))
}

/**
 * Makes each change of the row and builds after it: the build passes, runs the plugin again and
 * ships the atoms of the pages there are.
 */
async function expectChangesToShip(app: NextApp, cell: Cell, row: WarmRow): Promise<void> {
  for (const [index, { atoms, make }] of row.changes.entries()) {
    const written = recordTime(app)
    make(app)
    const warm = await build(app, cell)

    expect(warm.code, `change ${index + 1}\n${warm.output}`).toBe(0)
    expect(recordTime(app), 'the plugin ran again and wrote the record').not.toBe(written)
    expect(layerAtoms(app.builtCss()), `change ${index + 1}`).toEqual(withFlex(atoms))
  }
}

const rowsOf = (rows: Readonly<Record<string, WarmRow>>): (WarmRow & { letter: string })[] =>
  Object.entries(rows).map(([letter, row]) => ({ ...row, letter }))

const WEBPACK_CELLS = cells().filter((cell) => cell.bundler === 'webpack')
const WEBPACK_NEWEST = WEBPACK_CELLS.find((cell) => cell.version === 'newest')!

describe.skipIf(SKIP_REASON !== undefined)(
  `warm builds with dot-named pages${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  () => {
    describe.each(cells().map((cell) => [cell.name, cell] as const))(
      '%s',
      { retry: RETRY_ON_NEXT_CRASH },
      (_name, cell) => {
        it.each(rowsOf({ ...UNSEEN_ROWS, ...SEEN_ROWS }))(
          'AC-nextjs-used-atoms-46: row $letter: $what: the next build passes and ships the atoms of the pages there are',
          async (row) => {
            const app = await newApp(cell, row)
            await buildCold(app, cell, row)

            await expectChangesToShip(app, cell, row)
          },
          TIMEOUT,
        )
      },
    )

    it.each(WEBPACK_CELLS.map((cell) => [cell.name, cell] as const))(
      '%s: AC-nextjs-used-atoms-46: control, with a page in a dot folder a warm build right after the cold one does not run the plugin',
      { retry: RETRY_ON_NEXT_CRASH, timeout: TIMEOUT },
      async (_name, cell) => {
        const app = await newApp(cell, { before: WELL_KNOWN })
        const cold = await build(app, cell)
        expect(cold.code, cold.output).toBe(0)
        const written = recordTime(app)

        const warm = await build(app, cell)

        expect(warm.code, warm.output).toBe(0)
        expect(recordTime(app)).toBe(written)
      },
    )

    describe(`${WEBPACK_NEWEST.name}, with a copy of the package that does not tell webpack`, () => {
      it.each(rowsOf(UNSEEN_ROWS))(
        'AC-nextjs-used-atoms-46: D-webpack-not-told: row $letter: the build after it stops as stale',
        async (row) => {
          const app = await newApp(WEBPACK_NEWEST, row)
          installPackageNotTellingWebpack(app)
          await buildCold(app, WEBPACK_NEWEST, row)

          row.changes[0]!.make(app)
          const warm = await build(app, WEBPACK_NEWEST)

          expect(warm.code, warm.output).not.toBe(0)
          expect(warm.output).toContain('changed after @navecss/prune/postcss read it')
        },
        TIMEOUT,
      )

      it.each(rowsOf(SEEN_ROWS))(
        'AC-nextjs-used-atoms-46: D-webpack-not-told: control, row $letter: webpack sees the change by itself',
        async (row) => {
          const app = await newApp(WEBPACK_NEWEST, row)
          installPackageNotTellingWebpack(app)
          await buildCold(app, WEBPACK_NEWEST, row)

          await expectChangesToShip(app, WEBPACK_NEWEST, row)
        },
        TIMEOUT,
      )
    })
  },
)
