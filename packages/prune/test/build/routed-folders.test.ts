/**
 * Real builds of an app with a page in each kind of folder Next.js takes routes from: a dot folder,
 * one named `node_modules`, and a folder of `pages/` whose name starts with `_`. The atoms of each
 * ship, those of a page in a private folder do not, and a call the build cannot read is reported.
 */
import { mkdirSync, renameSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp, Run } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { noteNextCrash, RETRY_ON_NEXT_CRASH } from '../helpers/next-crash.ts'
import {
  ROUTED_ATOMS,
  ROUTED_FILES,
  routedFiles,
  UNREADABLE_FILES,
} from '../helpers/routed-folders.ts'
import { layerAtoms } from '../helpers/s3-used-atoms.ts'

const TIMEOUT = 900_000

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

async function newApp(cell: Cell, files: Record<string, string>): Promise<NextApp> {
  const app = createNextApp(undefined, { nextRoot: await nextRootOf(cell) })
  apps.push(app)
  app.write(files)
  return app
}

async function build(app: NextApp, cell: Cell): Promise<Run> {
  const run = await app.next(['build', ...cell.flags])
  noteNextCrash(run.output)
  return run
}

/**
 * The routes in the table `next build` prints.
 */
function routesIn(output: string): string[] {
  return output
    .split('\n')
    .map((line) => /^[┌├└] \S+ (?<route>\/\S*)/u.exec(line)?.groups?.route)
    .filter((route) => route !== undefined)
}

const ROUTES = Object.values(ROUTED_FILES).flatMap(({ route }) => route ?? [])
const SHIPPED = [...ROUTED_ATOMS, 'flex'].toSorted((a, b) => a.localeCompare(b))

describe.skipIf(SKIP_REASON !== undefined)(
  `pages in folders of any name${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  () => {
    describe.each(cells().map((cell) => [cell.name, cell] as const))(
      '%s',
      { retry: RETRY_ON_NEXT_CRASH },
      (_name, cell) => {
        it(
          'AC-nextjs-used-atoms-46: each page Next.js routes ships its atom, with app/ and pages/ at the root and in src/',
          async () => {
            const app = await newApp(cell, routedFiles())
            const atRoot = await build(app, cell)
            expect(atRoot.code, atRoot.output).toBe(0)
            expect(routesIn(atRoot.output)).toEqual(expect.arrayContaining(ROUTES))
            expect(layerAtoms(app.builtCss())).toEqual(SHIPPED)

            mkdirSync(path.join(app.dir, 'src'))
            for (const name of ['app', 'pages']) {
              renameSync(path.join(app.dir, name), path.join(app.dir, 'src', name))
            }
            app.delete('.next')
            const inSrc = await build(app, cell)
            expect(inSrc.code, inSrc.output).toBe(0)
            expect(routesIn(inSrc.output)).toEqual(expect.arrayContaining(ROUTES))
            expect(layerAtoms(app.builtCss())).toEqual(SHIPPED)
          },
          TIMEOUT,
        )

        it(
          'AC-nextjs-used-atoms-46: a call the build cannot read in such a page stops the build, with the file, the line and the column',
          async () => {
            const texts = Object.entries(UNREADABLE_FILES).map(([file, { text }]) => [file, text])
            const app = await newApp(cell, Object.fromEntries(texts) as Record<string, string>)
            const run = await build(app, cell)

            expect(run.code, run.output).not.toBe(0)
            const lines = run.output.split('\n')
            for (const [file, { at }] of Object.entries(UNREADABLE_FILES)) {
              expect(
                lines.some((line) => line.startsWith(`${file}:${at}: `)),
                `${file}:${at}\n${run.output}`,
              ).toBe(true)
            }
          },
          TIMEOUT,
        )
      },
    )
  },
)
