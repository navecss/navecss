/**
 * The two builds of a fixture the layer order rows read: one under `withNave()`, where the check may
 * stop it, and one without it, served and read in Chromium, with the check run on that build's own
 * `.next`. Each runs once per process and cell. Not a test file and registers no tests.
 */
import { existsSync } from 'node:fs'
import path from 'node:path'

import type { RouteManifest } from '../../src/layer-order-manifests.ts'
import type { LayerOrderCheck } from '../../src/layer-order.ts'
import type { Fixture, Verdict } from './layer-order-next-apps.ts'
import type { Run } from './next-app.ts'
import type { Cell } from './next-cells.ts'

import { routeManifests } from '../../src/layer-order-manifests.ts'
import { checkLayerOrder } from '../../src/layer-order.ts'
import {
  chainFiles,
  doctorManifests,
  manifestPaths,
  readManifestFile,
  textsOf,
} from './layer-order-next-apps-readers.ts'
import {
  CORE_POSTCSS,
  displayAt,
  linkedSheets,
  PLAIN_CONFIG,
  probesOf,
  verdictOrThrow,
  WITH_NAVE,
  writeFixture,
} from './layer-order-next-apps.ts'
import { createNextApp } from './next-app.ts'
import { nextRootOf } from './next-cells.ts'

export interface Oracle {
  readonly check: LayerOrderCheck
  /**
   * The route's chain files as the check reads them.
   */
  readonly chain: readonly string[]
  readonly chainEntries: readonly string[]
  readonly display: { consumer: string; overrides: string }
  /**
   * The same check run on this build after its manifests were rewritten to list no entries.
   */
  readonly doctored: LayerOrderCheck
  /**
   * The keys of each manifest's `entryCSSFiles`, by the page key such as `/page`.
   */
  readonly entryKeys: Readonly<Record<string, readonly string[]>>
  readonly html: string
  /**
   * The route's stylesheets in the order the served HTML links them.
   */
  readonly linked: readonly string[]
  readonly manifests: readonly RouteManifest[]
  readonly rootHtml: string
  readonly route: string
  readonly texts: readonly { css: string; stylesheet: string }[]
  readonly verdict: Verdict
}

const oracles = new Map<string, Promise<Oracle>>()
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
      const app = createNextApp(WITH_NAVE, { nextRoot: await nextRootOf(cell) })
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

/**
 * Builds the fixture on the cell without `withNave()` and with core's own PostCSS plugin, so no
 * check stops it, serves it with `next start`, reads the probes in Chromium and runs
 * `checkLayerOrder` on the same build's `.next`. Once per process. The app is removed.
 */
export function oracleOf(cell: Cell, fixture: Fixture): Promise<Oracle> {
  const key = `${cell.name}|${fixture}`
  let oracle = oracles.get(key)
  if (oracle === undefined) {
    oracle = measureOracle(cell, fixture)
    oracles.set(key, oracle)
  }
  return oracle
}

/**
 *
 */
async function measureOracle(cell: Cell, fixture: Fixture): Promise<Oracle> {
  const app = createNextApp(PLAIN_CONFIG, { nextRoot: await nextRootOf(cell) })
  try {
    app.write({ 'postcss.config.mjs': CORE_POSTCSS })
    writeFixture(app, fixture)
    const built = await app.next(['build', ...cell.flags])
    if (built.code !== 0) {
      throw new Error(`${fixture} on ${cell.name}: the oracle build failed:\n${built.output}`)
    }
    const probes = probesOf(fixture)
    const server = await app.start()
    let display: { consumer: string; overrides: string }
    let html: string
    let rootHtml: string
    try {
      const own = await server.get(probes.route)
      html = own.text
      const root = probes.route === '/' ? own : await server.get('/')
      rootHtml = root.text
      display = await displayAt(server.origin, fixture)
    } finally {
      await server.stop()
    }
    const check = checkLayerOrder(app.dir, '.next')
    const entryKeys: Record<string, string[]> = {}
    const manifestFiles = manifestPaths(app)
    for (const file of manifestFiles) {
      const manifestsOfFile = Object.entries(readManifestFile(file))
      for (const [page, manifest] of manifestsOfFile) {
        entryKeys[page] = Object.keys(manifest.entryCSSFiles ?? {})
      }
    }
    const manifests = routeManifests(app.dir, '.next')
    const own = manifests.find((route) => route.route === probes.route)
    if (own === undefined)
      throw new Error(`${fixture} on ${cell.name}: no manifest for ${probes.route}`)
    const chain = chainFiles(own)
    const texts = textsOf(app, linkedSheets(html))
    doctorManifests(app)
    const doctored = checkLayerOrder(app.dir, '.next')
    return {
      check,
      chain,
      chainEntries: own.chain.map((entry) => entry.entry),
      display,
      doctored,
      entryKeys,
      html,
      linked: linkedSheets(html),
      manifests,
      rootHtml,
      route: probes.route,
      texts,
      verdict: verdictOrThrow(display, `${fixture} on ${cell.name}`),
    }
  } finally {
    await app.remove()
  }
}
