/**
 * The build of a fixture under `withNave()`, where the check may stop it: once per process and
 * cell, with whether the stylesheet a stop message names exists in the build. It reads nothing
 * from a browser, so the rows of `test/build` may import it; the same fixture built without
 * `withNave()` and read in Chromium is in `layer-order-next-apps-browser.ts`. Not a test file and
 * registers no tests.
 */
import { existsSync } from 'node:fs'
import path from 'node:path'

import type { Fixture } from './layer-order-next-apps.ts'
import type { Run } from './next-app.ts'
import type { Cell } from './next-cells.ts'

import { WITH_NAVE, writeFixture } from './layer-order-next-apps.ts'
import { nextRootOf } from './next-cells.ts'
import { createUnorderedApp } from './unordered-app.ts'

const guarded = new Map<string, Promise<GuardedRun>>()

export interface GuardedRun extends Run {
  /**
   * Whether the stylesheet the stop message names exists in the build directory.
   */
  readonly namedSheetExists: boolean | undefined
}

/**
 * Builds the fixture under `withNave()` on the cell, once per process, and returns the run. The
 * app is removed.
 */
export function guardedBuild(cell: Cell, fixture: Fixture): Promise<GuardedRun> {
  const key = `${cell.name}|${fixture}`
  let run = guarded.get(key)
  if (run === undefined) {
    run = (async () => {
      const app = createUnorderedApp(WITH_NAVE, { nextRoot: await nextRootOf(cell) })
      try {
        writeFixture(app, fixture)
        const built = await app.next(['build', ...cell.flags])
        const named = /registered in (\S+\.css) before/u.exec(built.output)?.[1]
        return {
          ...built,
          namedSheetExists:
            named === undefined ? undefined : existsSync(path.join(app.dir, '.next', named)),
        }
      } finally {
        await app.remove()
      }
    })()
    guarded.set(key, run)
  }
  return run
}
