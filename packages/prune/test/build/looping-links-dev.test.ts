/* eslint-disable vitest/expect-expect -- `expectServed` and `expectShown` throw when a page is not as a row expects */
/**
 * AC-nextjs-used-atoms-49: `next dev` on a project with a symbolic link to the folder that holds it.
 * Turbopack stops at such a link in a directory it is given, so the plugin does not give it that
 * directory: it names the files an import could resolve to there, so the one that comes to be is
 * still seen.
 */
import { afterEach, describe, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { rendering } from '../helpers/linked-entries.ts'
import { createLoopingApp } from '../helpers/looping-apps.ts'
import { expectNoRule, expectServed, expectShown, RETRY_ON_VOID } from '../helpers/looping-dev.ts'
import { LOOPING_PROJECTS, withCard } from '../helpers/looping-links.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells } from '../helpers/next-cells.ts'

const TIMEOUT = 900_000

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

const [TURBOPACK] = cells(['newest']) as [Cell]

const PROJECT = {
  ...LOOPING_PROJECTS.a,
  files: {
    'app/shop/page.jsx': withCard('grid', '../../components/Button'),
    'components/Button.jsx': rendering('gap'),
  },
}

describe.skipIf(SKIP_REASON !== undefined)(
  `next dev on a project whose link loops${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  { retry: RETRY_ON_VOID, timeout: TIMEOUT },
  () => {
    it(`${TURBOPACK.name}: AC-nextjs-used-atoms-49: row d: Button.tsx is added beside Button.jsx and the link, and nothing else is written: the page shows it with its rule`, async () => {
      const app = await createLoopingApp(TURBOPACK, PROJECT)
      apps.push(app)
      const server = await app.dev(TURBOPACK.flags)
      await expectServed(server, '/shop', ['nave-grid', 'nave-gap'])
      await expectNoRule(server, '/shop', 'nave-hidden')

      app.write({ 'components/Button.tsx': rendering('hidden') })

      await expectShown(server, '/shop', 'nave-hidden')
    })
  },
)
