/**
 * What the real-build rows of a stylesheet outside a route's layouts and page read in Chromium:
 * whether the served page's layers are in Nave's order, and the colour a template, a boundary or a
 * slot computes once it is shown. The order is read by two rules added to the page after its own
 * stylesheets, one in `overrides` and one in `components.consumer`: a layer the page registered
 * keeps its place, and one it did not is registered last. Not a test file and registers no tests.
 */
import type { Page } from 'playwright'

import type { EntryKind } from './layer-order-placed-apps.ts'
import type { NextApp } from './next-app.ts'
import type { Cell } from './next-cells.ts'
import type { AppFiles } from './symlinks.ts'

import { computed, withPage } from './chromium.ts'
import { CORE_POSTCSS, PLAIN_CONFIG, PROBE_CSS } from './layer-order-next-apps.ts'
import { DECLARED, writeApp } from './layer-order-placed-apps.ts'
import { both, buildSplit } from './layer-order-strict-next.ts'
import { nextRootOf } from './next-cells.ts'
import { createUnorderedApp } from './unordered-app.ts'

export type Order = 'holds' | 'inverted'

/**
 * A rule of `components.consumer` ahead of one of `overrides`, their order in Nave's statement, so
 * a page that registered neither reads as in order.
 */
const PROBES = PROBE_CSS.split(/(?=@layer )/u)
  .toReversed()
  .join('')

/**
 * Whether the layers of the page at `url` are in order: each probe is hidden by an atom and shown
 * by a rule of a later layer, so one that stays hidden is in a layer that comes before the atoms'.
 */
async function orderAt(page: Page, url: string): Promise<Order> {
  await page.goto(url)
  await page.addStyleTag({ content: PROBES })
  const shown = await Promise.all(
    ['#probe-o', '#probe-c'].map((probe) => computed(page, probe, 'display')),
  )
  if (shown.some((display) => display !== 'block' && display !== 'none')) {
    throw new Error(`${url}: a probe computes ${shown.join(' and ')}`)
  }
  return shown.every((display) => display === 'block') ? 'holds' : 'inverted'
}

/**
 * Shows the entry of the page, by the button that makes the page fail, find nothing or wait, or as
 * it is for a template or a slot, and returns the colour it computes, waiting for its stylesheet.
 */
async function shownColour(page: Page, kind: EntryKind): Promise<string> {
  if (['error', 'loading', 'not-found'].includes(kind)) {
    await page.click(`#show-${kind}`)
  }
  await page.waitForSelector('#entry', { state: 'attached', timeout: 30_000 })
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if ((await computed(page, '#entry', 'color')) === DECLARED) break
    await page.waitForTimeout(100)
  }
  return computed(page, '#entry', 'color')
}

/**
 * What a route computes: its order, and the colour of its entry when `kinds` names one for it.
 */
export interface Served {
  readonly colours: Readonly<Record<string, string>>
  readonly orders: Readonly<Record<string, Order>>
}

/**
 * Serves the app's own build and reads each route in Chromium.
 */
export async function servedReading(
  app: NextApp,
  routes: readonly string[],
  kinds: Readonly<Record<string, EntryKind>> = {},
): Promise<Served> {
  const server = await app.start()
  try {
    // The server binds its port a moment after it starts: the first request waits for it.
    await server.get(routes[0] ?? '/')
    return await withPage(async (page) => {
      const orders: Record<string, Order> = {}
      const colours: Record<string, string> = {}
      for (const route of routes) {
        orders[route] = await orderAt(page, `${server.origin}${route}`)
        const kind = kinds[route]
        if (kind !== undefined) colours[route] = await shownColour(page, kind)
      }
      return { colours, orders }
    })
  } finally {
    await server.stop()
  }
}

/**
 * Builds the app without `withNave()`, so no check stops it, serves it and reads each route.
 */
export async function plainReading(
  cell: Cell,
  files: AppFiles,
  routes: readonly string[],
): Promise<Served> {
  const app = createUnorderedApp(PLAIN_CONFIG, { nextRoot: await nextRootOf(cell) })
  try {
    writeApp(app, { ...files, 'postcss.config.mjs': CORE_POSTCSS })
    const built = await buildSplit(app, cell)
    if (built.code !== 0) throw new Error(`the build with no check failed: ${both(built)}`)
    return await servedReading(app, routes)
  } finally {
    await app.remove()
  }
}
