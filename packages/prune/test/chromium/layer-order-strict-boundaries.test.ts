/**
 * AC-layer-order-strict-12 on real `next build` runs, read in Chromium: under the opt-in, a
 * stylesheet in a root boundary (`error`, `loading`, `not-found`) stops a build only when it
 * registers one of Nave's layers and no layout above it registers all seven, and Nave's order
 * statement first in the root layout clears that stop, on every cell. A module that registers no
 * layer changes nothing: the build is silent on the good order and stops on the bad one.
 */
import type { Page } from 'playwright'

import { describe, expect, it } from 'vitest'

import type { BoundaryShape, Size } from '../helpers/layer-order-strict-apps.ts'
import type { Split } from '../helpers/layer-order-strict-next.ts'
import type { Cell } from '../helpers/next-cells.ts'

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
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { createUnorderedApp } from '../helpers/unordered-app.ts'

const TIMEOUT = 900_000
const SKIP = SKIP_REASON ?? (HAS_CHROMIUM ? undefined : 'Chromium is not installed')
const suffix = SKIP === undefined ? '' : ` (skipped: ${SKIP})`

const SIZES: readonly Size[] = ['two', 'twelve']
const BOUNDARIES = ['app/error', 'app/loading', 'app/not-found']
const RED = 'rgb(255, 0, 0)'

/**
 * The routes, as the stop text of the other-entry reason lists them, with the entries beside each.
 */
function listedOf(stderr: string): string[] {
  const line = stderr
    .split('\n')
    .find((item) => item.includes('the layer order was not checked on '))
  const list = /App Router routes?: (.*?)\. Each entry beside/u.exec(line ?? '')?.[1]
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
 * The app under `withNave()` with the opt-in (or the written default, for the default control),
 * and what its build printed.
 */
async function guarded(
  cell: Cell,
  files: Record<string, string>,
  shape: 'default' | 'opt-in',
): Promise<Split> {
  const app = createUnorderedApp(configOf(shape), { nextRoot: await nextRootOf(cell) })
  try {
    app.write(files)
    return await buildSplit(app, cell)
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
  const app = createUnorderedApp(PLAIN_CONFIG, { nextRoot: await nextRootOf(cell) })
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
        const missing = await settledColor(page, 'b-not-found')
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
 * A list names every route, each with the three root boundaries beside it.
 */
function expectListed(listed: readonly string[], routes: readonly string[], run: Split): void {
  const names = listed.map((entry) => entry.split(' (', 1)[0]!)
  expect(areSameItems(names, routes), both(run)).toBe(true)
  for (const entry of listed) {
    const entries = /\((.*)\)$/u.exec(entry)?.[1]?.split(', ') ?? []
    expect(areSameItems(entries, BOUNDARIES), entry).toBe(true)
  }
}

/**
 * One other-entry stop lists every route with its root entries, and no inversion text is printed.
 */
function expectOneStop(run: Split, routes: readonly string[]): void {
  expect(run.code, both(run)).not.toBe(0)
  const listed = listedOf(run.stderr)
  expectListed(listed, routes, run)
  expect(linesHolding(run.stderr, nextOtherEntryStop(listed)), both(run)).toBe(1)
  expect(stopCount(run.stderr), both(run)).toBe(1)
  expect(invertedRoutesOf(run.stderr)).toEqual([])
}

/**
 * The build exits 0 and prints nothing from the check.
 */
function expectSilent(run: Split): void {
  expect(run.code, both(run)).toBe(0)
  expect(orderLines(run.stdout), both(run)).toEqual([])
  expect(orderLines(run.stderr), both(run)).toEqual([])
}

/**
 * The build stops with an inversion text for each route and no
 * other-entry text.
 */
function expectInversions(run: Split, routes: readonly string[]): void {
  expect(run.code, both(run)).not.toBe(0)
  expect(areSameItems(invertedRoutesOf(run.stderr), routes), both(run)).toBe(true)
  expect(run.stderr).not.toContain('the layer order was not checked')
  expect(stopCount(run.stderr), both(run)).toBe(routes.length)
}

/**
 * The rows of one app size on one cell.
 */
function defineSize(cell: Cell, size: Size): void {
  const routes = routesOfSize(size)
  const build = (shape: BoundaryShape, option: 'default' | 'opt-in' = 'opt-in'): Promise<Split> =>
    guarded(cell, boundaryApp(shape, size), option)
  const where = `${cell.name}: ${size} routes`

  it(
    `AC-layer-order-strict-12: ${where}: modules that register no layer, the good order: exits 0 and prints nothing`,
    async () => {
      expect.hasAssertions()
      expectSilent(await build('quiet-good'))
    },
    TIMEOUT,
  )

  it(
    `AC-layer-order-strict-12: ${where}: modules that register no layer, the bad order: an inversion text for each route and no other-entry text`,
    async () => {
      expect.hasAssertions()
      expectInversions(await build('quiet-bad'), routes)
    },
    TIMEOUT,
  )

  it(
    `AC-layer-order-strict-12: ${where}: modules that register components.consumer under a root layout with no Nave stylesheet: one other-entry stop lists every route with its root entries`,
    async () => {
      expect.hasAssertions()
      expectOneStop(await build('registering'), routes)
    },
    TIMEOUT,
  )

  it(
    `AC-layer-order-strict-12: ${where}, default control: the same app exits 0 with one warning listing the same routes and entries`,
    async () => {
      const run = await build('registering', 'default')
      expect(run.code, both(run)).toBe(0)
      const listed = listedOf(run.stderr)
      expectListed(listed, routes, run)
      expect(linesHolding(run.stderr, nextOtherEntry(listed)), both(run)).toBe(1)
      expect(textLines(run.stderr), both(run)).toHaveLength(1)
    },
    TIMEOUT,
  )

  it(
    `AC-layer-order-strict-12: ${where}: Nave's layers first in the root layout clears the stop, every route holds in Chromium and each boundary computes its declared value`,
    async () => {
      expectSilent(await build('fixed'))
      const chromium = await measured(cell, boundaryApp('fixed', size), routes)
      for (const route of routes) {
        expect(chromium.verdicts[route], `${route} in Chromium`).toBe('holds')
      }
      expect(chromium.boundaries, 'the boundaries in Chromium').toEqual({
        error: RED,
        loading: RED,
        missing: RED,
      })
    },
    TIMEOUT,
  )
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-strict-12: a stylesheet in a root boundary stops a build only when it registers one of Nave's layers no layout above registers first${suffix}`,
  () => {
    for (const cell of cells()) {
      for (const size of SIZES) defineSize(cell, size)
    }
  },
)
