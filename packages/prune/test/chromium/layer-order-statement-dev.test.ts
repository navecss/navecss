/**
 * AC-layer-order-statement-11 under `next dev`: a stylesheet of a nested layout, a CSS Module and a
 * Sass module each register Nave's layers in Nave's order on their own, before and after an edit
 * the browser takes without loading the page again. Every verdict is read from the browser's own
 * object model. With the plugin that takes the statement out listed after Nave's, none of the three
 * does.
 */
import type { Page } from 'playwright'

import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { computed, HAS_CHROMIUM, withPage } from '../helpers/chromium.ts'
import { openPage, RETRY_ON_MANIFEST_READ } from '../helpers/dev-error-page.ts'
import { isInNaveOrder, sheetOf, sheetsOf, statementsIn } from '../helpers/layer-order-cssom.ts'
import { PLAIN_CONFIG } from '../helpers/layer-order-next-apps.ts'
import { cssModule, HOST_FILES, sassModule } from '../helpers/layer-order-statement-apps.ts'
import { createNextApp, isBesideNext, SKIP_REASON } from '../helpers/next-app.ts'
import { cells } from '../helpers/next-cells.ts'
import { configOf, installOrderRemover, removedConfig } from '../helpers/order-remover.ts'
import { skipReason } from '../helpers/preconditions.ts'
import { until } from '../helpers/until.ts'

const TIMEOUT = 900_000
const CELLS = cells(['newest'])
const SKIP =
  SKIP_REASON ??
  (HAS_CHROMIUM ? undefined : 'Chromium is not installed') ??
  skipReason(isBesideNext('sass') ? undefined : 'sass is not installed beside next')

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

/**
 * The two CSS Modules, each with its route, its file and its text in a color.
 */
const MODULES = [
  { mark: 'module', route: '/shop/css', file: 'app/shop/css/card.module.css', text: cssModule },
  { mark: 'sass', route: '/shop/sass', file: 'app/shop/sass/card.module.scss', text: sassModule },
] as const

/**
 * The app of `HOST_FILES`, on core's plugin.
 */
function hostApp(isRemoved: boolean): NextApp {
  const app = createNextApp(PLAIN_CONFIG)
  apps.push(app)
  app.linkBesideNext('sass')
  if (isRemoved) installOrderRemover(app)
  app.write({
    ...HOST_FILES,
    'postcss.config.mjs': isRemoved
      ? removedConfig('@navecss/core')
      : configOf(['@navecss/core/postcss']),
  })
  return app
}

/**
 * Whether the page's stylesheet of `mark` settles the order alone, and how many order statements
 * it holds.
 */
async function readingOf(page: Page, mark: string): Promise<{ alone: boolean; count: number }> {
  const sheet = sheetOf(await sheetsOf(page), mark)
  return { alone: isInNaveOrder([sheet]), count: statementsIn(sheet) }
}

interface MarkedWindow {
  readonly document: { readonly documentElement: { readonly dataset: Record<string, string> } }
}

/**
 * Edits a module of the open page, and waits until the page wears its new color.
 */
async function edit(page: Page, app: NextApp, module: (typeof MODULES)[number]): Promise<void> {
  await page.evaluate(() => {
    const { document } = globalThis as unknown as MarkedWindow
    document.documentElement.dataset.load = 'first'
  })
  const write = (): void => app.write({ [module.file]: module.text('rgb(4, 5, 6)') })
  write()
  const isNew = async (): Promise<boolean> =>
    (await computed(page, 'main', 'color')) === 'rgb(4, 5, 6)'
  await until(isNew, `the edit of ${module.file}`, { nudge: write })
  // The premise: the browser took the edit in the page it had, and did not load it again.
  expect(await page.locator('html').getAttribute('data-load')).toBe('first')
}

interface Readings {
  readonly edited: unknown
  readonly layout: unknown
  readonly opened: unknown
}

/**
 * Serves the app under `next dev`, and reads the stylesheets of each module's page as it opens and
 * after an edit.
 */
async function devReadings(cell: Cell, isRemoved: boolean): Promise<Record<string, Readings>> {
  const app = hostApp(isRemoved)
  const server = await app.dev(cell.flags)
  return withPage(async (page) => {
    const readings: Record<string, Readings> = {}
    for (const module of MODULES) {
      await server.get(module.route)
      await openPage(page, `${server.origin}${module.route}`, server.output)
      const layout = await readingOf(page, 'layout')
      const opened = await readingOf(page, module.mark)
      await edit(page, app, module)
      readings[module.mark] = { layout, opened, edited: await readingOf(page, module.mark) }
    }
    return readings
  })
}

/**
 * The readings of a page whose stylesheets all read `each`.
 */
const allOf = (each: unknown): Readings => ({ layout: each, opened: each, edited: each })

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-statement-11: next dev gives each stylesheet the statement${SKIP === undefined ? '' : ` (skipped: ${SKIP})`}`,
  () => {
    for (const cell of CELLS) {
      it(
        `AC-layer-order-statement-11: ${cell.name}: a layout’s stylesheet, a .module.css and a .module.scss each settle the order alone with one statement, and still do after a hot reload`,
        { timeout: TIMEOUT, retry: RETRY_ON_MANIFEST_READ },
        async () => {
          const settled = allOf({ alone: true, count: 1 })
          expect(await devReadings(cell, false)).toEqual({ module: settled, sass: settled })
        },
      )
      it(
        `AC-layer-order-statement-11: ${cell.name}: control: with the statement taken out, none of the three does`,
        { timeout: TIMEOUT, retry: RETRY_ON_MANIFEST_READ },
        async () => {
          const unsettled = allOf({ alone: false, count: 0 })
          expect(await devReadings(cell, true)).toEqual({ module: unsettled, sass: unsettled })
        },
      )
    }

    it(
      'AC-layer-order-statement-11: webpack, newest: an unknown atom in a .module.scss is reported at its own line of the Sass file',
      { timeout: TIMEOUT, retry: RETRY_ON_MANIFEST_READ },
      async () => {
        const app = hostApp(false)
        const text = sassModule('rgb(1, 2, 3)', 'nope')
        app.write({ 'app/shop/sass/card.module.scss': text })
        const line = text.split('\n').findIndex((each) => each.includes('@nave nope')) + 1
        const server = await app.dev(['--webpack'])
        const { status, text: answer } = await server.get('/shop/sass')

        expect(status).toBe(500)
        expect(server.output() + answer).toContain(`card.module.scss:${line}:5`)
      },
    )
  },
)
