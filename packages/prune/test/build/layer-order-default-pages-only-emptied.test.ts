/**
 * AC-layer-order-default-49: a release of Next.js that emptied every stylesheet list is still
 * warned about wherever the App Router loads Nave's CSS. Each app is a real `next build`, checked as
 * it is and with the lists of its manifests emptied.
 */
import { existsSync, mkdirSync, symlinkSync } from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

import type { AddedRow } from '../helpers/layer-order-pages-only-apps.ts'
import type { NextApp } from '../helpers/next-app.ts'
import type { Edits } from '../helpers/source-variant.ts'

import { nextUnreadableVersionStop } from '../../src/layer-order-stops.ts'
import { nextUnreadableVersion } from '../../src/layer-order-texts.ts'
import {
  emptyLists,
  layoutWith,
  mixedApp,
  QUIET_APPS,
  recheck,
  rerecord,
} from '../helpers/layer-order-pages-only-apps.ts'
import {
  IMPORTS_NOT_FOLLOWED,
  ONLY_CORE_COUNTS,
} from '../helpers/layer-order-pages-only-mutants.ts'
import { both, buildSplit, versionOf } from '../helpers/layer-order-strict-next.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells } from '../helpers/next-cells.ts'
import { PACKAGE_ROOT } from '../helpers/next-process.ts'
import { skipReason } from '../helpers/preconditions.ts'
import { removeSourceVariants } from '../helpers/source-variant.ts'

const TIMEOUT = 900_000
const BASE_UI = path.join(PACKAGE_ROOT, '../base-ui')
const SKIP =
  SKIP_REASON ??
  skipReason(
    existsSync(path.join(BASE_UI, 'dist/styles.css'))
      ? undefined
      : '@navecss/base-ui is not built: run pnpm run build at the root',
  )
const suffix = SKIP === undefined ? '' : ` (skipped: ${SKIP})`

/**
 * Links the workspace's `@navecss/base-ui` into the app.
 */
function linkBaseUi(app: NextApp): void {
  const at = path.join(app.dir, 'node_modules/@navecss/base-ui')
  mkdirSync(path.dirname(at), { recursive: true })
  symlinkSync(BASE_UI, at, 'dir')
}

const LOADING: Readonly<Record<'a' | 'b' | 'c', AddedRow>> = {
  a: {
    name: 'core and its layers from the script',
    files: {
      'app/layout.jsx': layoutWith("import '@navecss/core/layers'", "import '@navecss/core'"),
    },
  },
  b: {
    name: 'core and its layers by @import',
    files: {
      'app/layout.jsx': layoutWith("import './app.css'"),
      'app/app.css': "@import url('@navecss/core/layers');\n@import url('@navecss/core');\n",
    },
  },
  c: {
    name: 'the stylesheet of @navecss/base-ui and no file of core',
    files: { 'app/layout.jsx': layoutWith("import '@navecss/base-ui/styles.css'") },
    prepare: linkBaseUi,
  },
}

afterAll(removeSourceVariants)

/**
 * A mistake in how the record judges stylesheets that silences the app of a row, by row.
 */
const MISTAKES: Readonly<Record<string, Edits>> = { b: IMPORTS_NOT_FOLLOWED, c: ONLY_CORE_COUNTS }

const NOTHING = { isStopped: false, texts: [] }

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-default-49: emptied stylesheet lists${suffix}`,
  () => {
    const newest = cells(['newest'])
    for (const cell of newest) {
      const rows = [
        ...Object.entries(LOADING).map(([id, row]) => ({ id, isWarned: true, row })),
        { id: 'd', isWarned: false, row: QUIET_APPS.b },
      ]
      it.each(rows)(
        `AC-layer-order-default-49: ${cell.name}: row $id, the App Router loads $row.name: warned about once the lists are emptied: $isWarned`,
        async ({ id, isWarned, row }) => {
          const app = await mixedApp(cell, row)
          try {
            const run = await buildSplit(app, cell)
            expect(run.code, both(run)).toBe(0)
            expect(await recheck(app, 'warn')).toEqual(NOTHING)
            expect(await recheck(app, 'error')).toEqual(NOTHING)

            emptyLists(app)
            const version = versionOf(app)
            expect(await recheck(app, 'warn')).toEqual(
              isWarned ? { isStopped: false, texts: [nextUnreadableVersion(version)] } : NOTHING,
            )
            expect(await recheck(app, 'error')).toEqual(
              isWarned ? { isStopped: true, texts: [nextUnreadableVersionStop(version)] } : NOTHING,
            )
            const mistake = MISTAKES[id]
            if (mistake === undefined) return
            await rerecord(app)
            expect(await recheck(app, 'warn')).toEqual({
              isStopped: false,
              texts: [nextUnreadableVersion(version)],
            })
            await rerecord(app, mistake)
            expect(await recheck(app, 'warn')).toEqual(NOTHING)
          } finally {
            await app.remove()
          }
        },
        TIMEOUT,
      )
    }
  },
)
