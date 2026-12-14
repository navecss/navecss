/**
 * On a Vite page, a stylesheet the browser may not apply cannot hide an inversion
 * (AC-layer-order-guard-48, the Vite half). The entry registers `components.consumer` before Nave's
 * layers; one element ahead of it in `<head>` holds Nave's order statement under a condition, or
 * where the browser may not apply it at all. On screen each page is inverted, and each build fails.
 */
import type { Browser } from 'playwright'

import { afterAll, describe, expect, it } from 'vitest'

import type { Combo, PageApp, PageBuild } from '../../helpers/layer-order-vite.ts'

import { layersStatement } from '../../helpers/astro-readme.ts'
import { entriesOfPage, fAlwaysPresent, feed } from '../../helpers/layer-order-feeders.ts'
import { startBrowser, verdictOf } from '../../helpers/layer-order-vite-browser.ts'
import { conditionPage } from '../../helpers/layer-order-vite-pages.ts'
import {
  buildPage,
  buildPageCli,
  builtOnce,
  comboName,
  entryCss,
  MINIFIED,
  orderFailures,
  orderWarnings,
} from '../../helpers/layer-order-vite.ts'

const browser: Browser = await startBrowser()

afterAll(async () => {
  await browser.close()
})

/**
 * The extra element of each row, ahead of Vite's own stylesheet link.
 */
const EXTRA: Readonly<Record<string, string>> = {
  i: '<link rel="stylesheet" href="/layers.css" media="print">',
  j: '<link rel="stylesheet" href="/layers.css" disabled>',
  k: '<link rel="preload" as="style" href="/layers.css">',
  l: '<link rel="stylesheet" type="text/plain" href="/layers.css">',
  m: `<style media="print">${layersStatement()}</style>`,
}

const ROWS = Object.keys(EXTRA)

const PAGES: Readonly<Record<string, () => PageApp>> = {
  ...Object.fromEntries(ROWS.map((row) => [row, () => conditionPage(EXTRA[row]!)])),
  ...Object.fromEntries(ROWS.map((row) => [`${row}Fixed`, () => conditionPage(EXTRA[row]!, true)])),
}

const built = (name: string, combo: Combo): Promise<PageBuild> =>
  builtOnce(`${name} ${comboName(combo)} conditions`, () => buildPage(PAGES[name]!(), combo))

const builtCli = (name: string, combo: Combo): Promise<PageBuild> =>
  builtOnce(`${name} ${comboName(combo)} conditions cli`, () => buildPageCli(PAGES[name]!(), combo))

describe.each(MINIFIED)(
  'AC-layer-order-guard-48 (Vite pages): a stylesheet the browser may not apply cannot hide an inversion ($vite, $transformer)',
  (combo) => {
    it.each(ROWS)(
      'row %s fails the build through the vite build command, naming the page, components.consumer and the entry’s stylesheet, with no condition clause',
      async (row) => {
        const build = await builtCli(row, combo)
        const [message] = orderFailures(build)

        expect(build.failed).toBe(true)
        expect(message).toContain('index.html')
        expect(message).toContain('@layer components.consumer')
        expect(message).toContain(entryCss(await built(row, combo)).name)
        expect(message).not.toContain('It is registered under')
      },
    )

    it.each(ROWS)('row %s computes INVERTED on screen in Chromium', async (row) => {
      expect(
        await verdictOf(browser, await built(row, combo), PAGES[row]!(), { media: 'screen' }),
      ).toBe('INVERTED')
    })

    it.each(ROWS)(
      'control: row %s’s emitted HTML holds the extra element ahead of Vite’s own stylesheet link',
      async (row) => {
        const build = await built(row, combo)
        const html = build.files['index.html']!
        const at = html.indexOf(EXTRA[row]!.slice(0, EXTRA[row]!.indexOf('>') + 1))

        expect(at).toBeGreaterThan(-1)
        expect(at).toBeLessThan(html.indexOf('<link rel="stylesheet" crossorigin'))
      },
    )

    it.each(ROWS)(
      'control: row %s with the layers entry imported first builds green, prints nothing from the check, and computes HOLDS',
      async (row) => {
        const name = `${row}Fixed`
        const build = await builtCli(name, combo)

        expect(build.failed, build.error).toBe(false)
        expect(orderWarnings(build)).toEqual([])
        expect(build.warnings.join('\n')).not.toContain('nave: the layer')
        expect(
          await verdictOf(browser, await built(name, combo), PAGES[name]!(), { media: 'screen' }),
        ).toBe('HOLDS')
      },
    )

    it('control: row i under print emulation computes HOLDS, so the build fails a page that holds in one world', async () => {
      expect(
        await verdictOf(browser, await built('i', combo), PAGES.i!(), { media: 'print' }),
      ).toBe('HOLDS')
    })

    it.each(['j', 'k', 'l'])(
      'row %s: the feeder passes the element as possibly absent, and F-always-present passes the page',
      async (row) => {
        const build = await built(row, combo)
        const [first] = entriesOfPage(build, PAGES[row]!())

        expect(first).toMatchObject({ stylesheet: '/layers.css', possiblyAbsent: true })
        expect(first).not.toHaveProperty('conditions')
        expect(feed(fAlwaysPresent, build, PAGES[row]!()).errors).toEqual([])
      },
    )
  },
)
