/**
 * AC-nextjs-used-atoms-47: real builds of projects with a symbolic link that leads back to a folder
 * it is in, or with links that lead to each other's folders. Next.js builds each by itself. With the
 * wrapper the bundler read the link from a directory the plugin declared, and the build could stop,
 * hang, or exit 0 with nothing built. So a build passes only when it ended by itself and left its
 * id, its pages and the atoms they use.
 */
import { afterEach, describe, expect, it } from 'vitest'

import type { LoopingProject } from '../helpers/looping-links.ts'
import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { linkFolders } from '../helpers/folder-links.ts'
import { buildWithLimit, createLoopingApp, passedWith, resultOf } from '../helpers/looping-apps.ts'
import { LOOPING_PROJECTS, withoutLoops } from '../helpers/looping-links.ts'
import { dateFiles } from '../helpers/moved-links.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells } from '../helpers/next-cells.ts'
import { RETRY_ON_NEXT_CRASH } from '../helpers/next-crash.ts'

const TIMEOUT = 900_000

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

const [TURBOPACK, WEBPACK] = cells(['newest']) as [Cell, Cell]

async function appOf(cell: Cell, project: LoopingProject): Promise<NextApp> {
  const app = await createLoopingApp(cell, project)
  apps.push(app)
  return app
}

/**
 * Builds the app and expects the build to have left the pages and the atoms of `project`.
 */
async function expectBuilt(app: NextApp, cell: Cell, { atoms }: LoopingProject): Promise<void> {
  const run = await buildWithLimit(app, cell)
  expect(resultOf(app, run), run.output).toEqual(passedWith(atoms))
}

const { a, e, i, l, p } = LOOPING_PROJECTS

describe.skipIf(SKIP_REASON !== undefined)(
  `builds of projects whose links loop${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  { retry: RETRY_ON_NEXT_CRASH, timeout: TIMEOUT },
  () => {
    it.each([
      { letter: 'a', cell: TURBOPACK, project: a },
      { letter: 'a', cell: WEBPACK, project: a },
      { letter: 'e', cell: WEBPACK, project: e },
      { letter: 'i', cell: TURBOPACK, project: i },
      { letter: 'l', cell: TURBOPACK, project: l },
      { letter: 'p', cell: TURBOPACK, project: p },
      { letter: 'p', cell: WEBPACK, project: p },
    ])(
      '$cell.name: AC-nextjs-used-atoms-47: row $letter: $project.what: the build ends, with its pages and their atoms',
      async ({ cell, project }) => {
        const app = await appOf(cell, project)

        await expect(expectBuilt(app, cell, project)).resolves.toBeUndefined()
      },
    )

    it(`${WEBPACK.name}: AC-nextjs-used-atoms-47: row a, its link made after a first build: the next build ends, with its pages and their atoms, and so does the one after it`, async () => {
      const app = await appOf(WEBPACK, withoutLoops(a))
      dateFiles(app)
      await expectBuilt(app, WEBPACK, a)
      linkFolders(app.dir, a.links)

      await expect(expectBuilt(app, WEBPACK, a)).resolves.toBeUndefined()
      await expect(expectBuilt(app, WEBPACK, a)).resolves.toBeUndefined()
    })
  },
)
