/**
 * AC-layer-order-strict-36 on real `next build` runs, on the newest Next.js and both bundlers: a
 * build with a layer order warning passes and prints the warning and then, once, the line that says
 * it does not stop the build; a build the check does not run on prints neither.
 */
import { describe, expect, it } from 'vitest'

import { nextExternalImport } from '../../src/layer-order-texts.ts'
import { WARNS_LINE } from '../helpers/layer-order-line.ts'
import { externalFiles, serveExternal } from '../helpers/layer-order-next-apps-external.ts'
import { writeFixture } from '../helpers/layer-order-next-apps.ts'
import {
  both,
  buildSplit,
  configOf,
  INLINE_CSS,
  orderLines,
} from '../helpers/layer-order-strict-next.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { createUnorderedApp } from '../helpers/unordered-app.ts'

const TIMEOUT = 900_000
const NEWEST = cells(['newest'])
const suffix = SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-strict-36: a real next build prints the line once, after its warning${suffix}`,
  () => {
    for (const cell of NEWEST) {
      it(
        `AC-layer-order-strict-36: ${cell.name}: an external @import ahead of the layers: exit 0, and stderr holds the warning and then the line, each once in the whole output`,
        async () => {
          const external = await serveExternal()
          const app = createUnorderedApp(configOf('absent'), { nextRoot: await nextRootOf(cell) })
          try {
            app.write(externalFiles('import-first', external.url))
            const run = await buildSplit(app, cell)
            const warning = nextExternalImport([`/ (${external.url})`])
            const isEither = (text: string): boolean => [warning, WARNS_LINE].includes(text)

            expect(run.code, both(run)).toBe(0)
            expect(
              run.stderr.split('\n').filter((text) => isEither(text)),
              both(run),
            ).toEqual([warning, WARNS_LINE])
            expect(
              run.stdout.split('\n').filter((text) => isEither(text)),
              both(run),
            ).toEqual([])
          } finally {
            await app.remove()
            await external.stop()
          }
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-strict-36: ${cell.name}: a build out of order under experimental.inlineCss prints neither`,
        async () => {
          const app = createUnorderedApp(configOf('absent', INLINE_CSS), {
            nextRoot: await nextRootOf(cell),
          })
          try {
            writeFixture(app, 'bad')
            const run = await buildSplit(app, cell)
            const output = `${run.stdout}\n${run.stderr}`

            expect(run.code, both(run)).toBe(0)
            expect(orderLines(output), both(run)).toEqual([])
            expect(output).not.toContain(WARNS_LINE)
          } finally {
            await app.remove()
          }
        },
        TIMEOUT,
      )
    }
  },
)
