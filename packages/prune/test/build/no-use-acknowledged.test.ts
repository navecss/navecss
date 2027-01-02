/**
 * AC-nextjs-used-atoms-52 on real `next build` runs, on the cells of `next-cells.ts`: giving
 * `withNave()` an empty `keep`, and taking it away again, is heard by the next build on a kept
 * cache, with no source changed and no stop for changed options.
 */
import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'

import { READS_NO_USE, staleOptions } from '../../src/texts.ts'
import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { noteNextCrash, RETRY_ON_NEXT_CRASH } from '../helpers/next-crash.ts'

const TIMEOUT = 900_000
const suffix = SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

/**
 * A page that calls no `cx()`, as on a site whose Nave classes all come from a CMS.
 */
const NO_USE_PAGE = 'export default function Page() {\n  return <div id="t" />\n}\n'

const config = (options: string): string =>
  `import { withNave } from '@navecss/prune'\n\nexport default withNave({}${options})\n`

const STALE = staleOptions('').split(' Delete ', 1)[0]!

/**
 * The builds in turn: the second argument of `withNave()`, and how many times each prints the
 * warning.
 */
const BUILDS = [
  { change: 'no keep, on no cache', options: '', warnings: 1 },
  { change: 'keep: [] added', options: ', { keep: [] }', warnings: 0 },
  { change: 'nothing changed', options: ', { keep: [] }', warnings: 0 },
  { change: 'keep removed', options: '', warnings: 1 },
] as const

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-nextjs-used-atoms-52: writing and removing keep: [] on a kept cache is heard${suffix}`,
  () => {
    describe.each(cells().map((cell) => [cell.name, cell] as const))(
      '%s',
      { retry: RETRY_ON_NEXT_CRASH },
      (_name, cell) => {
        it(
          'AC-nextjs-used-atoms-52: four builds on one cache each pass and warn as the config of the moment says',
          async () => {
            const app = createNextApp(config(''), { nextRoot: await nextRootOf(cell) })
            apps.push(app)
            app.write({ 'app/page.jsx': NO_USE_PAGE })
            for (const { change, options, warnings } of BUILDS) {
              app.write({ 'next.config.mjs': config(options) })
              const run = await app.next(['build', ...cell.flags])
              noteNextCrash(run.output)

              expect(run.code, `${change}: ${run.output}`).toBe(0)
              expect(run.output, change).not.toContain(STALE)
              expect(run.output.split(READS_NO_USE).length - 1, `${change}: ${run.output}`).toBe(
                warnings,
              )
            }
          },
          TIMEOUT,
        )
      },
    )
  },
)
