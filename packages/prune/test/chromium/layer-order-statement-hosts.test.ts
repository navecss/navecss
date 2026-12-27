/**
 * AC-layer-order-statement-11 after `next build`: a Sass module registers Nave's layers in Nave's
 * order on its own, and a Pages Router app whose `_app` imports a component's stylesheet ahead of
 * Nave's holds the order on a direct load, on a page that was not found and after a client
 * navigation, with no inline order statement. Every verdict is read from the browser's own object
 * model. With the plugin that takes the statement out listed after Nave's, none of it does.
 */
import { afterEach, describe, expect, it } from 'vitest'

import type { Verdict } from '../helpers/layer-order-probes.ts'
import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { HAS_CHROMIUM, withPage } from '../helpers/chromium.ts'
import {
  isInNaveOrder,
  layersOf,
  sheetOf,
  sheetsOf,
  statementsIn,
} from '../helpers/layer-order-cssom.ts'
import { PLAIN_CONFIG } from '../helpers/layer-order-next-apps.ts'
import { HOST_FILES, PAGES_ROUTER_FILES } from '../helpers/layer-order-statement-apps.ts'
import { createNextApp, isBesideNext, SKIP_REASON } from '../helpers/next-app.ts'
import { cells } from '../helpers/next-cells.ts'
import { configOf, installOrderRemover, removedConfig } from '../helpers/order-remover.ts'
import { skipReason } from '../helpers/preconditions.ts'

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

interface MarkedWindow {
  readonly document: { readonly documentElement: { readonly dataset: Record<string, string> } }
}

/**
 * Builds an app of `files` on core's plugin with the cell's bundler, and serves it.
 */
async function served(
  cell: Cell,
  files: Readonly<Record<string, string>>,
  isRemoved: boolean,
): Promise<string> {
  const app = createNextApp(PLAIN_CONFIG)
  apps.push(app)
  app.linkBesideNext('sass')
  if (isRemoved) installOrderRemover(app)
  // An app of the Pages Router has no `app` directory.
  if ('pages/_app.jsx' in files) app.delete('app')
  app.write({
    ...files,
    'postcss.config.mjs': isRemoved
      ? removedConfig('@navecss/core')
      : configOf(['@navecss/core/postcss']),
  })
  const run = await app.next(['build', ...cell.flags])
  expect(run.code, run.output).toBe(0)
  const server = await app.start()
  await server.get('/')
  return server.origin
}

/**
 * What the layers a page registered amount to: Nave's order, or a consumer's layer ahead of the
 * atoms.
 */
function verdictOf(layers: readonly string[], isHeld: boolean): Verdict | 'mixed' {
  if (isHeld) return 'holds'
  return layers.indexOf('components.consumer') < layers.indexOf('atomic') ? 'inverted' : 'mixed'
}

/**
 * The verdict of the Pages Router app on a direct load, on a page that was not found and after a
 * client navigation.
 */
function pagesVerdicts(origin: string): Promise<Record<string, Verdict | 'mixed'>> {
  return withPage(async (page) => {
    const read = async (id: string): Promise<Verdict | 'mixed'> => {
      await page.waitForSelector(`#page-${id}`)
      const sheets = await sheetsOf(page)
      return verdictOf(layersOf(sheets), isInNaveOrder(sheets))
    }
    const missing = await page.goto(`${origin}/gone`)
    expect(missing?.status()).toBe(404)
    const notFound = await read('404')
    await page.goto(`${origin}/a`)
    const direct = await read('a')
    await page.evaluate(() => {
      const { document } = globalThis as unknown as MarkedWindow
      document.documentElement.dataset.load = 'first'
    })
    await page.click('#to-b')
    const navigated = await read('b')
    // The premise: the navigation was made in the page it had, which was not loaded again.
    expect(await page.locator('html').getAttribute('data-load')).toBe('first')
    return { direct, notFound, navigated }
  })
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-statement-11: next build gives Sass and the Pages Router the statement${SKIP === undefined ? '' : ` (skipped: ${SKIP})`}`,
  () => {
    for (const cell of CELLS) {
      it.each([
        ['a .module.scss settles the order alone with one statement', false],
        ['control: with the statement taken out, the .module.scss does not', true],
      ])(
        `AC-layer-order-statement-11: ${cell.name}: %s`,
        async (_title, isRemoved) => {
          const origin = await served(cell, HOST_FILES, isRemoved)
          await withPage(async (page) => {
            await page.goto(`${origin}/shop/sass`)
            const sheet = sheetOf(await sheetsOf(page), 'sass')

            expect(isInNaveOrder([sheet])).toBe(!isRemoved)
            expect(statementsIn(sheet)).toBe(isRemoved ? 0 : 1)
          })
        },
        TIMEOUT,
      )

      it.each([
        ['holds', 'HOLDS', false],
        ['inverted', 'control: with the statement taken out, INVERTED', true],
      ] as const)(
        `AC-layer-order-statement-11: ${cell.name}: a Pages Router app is %s in all three places (%s)`,
        async (verdict, _title, isRemoved) => {
          const origin = await served(cell, PAGES_ROUTER_FILES, isRemoved)

          expect(await pagesVerdicts(origin)).toEqual({
            direct: verdict,
            notFound: verdict,
            navigated: verdict,
          })
        },
        TIMEOUT,
      )
    }
  },
)
