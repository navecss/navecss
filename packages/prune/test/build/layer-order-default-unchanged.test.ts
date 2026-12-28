/**
 * AC-layer-order-default-10 on real `next build` runs: an app with no stylesheet outside the
 * layouts and pages of its routes ends as it did before the check judged one, with the same layer
 * order lines on the same streams, under both values of the option, on every cell.
 */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { AppRecord } from '../helpers/layer-order-base-apps.ts'
import type { NextApp } from '../helpers/next-app.ts'

import { BASE_APPS, recordOfApp } from '../helpers/layer-order-base-apps.ts'
import { serveExternal } from '../helpers/layer-order-next-apps-external.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { createUnorderedApp } from '../helpers/unordered-app.ts'

const TIMEOUT = 600_000
const suffix = SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`

const { apps: RECORDS } = JSON.parse(
  readFileSync(path.join(import.meta.dirname, '../fixtures/layer-order-base.json'), 'utf8'),
) as { readonly apps: Readonly<Record<string, AppRecord>> }

/**
 * The files an app of the list writes.
 */
function filesOf(name: string): Record<string, string> {
  const files: Record<string, string> = {}
  const app = {
    delete: (file: string) => delete files[file],
    dir: mkdtempSync(path.join(tmpdir(), 'nave-unchanged-')),
    write: (written: Record<string, string>) => Object.assign(files, written),
  } as unknown as NextApp
  try {
    BASE_APPS[name]!.write(app, 'http://127.0.0.1:1')
  } finally {
    rmSync(app.dir, { force: true, recursive: true })
  }
  return files
}

describe('AC-layer-order-default-10: the apps that build as they did before', () => {
  it('AC-layer-order-default-10: each has a record on each cell under each value', () => {
    const built = cells().flatMap(({ name }) => [`${name} | default`, `${name} | opt-in`])

    expect(Object.keys(RECORDS)).toEqual(
      Object.keys(BASE_APPS).flatMap((name) => built.map((suffixed) => `${name} | ${suffixed}`)),
    )
  })

  it('AC-layer-order-default-10: no file of an app of the list outside the layouts and pages imports anything of the app', () => {
    for (const name of Object.keys(BASE_APPS)) {
      const others = Object.entries(filesOf(name)).filter(([file]) =>
        /^app\/(?:.*\/)?(?:@|default|error|global-|loading|not-found|template)/u.test(file),
      )

      expect(others.map(([, text]) => text).join('\n'), name).not.toMatch(/^import /mu)
    }
    expect(Object.keys(filesOf('boundaries with no CSS'))).toContain('app/error.jsx')
  })
})

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-default-10: an app with no stylesheet outside the layouts and pages builds as it did before${suffix}`,
  () => {
    for (const cell of cells()) {
      for (const [name, app] of Object.entries(BASE_APPS)) {
        it(
          `AC-layer-order-default-10: ${cell.name}: ${name}: the same lines on the same streams and the same exit status, under both values`,
          async () => {
            const nextRoot = await nextRootOf(cell)
            const external = await serveExternal()
            const build = {
              cell,
              create: (config: string) => createUnorderedApp(config, { nextRoot }),
              externalUrl: external.url,
            }
            try {
              for (const value of ['default', 'opt-in'] as const) {
                const record = await recordOfApp(app, { ...build, value })

                expect(record, value).toEqual(RECORDS[`${name} | ${cell.name} | ${value}`])
              }
            } finally {
              await external.stop()
            }
          },
          TIMEOUT,
        )
      }
    }
  },
)
