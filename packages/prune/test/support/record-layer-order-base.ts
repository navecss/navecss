/* eslint-disable no-console -- a script: what it prints is for the person running it */
/**
 * Records what the layer order check printed before it judged a stylesheet outside a route's
 * layouts and page, for every build and app of the two lists, into
 * `test/fixtures/layer-order-base.json`:
 *
 *   node test/support/record-layer-order-base.ts <checkout of the base>
 *
 * The check and Next.js apps are the checkout's own, so it needs an install and a build; the lists
 * are this tree's. It refuses any checkout that is not the base commit or has changed files, so the
 * records can never be taken from the change they are compared with.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import type * as Hook from '../../src/hook.ts'
import type { AppRecord } from '../helpers/layer-order-base-apps.ts'
import type { Recorded } from '../helpers/layer-order-record.ts'
import type { NextApp } from '../helpers/next-app.ts'

const BASE = 'cb82f1469509410829685dd2f3b6a66b872db7f4'
const OUTPUT = path.resolve(import.meta.dirname, '../fixtures/layer-order-base.json')

/**
 * What the base's commit is refused for, or `undefined` for the base itself, unchanged.
 */
function refusalOf(checkout: string): string | undefined {
  const git = (...args: readonly string[]): string =>
    execFileSync('git', ['-C', checkout, ...args], { encoding: 'utf8' }).trim()
  const head = git('rev-parse', 'HEAD')
  if (head !== BASE) return `${checkout} is at ${head}, not at the base, ${BASE}`
  const changed = git('status', '--porcelain')
  return changed === '' ? undefined : `${checkout} has changed files:\n${changed}`
}

const HELPERS = pathToFileURL(path.resolve(import.meta.dirname, '../helpers')).href

/**
 * Lets the test helpers load outside Vitest, which they reach only to register clean-up and to
 * reset modules between tests, and gives them the checkout's own `next-….ts` helpers, so an app is
 * made in the checkout, with the packages linked there.
 */
function loadFrom(checkout: string): void {
  const nothing = '() => {}'
  const vitest = `export const vi = { resetModules: ${nothing} }
export const [afterEach, beforeEach, expect] = [${nothing}, ${nothing}, ${nothing}]`
  const theirs = pathToFileURL(path.join(checkout, 'packages/prune/test/helpers')).href
  registerHooks({
    resolve: (specifier, context, next) => {
      if (specifier === 'vitest') {
        return { shortCircuit: true, url: `data:text/javascript,${encodeURIComponent(vitest)}` }
      }
      const resolved = next(specifier, context)
      return resolved.url.startsWith(`${HELPERS}/next-`)
        ? { ...resolved, url: resolved.url.replace(HELPERS, () => theirs) }
        : resolved
    },
  })
}

/**
 * The records of the synthetic builds, by build, key shape and value.
 */
async function recordBuilds(checkout: string): Promise<Record<string, Recorded>> {
  const { BASE_BUILDS, BASE_VALUES, recordOfBuild } =
    await import('../helpers/layer-order-base-builds.ts')
  const { SHAPES } = await import('../helpers/layer-order-next.ts')
  const { checkBuild } = (await import(
    pathToFileURL(path.join(checkout, 'packages/prune/src/hook.ts')).href
  )) as typeof Hook
  const records: Record<string, Recorded> = {}
  for (const [name, build] of Object.entries(BASE_BUILDS)) {
    for (const shape of SHAPES) {
      for (const [value, config] of Object.entries(BASE_VALUES)) {
        records[`${name} | ${shape} | ${value}`] = await recordOfBuild(
          checkBuild,
          build,
          shape,
          config,
        )
      }
    }
  }
  return records
}

/**
 * The records of the real apps, by app, cell and value.
 */
async function recordApps(): Promise<Record<string, AppRecord>> {
  const { BASE_APPS, recordOfApp } = await import('../helpers/layer-order-base-apps.ts')
  const { serveExternal } = await import('../helpers/layer-order-next-apps-external.ts')
  const { createNextApp } = await import('../helpers/next-app.ts')
  const { cells, nextRootOf } = await import('../helpers/next-cells.ts')
  const external = await serveExternal()
  const records: Record<string, AppRecord> = {}
  const built = cells().flatMap((cell) =>
    (['default', 'opt-in'] as const).map((value) => ({ cell, value })),
  )
  try {
    for (const [name, app] of Object.entries(BASE_APPS)) {
      for (const { cell, value } of built) {
        const nextRoot = await nextRootOf(cell)
        const create = (config: string): NextApp => createNextApp(config, { nextRoot })
        const record = await recordOfApp(app, { cell, create, externalUrl: external.url, value })
        records[`${name} | ${cell.name} | ${value}`] = record
        console.log(`${name} | ${cell.name} | ${value}: exit ${record.exit}`)
      }
    }
  } finally {
    await external.stop()
  }
  return records
}

const checkout = path.resolve(process.argv[2] ?? '')
const refusal = refusalOf(checkout)
if (refusal !== undefined) throw new Error(refusal)
loadFrom(checkout)
const script = createHash('sha256')
  .update(readFileSync(import.meta.filename))
  .digest('hex')
const builds = await recordBuilds(checkout)
const apps = await recordApps()
writeFileSync(
  OUTPUT,
  `${JSON.stringify({ base: BASE, script: `sha256-${script}`, builds, apps }, undefined, 2)}\n`,
)
console.log(`${Object.keys(builds).length} builds and ${Object.keys(apps).length} apps recorded`)
