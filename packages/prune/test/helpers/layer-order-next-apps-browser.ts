/**
 * What the layer order rows read of a build in Chromium: the probes' computed `display`, the
 * verdict of a pair of them, and the oracle of a fixture (the same fixture built without
 * `withNave()`, served, read in the browser, with the check run on that build's own `.next`). It
 * imports Chromium, so no row under `test/build` may reach it. Not a test file and registers no
 * tests.
 */
import type { RouteManifest } from '../../src/layer-order-manifests.ts'
import type { LayerOrderCheck } from '../../src/layer-order.ts'
import type { Fixture, Verdict } from './layer-order-next-apps.ts'
import type { Cell } from './next-cells.ts'

import { routeManifests } from '../../src/layer-order-manifests.ts'
import { checkLayerOrder } from '../../src/layer-order.ts'
import { computed, withPage } from './chromium.ts'
import { readManifestFile } from './layer-order-manifest-files.ts'
import {
  chainFiles,
  doctorManifests,
  manifestPaths,
  textsOf,
} from './layer-order-next-apps-readers.ts'
import {
  CORE_POSTCSS,
  linkedSheets,
  PLAIN_CONFIG,
  probesOf,
  writeFixture,
} from './layer-order-next-apps.ts'
import { verdictOf } from './layer-order-probes.ts'
import { nextRootOf } from './next-cells.ts'
import { createUnorderedApp } from './unordered-app.ts'

/**
 * What a page function reads of the browser's globals, for the probes' `display`.
 */
export async function displayAt(
  origin: string,
  fixture: Fixture,
  route = probesOf(fixture).route,
): Promise<{ consumer: string; overrides: string }> {
  const probes = probesOf(fixture)
  return withPage(async (page) => {
    await page.goto(`${origin}${route}`)
    return {
      overrides: await computed(page, probes.overrides, 'display'),
      consumer: await computed(page, probes.consumer, 'display'),
    }
  })
}

/**
 * The verdict of a pair of probe values, failing with both values and `where` when it is neither.
 */
export function verdictOrThrow(
  display: { consumer: string; overrides: string },
  where: string,
): Verdict {
  const verdict = verdictOf(display)
  if (verdict === undefined) {
    throw new Error(
      `${where}: the probes are neither held nor inverted: overrides computes "${display.overrides}", consumer computes "${display.consumer}"`,
    )
  }
  return verdict
}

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
 * The oracle of one fixture on one cell, measured.
 */
async function measureOracle(cell: Cell, fixture: Fixture): Promise<Oracle> {
  const app = createUnorderedApp(PLAIN_CONFIG, { nextRoot: await nextRootOf(cell) })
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
    for (const file of manifestPaths(app)) {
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
