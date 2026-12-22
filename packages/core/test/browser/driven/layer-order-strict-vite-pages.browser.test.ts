/**
 * Real `vite build` runs of the pages of the layer order criteria under
 * `navePlugin({ uncheckedLayerOrder: 'error' })`: AC-layer-order-strict-19 (each page the build
 * cannot check fails, naming the page once, and the fix the text names clears it, as Chromium
 * computes it) and AC-layer-order-strict-14 (an inversion fails with the same lines and exit
 * status under both values). Each build is the `vite build` command of the combination's Vite from
 * a config file, the plugin the built package.
 */
/* eslint-disable vitest/no-conditional-expect -- each row asserts a verdict that differs by row on purpose */
import type { Browser } from 'playwright'

import { afterAll, describe, expect, it } from 'vitest'

import type { Combo, PageApp, PageBuild } from '../../helpers/layer-order-vite.ts'

import {
  viteInversion,
  viteSomeLayers,
  viteSomeLayersError,
  viteUnreadable,
  viteUnreadableError,
} from '../../../src/vite-layer-order-messages.ts'
import {
  type CliRun,
  countIn,
  orderLinesOf,
  runCli,
} from '../../helpers/layer-order-strict-vite-cli.ts'
import { startBrowser, verdictOf } from '../../helpers/layer-order-vite-browser.ts'
import * as pages from '../../helpers/layer-order-vite-pages.ts'
import {
  bad,
  EXTERNAL,
  EXTERNAL_B,
  fi,
  inlineLate,
  inlineStatement,
  jsfirstWith,
  somePages,
} from '../../helpers/layer-order-vite-pages.ts'
import { builtOnce, comboName, COMBOS, MINIFIED } from '../../helpers/layer-order-vite.ts'

const browser: Browser = await startBrowser()

afterAll(async () => {
  await browser.close()
})

const OPT_IN = "{ uncheckedLayerOrder: 'error' }"
const WRITTEN = "{ uncheckedLayerOrder: 'warn' }"
const PAGE = 'index.html'
const STOPS = 'the build fails because'

const link = (href: string): string => `<link rel="stylesheet" href="${href}">`

/**
 * The page with Nave's layers imported first in its entry module.
 */
function layersFirst(app: PageApp): PageApp {
  return {
    ...app,
    files: {
      ...app.files,
      'src/main.ts': `import '@navecss/core/layers'\n${app.files['src/main.ts']!}`,
    },
  }
}

/**
 * The page whose consumer stylesheet also sets the second probe, so the browser's verdict reads
 * both layers (the page of the row sets only the first).
 */
function withBothProbes(app: PageApp): PageApp {
  return { ...app, files: { ...app.files, 'src/consumer.css': pages.COMPONENTS_CSS } }
}

interface Row {
  readonly name: string
  readonly app: () => PageApp
  readonly fixed: () => PageApp
  /**
   * The stop the opt-in prints, and the warning the default prints, for the same slots.
   */
  readonly stop: string
  readonly warning: string
  /**
   * What the fixed page's browser check waits for, when it is read.
   */
  readonly browser?: Parameters<typeof verdictOf>[3]
}

const unreadable = (url: string): Pick<Row, 'stop' | 'warning'> => ({
  stop: viteUnreadableError({ page: PAGE, url }),
  warning: viteUnreadable({ page: PAGE, url }),
})
const some = (): Pick<Row, 'stop' | 'warning'> => ({
  stop: viteSomeLayersError({ entry: 'src/main.ts', page: PAGE }),
  warning: viteSomeLayers({ entry: 'src/main.ts', page: PAGE }),
})

/**
 * AC-12's pages c, f, i and k and row j's `fi`, and AC-46's pages a, e and f, each with its fix.
 */
const ROWS: readonly Row[] = [
  {
    name: 'AC-12 row c',
    app: () => jsfirstWith(link(EXTERNAL)),
    fixed: () => jsfirstWith(`${inlineStatement()}${link(EXTERNAL)}`),
    browser: {},
    ...unreadable(EXTERNAL),
  },
  {
    name: 'AC-12 row f',
    app: () => jsfirstWith(`<style>@import url('${EXTERNAL}');</style>`),
    fixed: () => jsfirstWith(`${inlineStatement()}<style>@import url('${EXTERNAL}');</style>`),
    browser: {},
    ...unreadable(EXTERNAL),
  },
  {
    name: 'AC-12 row i',
    app: () => jsfirstWith(`${link(EXTERNAL)}${link(EXTERNAL_B)}`),
    fixed: () => jsfirstWith(`${inlineStatement()}${link(EXTERNAL)}${link(EXTERNAL_B)}`),
    browser: {},
    ...unreadable(EXTERNAL),
  },
  {
    name: 'AC-12 row j',
    app: () => fi(),
    fixed: () => fi(inlineStatement()),
    browser: {},
    ...unreadable(EXTERNAL),
  },
  {
    name: 'AC-12 row k',
    app: () => jsfirstWith(link('/missing.css')),
    fixed: () => jsfirstWith(`${inlineStatement()}${link('/missing.css')}`),
    browser: {},
    ...unreadable('/missing.css'),
  },
  {
    name: 'AC-46 row a',
    app: () => somePages.a(),
    fixed: () => layersFirst(withBothProbes(somePages.a())),
    browser: { isLazy: true },
    ...some(),
  },
  {
    name: 'AC-46 row e',
    app: () => somePages.e(),
    fixed: () => layersFirst(somePages.e()),
    ...some(),
  },
  {
    name: 'AC-46 row f',
    app: () => somePages.f(),
    fixed: () => layersFirst(withBothProbes(somePages.f())),
    browser: { isLazy: true, media: 'screen' },
    ...some(),
  },
]

const cached = (key: string, combo: Combo, make: () => Promise<CliRun>): Promise<CliRun> =>
  builtOnce(
    `${key} ${comboName(combo)}`,
    make as unknown as () => Promise<PageBuild>,
  ) as unknown as Promise<CliRun>

/**
 * The run as the page's browser check reads a build: the bundle the plugin's check saw.
 */
const asBuild = (run: CliRun): PageBuild => ({
  failed: run.code !== 0,
  error: run.stderr,
  warnings: [run.output],
  files: run.bundle,
  root: run.root,
})

describe.each(COMBOS)(
  'AC-layer-order-strict-19: under the opt-in, vite build fails on each page it cannot check ($vite, $transformer, cssMinify $cssMinify)',
  (combo) => {
    it.each(ROWS)(
      'AC-layer-order-strict-19: $name fails once, with its own stop text and no warning',
      async (row) => {
        const run = await cached(`opt-in ${row.name}`, combo, () =>
          runCli(row.app(), combo, { plugin: OPT_IN }),
        )

        expect(run.code).not.toBe(0)
        expect(countIn(run.stderr, row.stop)).toBe(1)
        expect(countIn(run.output, STOPS)).toBe(1)
        expect(run.output).not.toContain(row.warning)
        expect(orderLinesOf(run.stdout)).toEqual([])
      },
    )

    it.each(ROWS)(
      'AC-layer-order-strict-19: default control, $name passes with its one warning',
      async (row) => {
        const run = await cached(`written ${row.name}`, combo, () =>
          runCli(row.app(), combo, { plugin: WRITTEN }),
        )

        expect(run.code).toBe(0)
        expect(countIn(run.output, row.warning)).toBe(1)
        expect(run.output).not.toContain('uncheckedLayerOrder')
      },
    )

    it.each(ROWS)(
      'AC-layer-order-strict-19: remedy control, $name with its fix passes under the opt-in, prints nothing, and holds',
      async (row) => {
        const run = await cached(`fixed ${row.name}`, combo, () =>
          runCli(row.fixed(), combo, { plugin: OPT_IN }),
        )

        expect(run.code, run.output).toBe(0)
        expect(orderLinesOf(run.output)).toEqual([])
        if (row.browser !== undefined) {
          expect(await verdictOf(browser, asBuild(run), row.fixed(), row.browser)).toBe('HOLDS')
        }
      },
    )
  },
)

describe.each(COMBOS)(
  'AC-layer-order-strict-19: one build holding two pages fails once with both texts ($vite, $transformer, cssMinify $cssMinify)',
  (combo) => {
    it('AC-layer-order-strict-19: row c’s page and row a’s page, in one build, fail once; the one error holds both texts, each page once', async () => {
      const c = jsfirstWith(link(EXTERNAL))
      const a = somePages.a()
      const app: PageApp = {
        files: {
          ...c.files,
          ...a.files,
          'second.html': c.files['index.html']!.replace('/src/main.ts', '/src/second.ts'),
          'src/second.ts': c.files['src/main.ts']!,
        },
        external: { ...a.external, ...c.external },
      }
      const run = await runCli(app, combo, {
        plugin: OPT_IN,
        build: "rolldownOptions: { input: ['index.html', 'second.html'] }",
      })

      expect(run.code).not.toBe(0)
      expect(countIn(run.output, STOPS)).toBe(2)
      expect(countIn(run.stderr, viteUnreadableError({ page: 'second.html', url: EXTERNAL }))).toBe(
        1,
      )
      expect(countIn(run.stderr, viteSomeLayersError({ entry: 'src/main.ts', page: PAGE }))).toBe(1)
    })
  },
)

const INVERTED: readonly (readonly [string, () => PageApp])[] = [
  ['AC-09 bad', () => bad()],
  ['AC-10 inline-late', () => inlineLate()],
  ['AC-12 row b', () => jsfirstWith(link('/reg.css'))],
  ['AC-12 row d', () => jsfirstWith(link('/src/extra.css'))],
  ['AC-12 row e', () => jsfirstWith("<style>@import url('/reg.css');</style>")],
]

describe.each(MINIFIED)(
  'AC-layer-order-strict-14: an inversion fails with the same lines and exit status under both values ($vite, $transformer)',
  (combo) => {
    it.each(INVERTED)('AC-layer-order-strict-14: %s', async (name, make) => {
      const written = await cached(`14 written ${name}`, combo, () =>
        runCli(make(), combo, { plugin: WRITTEN }),
      )
      const optedIn = await cached(`14 opt-in ${name}`, combo, () =>
        runCli(make(), combo, { plugin: OPT_IN }),
      )

      expect(written.code).not.toBe(0)
      expect(optedIn.code).toBe(written.code)
      expect(orderLinesOf(optedIn.stdout)).toEqual(orderLinesOf(written.stdout))
      expect(orderLinesOf(optedIn.stderr)).toEqual(orderLinesOf(written.stderr))
      expect(countIn(optedIn.stderr, "are out of Nave's order")).toBe(1)
      expect(optedIn.output).not.toContain('uncheckedLayerOrder')
    })

    it('AC-layer-order-strict-14: the inversion text is viteInversion’s, from the page the check read', async () => {
      const run = await cached('14 text', combo, () => runCli(bad(), combo, { plugin: OPT_IN }))
      const [line] = orderLinesOf(run.stderr)

      expect(line).toContain(
        viteInversion({
          conditions: [],
          entry: 'src/main.ts',
          layer: 'components.consumer',
          page: PAGE,
          stylesheet: /assets\/index-[\w-]+\.css/.exec(line!)![0],
        }),
      )
    })

    it('AC-layer-order-strict-14: the green fixtures pass with nothing printed under both values', async () => {
      for (const plugin of [WRITTEN, OPT_IN]) {
        for (const make of [pages.good, () => pages.jsfirst()]) {
          const run = await runCli(make(), combo, { plugin })

          expect(run.code, run.output).toBe(0)
          expect(orderLinesOf(run.output)).toEqual([])
        }
      }
    })
  },
)
