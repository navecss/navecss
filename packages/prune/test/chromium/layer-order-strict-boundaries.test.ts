/* eslint-disable no-console -- the row records what each cell measured in the test output */
/**
 * AC-layer-order-strict-12 on real `next build` runs, read in Chromium: under the opt-in, a
 * stylesheet in a root boundary (`error`, `loading`, `not-found`) stops every build of the app,
 * inverted or not, and each of the two moves that take the stylesheet out of the boundary clears
 * the stop, on every cell. Move 1 keeps the CSS Module imported in the boundary and imports the
 * same modules in the root layout too, after Nave's layers; move 2 gives the boundaries no
 * stylesheet of their own.
 */
import type { Page } from 'playwright'

import { describe, expect, it } from 'vitest'

import type { Order, Size } from '../helpers/layer-order-strict-apps.ts'
import type { Split } from '../helpers/layer-order-strict-next.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { routeManifests } from '../../src/layer-order-manifests.ts'
import { nextOtherEntryStop } from '../../src/layer-order-stops.ts'
import { nextOtherEntry } from '../../src/layer-order-texts.ts'
import { computed, HAS_CHROMIUM, withPage } from '../helpers/chromium.ts'
import { CORE_POSTCSS, PLAIN_CONFIG } from '../helpers/layer-order-next-apps.ts'
import { verdictOf } from '../helpers/layer-order-probes.ts'
import {
  boundaryApp,
  renderingRoutes,
  requestOf,
  routesOfSize,
} from '../helpers/layer-order-strict-apps.ts'
import {
  both,
  buildSplit,
  configOf,
  linesHolding,
  orderLines,
  stopCount,
  textLines,
} from '../helpers/layer-order-strict-next.ts'
import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'

const TIMEOUT = 900_000
const SKIP = SKIP_REASON ?? (HAS_CHROMIUM ? undefined : 'Chromium is not installed')
const suffix = SKIP === undefined ? '' : ` (skipped: ${SKIP})`

const SIZES: readonly Size[] = ['two', 'twelve']
const ORDERS: readonly Order[] = ['bad', 'good']
const BOUNDARIES = ['app/error', 'app/loading', 'app/not-found']
const RED = 'rgb(255, 0, 0)'

/**
 * The routes, as the stop text of the other-entry reason lists them, with the entries beside each.
 */
function listedOf(stderr: string): string[] {
  const line = stderr
    .split('\n')
    .find((item) => item.includes('the layer order was not checked on '))
  const list = /App Router routes?: (.*?)\. Each has/u.exec(line ?? '')?.[1]
  return list === undefined ? [] : list.split(/, (?=\/)/u)
}

/**
 * The routes the inversion texts of a build name.
 */
function invertedRoutesOf(stderr: string): string[] {
  return stderr
    .matchAll(/the layers on route (\S+) are out of Nave's order/gu)
    .map((match) => match[1]!)
    .toArray()
}

/**
 * Whether two lists hold the same items, in any order.
 */
function areSameItems(left: readonly string[], right: readonly string[]): boolean {
  return (
    JSON.stringify(left.toSorted((a, b) => a.localeCompare(b))) ===
    JSON.stringify(right.toSorted((a, b) => a.localeCompare(b)))
  )
}

/**
 * The guarded build: the app under `withNave()` with the opt-in (or the written default, for the
 * default control), and what it printed, with the manifests of the routes read before the app goes.
 */
async function guarded(
  cell: Cell,
  files: Record<string, string>,
  shape: 'default' | 'opt-in',
): Promise<{ othersByRoute: Record<string, readonly string[]>; run: Split }> {
  const app = createNextApp(configOf(shape), { nextRoot: await nextRootOf(cell) })
  try {
    app.write(files)
    const run = await buildSplit(app, cell)
    const othersByRoute: Record<string, readonly string[]> = {}
    for (const route of routeManifests(app.dir, '.next')) {
      othersByRoute[route.route] = route.others.map((entry) => entry.entry)
    }
    return { run, othersByRoute }
  } finally {
    await app.remove()
  }
}

/**
 * The computed `color` of a boundary's element once its stylesheet applied, read for a short while.
 */
async function settledColor(page: Page, id: string): Promise<string> {
  await page.waitForSelector(`#${id}`, { timeout: 30_000 })
  let color = ''
  for (let attempt = 0; attempt < 30; attempt += 1) {
    color = await computed(page, `#${id}`, 'color')
    if (color === RED) return color
    await page.waitForTimeout(100)
  }
  return color
}

interface Measured {
  readonly boundaries: { error: string; loading: string; missing: string }
  readonly verdicts: Record<string, 'holds' | 'inverted' | undefined>
}

/**
 * The same app without `withNave()`, served: each route's verdict in Chromium, and what each
 * boundary computes when it is rendered (`not-found` by an unknown path, `error` by a page that
 * throws, `loading` by a page that stays suspended).
 */
async function measured(
  cell: Cell,
  files: Record<string, string>,
  routes: readonly string[],
): Promise<Measured> {
  const app = createNextApp(PLAIN_CONFIG, { nextRoot: await nextRootOf(cell) })
  try {
    app.write({ ...files, ...renderingRoutes(), 'postcss.config.mjs': CORE_POSTCSS })
    const built = await buildSplit(app, cell)
    expect(built.code, both(built)).toBe(0)
    const server = await app.start()
    try {
      // The server binds its port a moment after it starts: the first request waits for it.
      await server.get('/')
      return await withPage(async (page) => {
        const verdicts: Measured['verdicts'] = {}
        for (const route of routes) {
          await page.goto(`${server.origin}${requestOf(route)}`)
          verdicts[route] = verdictOf({
            overrides: await computed(page, '#probe-o', 'display'),
            consumer: await computed(page, '#probe-c', 'display'),
          })
        }
        await page.goto(`${server.origin}/nope`)
        const missing = await settledColor(page, 'b-missing')
        await page.goto(`${server.origin}/boom`)
        const error = await settledColor(page, 'b-error')
        await page.goto(`${server.origin}/slow`, { waitUntil: 'commit' })
        const loading = await settledColor(page, 'b-loading')
        return { boundaries: { error, loading, missing }, verdicts }
      })
    } finally {
      await server.stop()
    }
  } finally {
    await app.remove()
  }
}

/**
 * The routes of the as-written app, under the opt-in: one other-entry stop lists every route with
 * its root entries, and no inversion text is printed.
 */
function expectOneStop(run: Split, routes: readonly string[]): void {
  expect(run.code, both(run)).not.toBe(0)
  const listed = listedOf(run.stderr)
  const names = listed.map((entry) => entry.split(' (', 1)[0]!)
  expect(areSameItems(names, routes), both(run)).toBe(true)
  // The entries beside each route are the three boundaries, in the order the bundler lists them.
  for (const entry of listed) {
    const entries = /\((.*)\)$/u.exec(entry)?.[1]?.split(', ') ?? []
    expect(areSameItems(entries, BOUNDARIES), entry).toBe(true)
  }
  expect(linesHolding(run.stderr, nextOtherEntryStop(listed)), both(run)).toBe(1)
  expect(stopCount(run.stderr), both(run)).toBe(1)
  expect(invertedRoutesOf(run.stderr)).toEqual([])
}

/**
 * A move on the good order: the build exits 0 and prints nothing from the check.
 */
function expectSilent(run: Split): void {
  expect(run.code, both(run)).toBe(0)
  expect(orderLines(run.stdout), both(run)).toEqual([])
  expect(orderLines(run.stderr), both(run)).toEqual([])
}

/**
 * A move on the bad order: the build stops with an inversion text for each route and no
 * other-entry text.
 */
function expectInversions(run: Split, routes: readonly string[]): void {
  expect(run.code, both(run)).not.toBe(0)
  expect(areSameItems(invertedRoutesOf(run.stderr), routes), both(run)).toBe(true)
  expect(run.stderr).not.toContain('the layer order was not checked')
  expect(stopCount(run.stderr), both(run)).toBe(routes.length)
}

/**
 * One move on one order: the stop clears, each route's verdict equals Chromium's and each boundary
 * computes its declared value.
 */
async function expectMove(
  cell: Cell,
  size: Size,
  order: Order,
  move: 'move-1' | 'move-2',
): Promise<void> {
  const routes = routesOfSize(size)
  const files = boundaryApp(order, size, move)
  const { othersByRoute, run } = await guarded(cell, files, 'opt-in')
  const chromium = await measured(cell, files, routes)
  const kinds: string[] = []
  if (run.stderr.includes('the layer order was not checked')) kinds.push('other-entry')
  if (invertedRoutesOf(run.stderr).length > 0) kinds.push('inversion')
  console.info(
    `AC-layer-order-strict-12 ${cell.name} ${size} ${order} ${move}: exit ${run.code}${run.signal === null ? '' : ` (${run.signal})`}, stop texts [${kinds.join(', ')}], stop line ${stopCount(run.stderr) ?? 'none'}, Chromium verdicts ${JSON.stringify(chromium.verdicts)}, boundaries ${JSON.stringify(chromium.boundaries)}, manifest entries listing files the chain does not: ${JSON.stringify(othersByRoute)}`,
  )
  // The browser: each route as the order makes it, and each boundary its own value.
  for (const route of routes) {
    expect(chromium.verdicts[route], `${route} in Chromium`).toBe(
      order === 'good' ? 'holds' : 'inverted',
    )
  }
  expect(chromium.boundaries, 'the boundaries in Chromium').toEqual({
    error: RED,
    loading: RED,
    missing: RED,
  })
  // The check: every route's manifest entry for a boundary lists only files the root layout
  // lists, or none.
  for (const route of routes) {
    expect(othersByRoute[route], `${route}: entries beyond the layouts and page`).toEqual([])
  }
  const verdict: Record<Order, (result: Split, names: readonly string[]) => void> = {
    bad: expectInversions,
    good: expectSilent,
  }
  verdict[order](run, routes)
}

const MOVES = ['move-1', 'move-2'] as const
const MOVE_TITLES = {
  'move-1': 'move 1 (the CSS Module stays in the boundary and the root layout imports it too)',
  'move-2': 'move 2 (the boundaries import no stylesheet)',
}

/**
 * The rows of one app size on one cell.
 */
function defineSize(cell: Cell, size: Size): void {
  const routes = routesOfSize(size)
  const where = `${cell.name}: ${size} routes`

  it(
    `AC-layer-order-strict-12: ${where}, default control: the as-written app exits 0 with the one other-entry warning`,
    async () => {
      const { run } = await guarded(cell, boundaryApp('bad', size, 'written'), 'default')
      expect(run.code, both(run)).toBe(0)
      const listed = listedOf(run.stderr)
      expect(listed.length, both(run)).toBe(routes.length)
      expect(linesHolding(run.stderr, nextOtherEntry(listed)), both(run)).toBe(1)
      expect(textLines(run.stderr), both(run)).toHaveLength(1)
    },
    TIMEOUT,
  )

  for (const order of ORDERS) {
    it(
      `AC-layer-order-strict-12: ${where}, the ${order} order, as written: one other-entry stop lists every route with its root entries, no inversion text`,
      async () => {
        expect.hasAssertions()
        const { run } = await guarded(cell, boundaryApp(order, size, 'written'), 'opt-in')
        expectOneStop(run, routes)
      },
      TIMEOUT,
    )
  }

  it(
    `AC-layer-order-strict-12: ${where}: residual: the good order as written stops although every route computes holds in Chromium, the stated cost of stopping on a root boundary stylesheet`,
    async () => {
      const result = await measured(cell, boundaryApp('good', size, 'written'), routes)
      console.info(
        `AC-layer-order-strict-12 ${cell.name} ${size} good, as written: Chromium ${JSON.stringify(result.verdicts)}`,
      )
      for (const route of routes) expect(result.verdicts[route], route).toBe('holds')
    },
    TIMEOUT,
  )

  for (const move of MOVES) {
    for (const order of ORDERS) {
      it(
        `AC-layer-order-strict-12: ${where}, the ${order} order, ${MOVE_TITLES[move]}: the stop clears, each route's verdict equals Chromium's and each boundary computes its declared value`,
        async () => {
          expect.hasAssertions()
          await expectMove(cell, size, order, move)
        },
        TIMEOUT,
      )
    }
  }
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-strict-12: a stylesheet in a root boundary stops every build under the opt-in, and each move clears it${suffix}`,
  () => {
    for (const cell of cells()) {
      for (const size of SIZES) defineSize(cell, size)
    }
  },
)
