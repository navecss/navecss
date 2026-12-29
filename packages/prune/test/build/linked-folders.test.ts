/**
 * A linked folder of `app/` and one of `pages/` on real builds that keep `.next/cache`: after a
 * page in one is added, edited or removed, or the link is pointed at another folder, the next build
 * ships what the same app with real folders ships when it is built from nothing.
 */
import { cpSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { rendering } from '../helpers/linked-entries.ts'
import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { noteNextCrash } from '../helpers/next-crash.ts'
import { layerAtoms } from '../helpers/s3-used-atoms.ts'
import { linkAll } from '../helpers/symlinks.ts'

const TIMEOUT = 900_000

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

const newApp = async (cell: Cell): Promise<NextApp> => {
  const app = createNextApp(undefined, { nextRoot: await nextRootOf(cell) })
  apps.push(app)
  return app
}

/**
 * A page that renders one atom and shows the part beside it.
 */
const showingPart = (atom: string): string =>
  rendering(atom, "import { Part } from './part'").replace(' />', '><Part /></div>')

const partOf = (atom: string): string =>
  rendering(atom).replace('export default function Shown', 'export function Part')

const LINKS = { 'app/shop': 'shared/one', 'pages/view': 'views/one' }
const MOVED = { 'app/shop': 'shared/two', 'pages/view': 'views/two' }
const COPIED = { 'app/shop': 'shared/copy', 'pages/view': 'views/copy' }

/**
 * The app with its links. The page and its part in `app/` and the page in `pages/` each use an atom
 * that no other file does, and so do those of the folders the links are moved to.
 */
async function linkedApp(cell: Cell): Promise<NextApp> {
  const app = await newApp(cell)
  app.write({
    'shared/one/page.jsx': showingPart('grid'),
    'shared/one/part.jsx': partOf('gap'),
    'shared/two/page.jsx': showingPart('hidden'),
    'shared/two/part.jsx': partOf('truncate'),
    'views/one/index.jsx': rendering('block'),
    'views/two/index.jsx': rendering('relative'),
  })
  linkAll(app.dir, LINKS)
  return app
}

/**
 * Builds the app and returns the atoms its CSS has a rule for.
 */
async function shipped(app: NextApp, cell: Cell, what: string): Promise<string[]> {
  const run = await app.next(['build', ...cell.flags])
  noteNextCrash(run.output)

  expect(run.code, `${what}\n${run.output}`).toBe(0)
  return layerAtoms(app.builtCss())
}

/**
 * The atoms the twin of the app ships when it is built from nothing.
 */
async function twinShips(app: NextApp, cell: Cell, what: string): Promise<string[]> {
  const twin = await newApp(cell)
  for (const directory of ['app', 'pages']) {
    twin.delete(directory)
    const [from, to] = [app, twin].map(({ dir }) => path.join(dir, directory))
    cpSync(from!, to!, { dereference: true, recursive: true })
  }
  return shipped(twin, cell, `the twin, ${what}`)
}

const CHANGES: readonly {
  readonly apply: (app: NextApp) => void
  /**
   * The atoms the change brings, and those it takes away.
   */
  readonly brings: readonly string[]
  readonly takes: readonly string[]
  readonly what: string
}[] = [
  {
    what: 'a page added to each folder',
    apply: (app) =>
      app.write({
        'shared/one/more/page.jsx': rendering('absolute'),
        'views/one/more.jsx': rendering('itemsStart'),
      }),
    brings: ['absolute', 'itemsStart'],
    takes: [],
  },
  {
    what: 'the added pages edited',
    apply: (app) =>
      app.write({
        'shared/one/more/page.jsx': rendering('inlineFlex'),
        'views/one/more.jsx': rendering('itemsEnd'),
      }),
    brings: ['inlineFlex', 'itemsEnd'],
    takes: ['absolute', 'itemsStart'],
  },
  {
    what: 'the added pages removed',
    apply: (app) => {
      for (const place of ['shared/one/more', 'views/one/more.jsx']) app.delete(place)
    },
    brings: [],
    takes: ['inlineFlex', 'itemsEnd'],
  },
  {
    what: 'each link pointed at a folder that uses other atoms',
    apply: (app) => linkAll(app.dir, MOVED),
    brings: ['hidden', 'relative', 'truncate'],
    takes: ['block', 'gap', 'grid'],
  },
]

/**
 * The real folders the build's record names of the linked entries and the files read.
 */
function recordedFolders(app: NextApp): string[] {
  const { files = {}, links = {} } = app.record() ?? {}
  const named = [...Object.keys(files), ...Object.values(links)]
    .map((file) => path.posix.dirname(file))
    .filter((folder) => /^(?:shared|views)\/./u.test(folder))
  return [...new Set(named)].toSorted((a, b) => a.localeCompare(b))
}

describe.skipIf(SKIP_REASON !== undefined)(
  `warm builds with a linked folder in app/ and one in pages/${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  () => {
    describe.each(cells(['newest']).map((cell) => [cell.name, cell] as const))(
      '%s',
      (_name, cell) => {
        it(
          'AC-layer-order-default-43: after each change the atoms are those of the same app with real folders, built from nothing',
          async () => {
            const app = await linkedApp(cell)
            const cold = await shipped(app, cell, 'the first build')
            expect(cold).toEqual(['block', 'flex', 'gap', 'grid'])

            for (const { apply, brings, takes, what } of CHANGES) {
              apply(app)
              const warm = await shipped(app, cell, what)

              expect(warm, what).toEqual(await twinShips(app, cell, what))
              expect(warm, what).toEqual(expect.arrayContaining([...brings]))
              expect(warm.filter((atom) => takes.includes(atom))).toEqual([])
            }
          },
          TIMEOUT,
        )

        it(
          'AC-layer-order-default-43: after each link is pointed at a copy of its folder the build passes and records the copy, and an edit in the copy ships',
          async () => {
            const app = await linkedApp(cell)
            await shipped(app, cell, 'the first build')
            expect(recordedFolders(app)).toEqual(['shared/one', 'views/one'])

            for (const folder of ['shared', 'views']) {
              const [from, to] = ['one', 'copy'].map((name) => path.join(app.dir, folder, name))
              cpSync(from!, to!, { recursive: true })
            }
            linkAll(app.dir, COPIED)

            expect(await shipped(app, cell, 'the links moved')).toEqual([
              'block',
              'flex',
              'gap',
              'grid',
            ])
            expect(recordedFolders(app)).toEqual(['shared/copy', 'views/copy'])

            app.write({
              'shared/copy/page.jsx': showingPart('hidden'),
              'views/copy/index.jsx': rendering('relative'),
            })

            expect(await shipped(app, cell, 'the copies edited')).toEqual([
              'flex',
              'gap',
              'hidden',
              'relative',
            ])
          },
          TIMEOUT,
        )
      },
    )
  },
)
