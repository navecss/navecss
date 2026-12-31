/* eslint-disable vitest/expect-expect -- `expectChangesToShip` and `expectStale` make the assertions of the rows */
/**
 * Real builds that keep `.next/cache` when a page or a folder of pages whose name starts with a dot
 * appears, changes or goes, and when a page under `node_modules` is edited. Webpack leaves both out
 * when it reads a directory the plugin declared. For the dot names the wrapper has it build the
 * stylesheet again, and the plugin names the page under `node_modules`; without that, the build
 * stops as stale.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp, Run } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { installPackageWith, recordTime } from '../helpers/file-links.ts'
import { rendering } from '../helpers/linked-entries.ts'
import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { noteNextCrash, RETRY_ON_NEXT_CRASH } from '../helpers/next-crash.ts'
import { plainPage } from '../helpers/routed-folders.ts'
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
  /**
   * A page Next.js built, and the class its HTML then has.
   */
  readonly shows?: readonly [file: string, className: string]
}

interface WarmRow {
  /**
   * The pages there from the start, each with its atom.
   */
  readonly before: Readonly<Record<string, string>>
  readonly changes: readonly Change[]
  readonly what: string
}

const textOf = (file: string, atom: string): string =>
  file.includes('node_modules/') ? plainPage(`'${atom}'`) : rendering(atom)
const page = (file: string, atom: string) => (app: NextApp) =>
  app.write({ [file]: textOf(file, atom) })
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

const IN_MODULES = 'app/node_modules/x/page.js'
const PACKAGE_JSON = 'app/node_modules/x/package.json'
const NAMED_PACKAGE = JSON.stringify({ name: 'x', version: '1.0.0' })

/**
 * Webpack takes the folder for a package and reads none of its files through the directory above.
 */
const NAMED_ROWS: Readonly<Record<string, WarmRow>> = {
  q: {
    what: 'a page in a folder of node_modules is edited',
    before: { [IN_MODULES]: 'grid' },
    changes: [
      {
        make: page(IN_MODULES, 'gap'),
        atoms: ['gap'],
        shows: ['app/node_modules/x.html', 'nave-gap'],
      },
    ],
  },
}
const [EDITED_IN_MODULES] = Object.values(NAMED_ROWS) as [WarmRow]
const STALE = 'changed after @navecss/prune/postcss read it'

/**
 * The copies of the package that leave one part out, by the name of what each no longer does.
 */
const NOT_TELLING = { file: 'stale-stylesheet-plugin.js', from: 'needBuild.tap(', to: 'void (' }
const NOT_NAMING = { file: 'messages.js', from: '!isUnreadByWebpack(', to: '!void (' }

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
  for (const [index, { atoms, make, shows }] of row.changes.entries()) {
    const written = recordTime(app)
    make(app)
    const warm = await build(app, cell)

    expect(warm.code, `change ${index + 1}\n${warm.output}`).toBe(0)
    expect(recordTime(app), 'the plugin ran again and wrote the record').not.toBe(written)
    expect(layerAtoms(app.builtCss()), `change ${index + 1}`).toEqual(withFlex(atoms))
    if (shows !== undefined) {
      const html = readFileSync(path.join(app.dir, '.next/server', shows[0]), 'utf8')
      expect(html).toContain(`class="${shows[1]}"`)
    }
  }
}

/**
 * Makes the first change of the row and builds after it: the build stops with the message for a
 * stylesheet made before an edit, which names `file` when it is given.
 */
async function expectStale(app: NextApp, cell: Cell, row: WarmRow, file = ''): Promise<void> {
  row.changes[0]!.make(app)
  const warm = await build(app, cell)

  expect(warm.code, warm.output).not.toBe(0)
  expect(warm.output).toContain(STALE)
  expect(warm.output).toContain(file)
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
        it.each(rowsOf({ ...UNSEEN_ROWS, ...SEEN_ROWS, ...NAMED_ROWS }))(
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

    describe.each(WEBPACK_CELLS.map((cell) => [cell.name, cell] as const))(
      '%s',
      { retry: RETRY_ON_NEXT_CRASH, timeout: TIMEOUT },
      (_name, cell) => {
        it('AC-nextjs-used-atoms-46: row t: a page in a package in node_modules is edited: the next build stops and names it', async () => {
          const app = await newApp(cell, EDITED_IN_MODULES)
          app.write({ [PACKAGE_JSON]: NAMED_PACKAGE })
          await buildCold(app, cell, EDITED_IN_MODULES)

          await expectStale(app, cell, EDITED_IN_MODULES, IN_MODULES)
        })

        it('AC-nextjs-used-atoms-46: D-node-modules-not-named: row q: with a copy of the package that does not name the page, the build after it stops as stale', async () => {
          const app = await newApp(cell, EDITED_IN_MODULES)
          installPackageWith(app, NOT_NAMING)
          await buildCold(app, cell, EDITED_IN_MODULES)

          await expectStale(app, cell, EDITED_IN_MODULES, IN_MODULES)
        })
      },
    )

    it.each(
      WEBPACK_CELLS.flatMap((cell) => [
        [cell.name, 'a dot folder', cell, WELL_KNOWN] as const,
        [cell.name, 'a folder of node_modules', cell, EDITED_IN_MODULES.before] as const,
      ]),
    )(
      '%s: AC-nextjs-used-atoms-46: control, with a page in %s a warm build right after the cold one does not run the plugin',
      { retry: RETRY_ON_NEXT_CRASH, timeout: TIMEOUT },
      async (_name, _where, cell, before) => {
        const app = await newApp(cell, { before })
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
          installPackageWith(app, NOT_TELLING)
          await buildCold(app, WEBPACK_NEWEST, row)

          await expectStale(app, WEBPACK_NEWEST, row)
        },
        TIMEOUT,
      )

      it.each(rowsOf(SEEN_ROWS))(
        'AC-nextjs-used-atoms-46: D-webpack-not-told: control, row $letter: webpack sees the change by itself',
        async (row) => {
          const app = await newApp(WEBPACK_NEWEST, row)
          installPackageWith(app, NOT_TELLING)
          await buildCold(app, WEBPACK_NEWEST, row)

          await expectChangesToShip(app, WEBPACK_NEWEST, row)
        },
        TIMEOUT,
      )
    })
  },
)
