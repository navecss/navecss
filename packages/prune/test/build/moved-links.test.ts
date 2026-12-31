/**
 * AC-nextjs-used-atoms-50: a symbolic link pointed at another file between two `next build` runs on
 * webpack, with `.next` kept. Both files have one modification date, as two files of a `git clone`
 * often do, so webpack takes the page it saved for the one there is now, while the stylesheet
 * follows the link: the page kept a class that had no rule, and the build passed.
 *
 * Rows a to j share one app, each with its own link and its own two atoms: a build of a large app
 * is hardly slower than one of a small app. Each row moves its own link only, after the build of
 * the row before it saved every page.
 */
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { MovedLink } from '../helpers/moved-links-rows.ts'
import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { markOf, MOVED_LINKS, pageLink } from '../helpers/moved-links-rows.ts'
import {
  dateTargets,
  isInSavedCache,
  moveLink,
  shownBy,
  writeMovedLinks,
} from '../helpers/moved-links.ts'
import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { noteNextCrash, RETRY_ON_NEXT_CRASH } from '../helpers/next-crash.ts'

const TIMEOUT = 900_000

const [NEWEST, FLOOR] = cells().filter((cell) => cell.bundler === 'webpack') as [Cell, Cell]

const apps: NextApp[] = []
afterAll(async () => {
  for (const app of apps) await app.remove()
})

/**
 * A `next.config.mjs` with two plugins of its own. One writes the file of every module webpack
 * builds to `built.txt`, above the app. The other, while a file `crash` is there, fails the server's
 * compilation once all its modules are built.
 */
const CONFIG = String.raw`import { appendFileSync, existsSync } from 'node:fs'

import { withNave } from '@navecss/prune'

const recording = (compiler) => {
  compiler.hooks.compilation.tap('recording', ({ hooks }) => {
    hooks.buildModule.tap('recording', ({ resource }) => {
      if (resource) appendFileSync('../../built.txt', resource + '\n')
    })
  })
}

const crashing = (compiler) => {
  compiler.hooks.thisCompilation.tap('crashing', ({ hooks }) => {
    hooks.finishModules.tapPromise('crashing', async () => {
      throw new Error('the crashing plugin')
    })
  })
}

export default withNave({
  webpack: (config, { isServer }) => {
    config.plugins.push(recording)
    if (isServer && existsSync('../../crash')) config.plugins.push(crashing)
    return config
  },
})
`

/**
 * The Pages Router's shell, which imports the stylesheet with the atoms.
 */
const PAGES_APP = {
  'pages/_app.jsx':
    "import '../app/globals.css'\n\nexport default function App({ Component, pageProps }) {\n  return <Component {...pageProps} />\n}\n",
}

/**
 * An app on the cell with the links of `rows`.
 */
async function appWith(cell: Cell, rows: readonly MovedLink[]): Promise<NextApp> {
  const app = createNextApp(CONFIG, { nextRoot: await nextRootOf(cell) })
  apps.push(app)
  if (rows.includes(MOVED_LINKS.i)) app.write(PAGES_APP)
  writeMovedLinks(app, rows)
  return app
}

/**
 * Builds the app and expects exit 0.
 */
async function build(app: NextApp, cell: Cell): Promise<void> {
  const run = await app.next(['build', ...cell.flags])
  noteNextCrash(run.output)
  expect(run.code, run.output).toBe(0)
}

/**
 * Which of the row's atoms its page and the stylesheets hold after a build.
 */
function shipped(app: NextApp, row: MovedLink): ReturnType<typeof shownBy> {
  const router = row.place.startsWith('pages/') ? 'pages' : 'app'
  const html = readFileSync(path.join(app.dir, `.next/server/${router}${row.route}.html`), 'utf8')
  return shownBy(row, html, app.builtCss())
}

/**
 * What a page and the CSS hold when both have the one atom.
 */
const both = (atom: string): ReturnType<typeof shownBy> => ({ page: [atom], css: [atom] })

/**
 * Moves the row's link and builds again. Both files have the date they had.
 */
async function moveAndBuild(
  app: NextApp,
  cell: Cell,
  row: MovedLink,
  to: 'one' | 'two' = 'two',
): Promise<void> {
  if (row !== MOVED_LINKS.j) dateTargets(app, row.targets)
  moveLink(app, row, to)
  await build(app, cell)
}

const ROWS = Object.entries(MOVED_LINKS).map(([letter, row]) => [letter, row.what, row] as const)

describe.skipIf(SKIP_REASON !== undefined)(
  `a link moved between two builds on webpack${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  () => {
    describe('webpack, newest', () => {
      let app: NextApp
      const recorded = (): string => path.join(app.top, 'built.txt')
      const isBuilt = (target: string): boolean =>
        readFileSync(recorded(), 'utf8').split('\n').includes(path.join(app.dir, target))

      beforeAll(async () => {
        app = await appWith(NEWEST, Object.values(MOVED_LINKS))
        appendFileSync(recorded(), '')
        await build(app, NEWEST)
      }, TIMEOUT)

      it(
        'AC-nextjs-used-atoms-50: row l: with no link moved, the second build does not build the page again',
        async () => {
          const [page] = MOVED_LINKS.a.targets
          expect(isBuilt(page), 'the first build builds the page').toBe(true)
          for (const row of Object.values(MOVED_LINKS)) {
            expect(shipped(app, row), row.what).toEqual(both(row.atoms[0]))
          }

          writeFileSync(recorded(), '')
          await build(app, NEWEST)

          expect(isBuilt(page)).toBe(false)
        },
        TIMEOUT,
      )

      it.each(ROWS)(
        'AC-nextjs-used-atoms-50: row %s: the link is %s: the next build ships the page it leads to now, with its rule',
        async (_letter, _what, row) => {
          await moveAndBuild(app, NEWEST, row)

          expect(shipped(app, row)).toEqual(both(row.atoms[1]))
        },
        TIMEOUT,
      )

      it.each(ROWS.filter(([letter]) => ['a', 'b'].includes(letter)))(
        'AC-nextjs-used-atoms-50: row %s: the link is %s: moved back, the next build ships the first page again',
        async (_letter, _what, row) => {
          await moveAndBuild(app, NEWEST, row, 'one')

          expect(shipped(app, row)).toEqual(both(row.atoms[0]))
        },
        TIMEOUT,
      )
    })

    it(
      'webpack, newest: AC-nextjs-used-atoms-50: row k: after a build that a plugin crashed, the next one ships the page the link leads to now',
      async () => {
        const row = pageLink('k', ['grid', 'block'])
        const app = await appWith(NEWEST, [row])
        const crash = path.join(app.top, 'crash')
        writeFileSync(crash, '')
        const crashed = await app.next(['build', ...NEWEST.flags])

        expect(crashed.code, crashed.output).not.toBe(0)
        expect(crashed.output).toContain('the crashing plugin')
        expect(
          isInSavedCache(app, 'cache/webpack/server-production', markOf(row.atoms[0])),
          'the page is in the saved cache',
        ).toBe(true)

        rmSync(crash)
        expect(existsSync(crash)).toBe(false)
        await moveAndBuild(app, NEWEST, row)

        expect(shipped(app, row)).toEqual(both(row.atoms[1]))
      },
      TIMEOUT,
    )

    // On Linux, Next.js 16.2.0 builds everything again on every build, so there the row passes
    // whatever this package does.
    it(
      `${FLOOR.name}: AC-nextjs-used-atoms-50: row a: the link is a page of app/: the next build ships the page it leads to now, with its rule`,
      { retry: RETRY_ON_NEXT_CRASH, timeout: TIMEOUT },
      async () => {
        const row = MOVED_LINKS.a
        const app = await appWith(FLOOR, [row])
        await build(app, FLOOR)
        expect(shipped(app, row)).toEqual(both(row.atoms[0]))

        await moveAndBuild(app, FLOOR, row)

        expect(shipped(app, row)).toEqual(both(row.atoms[1]))
      },
    )
  },
)
