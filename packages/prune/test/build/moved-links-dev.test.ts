/* eslint-disable vitest/expect-expect -- `untilServed` waits for what a row expects and throws when it never comes */
/**
 * AC-nextjs-used-atoms-50: a symbolic link pointed at another file with the same modification date,
 * and `next dev` on webpack stopped and started again with `.next` kept: the page is the one the
 * link leads to now, with its rule. While the server runs, the page may stay the old one.
 *
 * A server that is stopped before webpack saved its cache starts from nothing, and every row would
 * pass whatever this package does. So each row waits until the page is in the saved cache first, and
 * fails when it never is.
 */
import { afterEach, describe, expect, it } from 'vitest'

import type { MovedLink } from '../helpers/moved-links-rows.ts'
import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'
import type { DevServer } from '../helpers/next-dev.ts'

import { markOf, MOVED_LINKS, pageShowing } from '../helpers/moved-links-rows.ts'
import {
  dateFiles,
  isInSavedCache,
  moveLink,
  shownBy,
  writeMovedLinks,
} from '../helpers/moved-links.ts'
import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { pause } from '../helpers/next-process.ts'
import { until } from '../helpers/until.ts'

const TIMEOUT = 900_000

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

const [NEWEST, FLOOR] = cells().filter((cell) => cell.bundler === 'webpack') as [Cell, Cell]

/**
 * Webpack saves its cache once nothing happened for a minute; here, for less than a second.
 */
const CONFIG = `import { withNave } from '@navecss/prune'

const soon = { idleTimeout: 500, idleTimeoutAfterLargeChanges: 500, idleTimeoutForInitialStore: 500 }

export default withNave({
  webpack: (config) => {
    config.cache = { ...config.cache, ...soon }
    return config
  },
})
`

/**
 * Where webpack saves the cache of the compiler that renders the pages.
 */
const SAVED = 'dev/cache/webpack/server-development'

async function appWith(
  cell: Cell,
  row: MovedLink,
  files: Record<string, string> = {},
): Promise<NextApp> {
  const app = createNextApp(CONFIG, { nextRoot: await nextRootOf(cell) })
  apps.push(app)
  app.write(files)
  writeMovedLinks(app, [row])
  return app
}

/**
 * Waits until the page at `route` has the class of the row's atom `which`, and no other of the
 * row's, and the CSS it links has the rule.
 */
async function untilServed(
  server: DevServer,
  row: MovedLink,
  which: 0 | 1,
  route = row.route,
): Promise<void> {
  const atom = row.atoms[which]
  const seen = async (): Promise<ReturnType<typeof shownBy>> => {
    const { text } = await server.get(route)
    return shownBy(row, text, await server.css(route))
  }
  await until(
    async () => {
      const { css, page } = await seen()
      return page.length === 1 && page[0] === atom && css.includes(atom)
    },
    `${route} with the class and the rule of ${atom}`,
    {
      deadlineMs: 120_000,
      explain: async () => `${JSON.stringify(await seen())}\n${server.output().slice(-1000)}`,
    },
  )
}

/**
 * Waits until the file with the atom is in the cache webpack saved.
 */
function untilSaved(app: NextApp, atom: string): Promise<void> {
  return until(
    () => Promise.resolve(isInSavedCache(app, SAVED, markOf(atom))),
    `the file with ${atom} in webpack's saved cache`,
  )
}

const STOPPED = [
  { letter: 'a', cell: NEWEST, row: MOVED_LINKS.a },
  { letter: 'b', cell: NEWEST, row: MOVED_LINKS.b },
  { letter: 'c', cell: NEWEST, row: MOVED_LINKS.c },
  { letter: 'a', cell: FLOOR, row: MOVED_LINKS.a },
]

describe.skipIf(SKIP_REASON !== undefined)(
  `a link moved, and next dev started again on webpack${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  { timeout: TIMEOUT },
  () => {
    it.each(STOPPED)(
      '$cell.name: AC-nextjs-used-atoms-50: row $letter: the link is $row.what: moved while the server is stopped, the page is served as it is now',
      async ({ cell, row }) => {
        const app = await appWith(cell, row)
        const server = await app.dev(cell.flags)
        await untilServed(server, row, 0)
        await untilSaved(app, row.atoms[0])
        await server.stop()
        dateFiles(app)
        moveLink(app, row, 'two')

        await untilServed(await app.dev(cell.flags), row, 1)
      },
    )

    it(`${NEWEST.name}: AC-nextjs-used-atoms-50: row b: the link is ${MOVED_LINKS.b.what}: moved while the server runs, the page is served as it is now once it is started again`, async () => {
      const row = MOVED_LINKS.b
      const app = await appWith(NEWEST, row)
      const server = await app.dev(NEWEST.flags)
      await untilServed(server, row, 0)
      await untilSaved(app, row.atoms[0])
      moveLink(app, row, 'two')
      await pause(3000)
      await server.get(row.route)
      await pause(3000)
      await server.stop()

      await untilServed(await app.dev(NEWEST.flags), row, 1)
    })

    it(`${NEWEST.name}: AC-nextjs-used-atoms-50: row m: a link moved while the server runs, and back after a second page was built through it: both pages are served as they are now once it is started again`, async () => {
      const row = MOVED_LINKS.b
      const second = '/second'
      const app = await appWith(NEWEST, row, {
        'app/second/page.jsx': pageShowing('@/components/b'),
      })
      const server = await app.dev(NEWEST.flags)
      await untilServed(server, row, 0)
      await untilSaved(app, row.atoms[0])
      moveLink(app, row, 'two')
      await pause(3000)
      const { text } = await server.get(second)
      expect(shownBy(row, text, '').page, 'the second page is built from the other file').toEqual([
        row.atoms[1],
      ])
      await untilSaved(app, row.atoms[1])
      moveLink(app, row, 'one')
      await pause(1000)
      await server.stop()

      const again = await app.dev(NEWEST.flags)
      await untilServed(again, row, 0)
      await untilServed(again, row, 0, second)
    })
  },
)
