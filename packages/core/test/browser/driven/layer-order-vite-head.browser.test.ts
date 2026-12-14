/**
 * The Vite check reads a page's `<head>` as the browser loads it: a `public/` file and a folded
 * source file are read, a stylesheet it cannot read ahead of Nave's layers (another site's, or a
 * path that reaches no file of the bundle or of `public/`) warns, link attributes count as the
 * browser counts them, and an `@import` of another site's stylesheet lands where the bundler puts
 * it.
 */
import type { Browser } from 'playwright'

import { afterAll, describe, expect, it } from 'vitest'

import type { Combo, PageApp, PageBuild } from '../../helpers/layer-order-vite.ts'

import { replayLayerOrder } from '../../../src/collect.ts'
import {
  entriesOfPage,
  feed,
  fExternalEmpty,
  fFirstUnreadable,
  fOwnFirst,
  mLinkAll,
  mSkipPublic,
  withReader,
} from '../../helpers/layer-order-feeders.ts'
import { mSkipImport } from '../../helpers/layer-order-mutants.ts'
import { computedOf, startBrowser, verdictOf } from '../../helpers/layer-order-vite-browser.ts'
import {
  bad,
  EXTERNAL,
  EXTERNAL_B,
  fi,
  fiLayersFirst,
  inlineStatement,
  jsfirstWith,
  statementThenImport,
} from '../../helpers/layer-order-vite-pages.ts'
import {
  buildPage,
  buildPageCli,
  builtOnce,
  comboName,
  COMBOS,
  entryCss,
  isOrderFailure,
  MINIFIED,
  orderFailures,
  orderWarnings,
} from '../../helpers/layer-order-vite.ts'

const browser: Browser = await startBrowser()

afterAll(async () => {
  await browser.close()
})

const link = (href: string, attributes = ''): string =>
  `<link rel="stylesheet" href="${href}"${attributes}>`

/**
 * AC-12's rows: the extra element in `<head>` of `jsfirst`.
 */
const ROWS: Readonly<Record<string, () => PageApp>> = {
  a: () => jsfirstWith(''),
  b: () => jsfirstWith(link('/reg.css')),
  c: () => jsfirstWith(link(EXTERNAL)),
  d: () => jsfirstWith(link('/src/extra.css')),
  e: () => jsfirstWith("<style>@import url('/reg.css');</style>"),
  f: () => jsfirstWith(`<style>@import url('${EXTERNAL}');</style>`),
  g: () => jsfirstWith(`${inlineStatement()}${link(EXTERNAL)}`),
  h: () => jsfirstWith(`${link('/layers.css')}${link(EXTERNAL)}`),
  i: () => jsfirstWith(`${link(EXTERNAL)}${link(EXTERNAL_B)}`),
  j: () => fi(),
  k: () => jsfirstWith(link('/missing.css')),
}

const PAGES: Readonly<Record<string, () => PageApp>> = {
  ...ROWS,
  jFixed: () => fi(inlineStatement()),
  printLink: () => jsfirstWith(link('/reg.css', ' media="print"')),
  alternate: () => jsfirstWith('<link rel="alternate stylesheet" title="alt" href="/reg.css">'),
  preload: () =>
    jsfirstWith(`<link rel="preload" as="style" href="/reg.css" onload="this.rel='stylesheet'">`),
  late: () => jsfirstWith(link('/late.css')),
  certainThenExternal: () => bad('', link(EXTERNAL)),
  externalThenInversion: () => bad(link(EXTERNAL)),
  layersFirstImport: fiLayersFirst,
  statementThenImport,
}

const built = (name: string, combo: Combo): Promise<PageBuild> =>
  builtOnce(`${name} ${comboName(combo)}`, () => buildPage(PAGES[name]!(), combo))

const builtCli = (name: string, combo: Combo): Promise<PageBuild> =>
  builtOnce(`${name} ${comboName(combo)} cli`, () => buildPageCli(PAGES[name]!(), combo))

const computed = async (name: string, combo: Combo, options = {}): Promise<string> =>
  await verdictOf(browser, await built(name, combo), PAGES[name]!(), options)

describe.each(MINIFIED)(
  'AC-layer-order-guard-12: the <head> rows, through the vite build command ($vite, $transformer)',
  (combo) => {
    it('row a: no extra element, no output', async () => {
      const build = await builtCli('a', combo)

      expect(build.failed).toBe(false)
      expect(build.warnings.join('\n')).not.toContain('nave: the layer')
    })

    it.each(['b', 'd', 'e'])(
      'row %s fails the build, naming the page and the layer overrides; no unreadable warning',
      async (row) => {
        const build = await builtCli(row, combo)
        const [message] = orderFailures(build)

        expect(build.failed).toBe(true)
        expect(message).toContain('index.html')
        expect(message).toContain('@layer overrides')
        expect(orderWarnings(build)).toEqual([])
      },
    )

    it('row b names the public file it read', async () => {
      const [message] = orderFailures(await builtCli('b', combo))

      expect(message).toContain('reg.css')
    })

    it.each([
      ['c', EXTERNAL],
      ['f', EXTERNAL],
      ['i', EXTERNAL],
    ])(
      'row %s passes with one warning, viteUnreadable’s, naming the page and %s',
      async (row, url) => {
        const build = await builtCli(row, combo)
        const warnings = orderWarnings(build)

        expect(build.failed).toBe(false)
        expect(warnings).toHaveLength(1)
        expect(warnings[0]).toContain('index.html')
        expect(warnings[0]).toContain(url)
        expect(warnings[0]).toContain("<style> as the first element of the page's <head>")
      },
    )

    it('row k: a path with no file passes with one warning naming the page and /missing.css, that asks to check how it is written', async () => {
      const build = await builtCli('k', combo)
      const warnings = orderWarnings(build)

      expect(build.failed, build.error).toBe(false)
      expect(warnings).toHaveLength(1)
      expect(warnings[0]).toContain('index.html')
      expect(warnings[0]).toContain('/missing.css')
      expect(warnings[0]).toContain('check how it is written')
      expect(warnings[0]).not.toContain('another site')
    })

    it('row k: row c’s warning, for a URL with a scheme, does not ask to check how it is written, nor say another site', async () => {
      const [warning] = orderWarnings(await builtCli('c', combo))

      expect(warning).not.toContain('check how it is written')
      expect(warning).not.toContain('another site')
    })

    it('row i names the first of the two URLs only', async () => {
      const [warning] = orderWarnings(await builtCli('i', combo))

      expect(warning).not.toContain(EXTERNAL_B)
    })

    it.each(['g', 'h'])('row %s passes with no warning', async (row) => {
      const build = await builtCli(row, combo)

      expect(build.failed).toBe(false)
      expect(orderWarnings(build)).toEqual([])
    })

    it.each([
      ['a', 'HOLDS'],
      ['b', 'INVERTED'],
      ['d', 'INVERTED'],
      ['e', 'INVERTED'],
      ['g', 'HOLDS'],
      ['h', 'HOLDS'],
      ['k', 'HOLDS'],
    ])('row %s computes %s in Chromium', async (row, verdict) => {
      expect(await computed(row, combo)).toBe(verdict)
    })

    // Only row b reaches a file of public/ in the built page: Vite inlines row e's @import of one
    // into the <style> it writes, as it folds row d's source stylesheet into the entry's.
    it('control: M-skip-public passes row b, which a public file fails', async () => {
      expect(feed(mSkipPublic, await built('b', combo), PAGES.b!()).errors).toEqual([])
    })

    it('control: a feeder that reads another site’s stylesheet as empty passes row c with no warning', async () => {
      const report = feed(fExternalEmpty, await built('c', combo), PAGES.c!())

      expect(report).toEqual({ errors: [], warnings: [] })
    })
  },
)

describe.each(COMBOS)(
  'AC-layer-order-guard-19: rows b to j agree with Chromium, and only c, f, i and j warn ($vite, $transformer, cssMinify $cssMinify)',
  (combo) => {
    it.each(['b', 'd', 'e', 'g', 'h'])(
      'row %s: a failure computes INVERTED, a silent pass HOLDS',
      async (row) => {
        const build = await built(row, combo)

        expect(orderWarnings(build)).toEqual([])
        expect(isOrderFailure(build) ? 'INVERTED' : 'HOLDS').toBe(await computed(row, combo))
      },
    )

    it.each(['c', 'f', 'i', 'j'])('row %s warns once and does not fail', async (row) => {
      const build = await built(row, combo)

      expect(build.failed, build.error).toBe(false)
      expect(orderWarnings(build)).toHaveLength(1)
    })
  },
)

describe.each(COMBOS)(
  'AC-layer-order-guard-12 row j: an @import of another site’s stylesheet, hoisted to the top, is unreadable at its position ($vite, $transformer, cssMinify $cssMinify)',
  (combo) => {
    it('control: the built entry stylesheet holds the @import at byte 0, above every layer rule', async () => {
      const { css } = entryCss(await built('j', combo))

      expect(css.startsWith('@import')).toBe(true)
      expect(css.indexOf(EXTERNAL)).toBeLessThan(css.indexOf('@layer'))
    })

    it('the build passes with one warning, viteUnreadable’s, with the inline fix and the sentence that writing above the @import does not help', async () => {
      const build = await built('j', combo)
      const [warning] = orderWarnings(build)

      expect(build.failed).toBe(false)
      expect(warning).toContain('index.html')
      expect(warning).toContain(EXTERNAL)
      expect(warning).toContain("<style> as the first element of the page's <head>")
      expect(warning).toContain(
        'writing @navecss/core/layers or the order statement above that @import does not help',
      )
    })

    it('the page computes INVERTED: the warning is about a real inversion', async () => {
      expect(await computed('j', combo)).toBe('INVERTED')
    })

    it('with the inline statement first in <head>, the build prints nothing, the page computes HOLDS and fetches the other site’s stylesheet', async () => {
      const build = await built('jFixed', combo)
      const { verdict, fetched } = await computedOf(browser, build, PAGES.jFixed!())

      expect(build.failed, build.error).toBe(false)
      expect(orderWarnings(build)).toEqual([])
      expect(verdict).toBe('HOLDS')
      expect(fetched[EXTERNAL]).toBeGreaterThan(0)
    })

    it('M-skip-import passes the first page silently', async () => {
      const report = feed(withReader(mSkipImport), await built('j', combo), PAGES.j!())

      expect(report).toEqual({ errors: [], warnings: [] })
    })
  },
)

describe.each(MINIFIED)(
  'AC-layer-order-guard-29: link attributes are read as the browser reads them ($vite, $transformer)',
  (combo) => {
    it('row a: a media="print" link counts, and the build fails under that condition', async () => {
      const build = await built('printLink', combo)
      const [message] = orderFailures(build)

      expect(isOrderFailure(build)).toBe(true)
      expect(message).toContain('It is registered under print')
    })

    it('row a: the page holds on screen and computes INVERTED under print emulation', async () => {
      expect(await computed('printLink', combo, { media: 'screen' })).toBe('HOLDS')
      expect(await computed('printLink', combo, { media: 'print' })).toBe('INVERTED')
    })

    it('row b: an alternate stylesheet is not read: no output, and the page holds', async () => {
      const build = await built('alternate', combo)

      expect(build.failed, build.error).toBe(false)
      expect(orderWarnings(build)).toEqual([])
      expect(await computed('alternate', combo)).toBe('HOLDS')
    })

    it('row c: a preloaded style counts at its position: the build fails and the page computes INVERTED', async () => {
      expect(isOrderFailure(await built('preload', combo))).toBe(true)
      expect(
        await computed('preload', combo, {
          waitFor: "document.querySelector('link[rel=preload]') === null",
        }),
      ).toBe('INVERTED')
    })

    it('control: M-link-all fails row b', async () => {
      expect(
        feed(mLinkAll, await built('alternate', combo), PAGES.alternate!()).errors,
      ).not.toEqual([])
    })
  },
)

describe.each(MINIFIED)(
  'AC-layer-order-guard-30: the author’s <head> stylesheets come before the one Vite writes last ($vite, $transformer)',
  (combo) => {
    it('the emitted HTML holds the author’s link ahead of Vite’s own', async () => {
      const build = await built('late', combo)
      const html = build.files['index.html']!

      expect(html.indexOf('/late.css')).toBeGreaterThan(-1)
      expect(html.indexOf('/late.css')).toBeLessThan(html.indexOf(entryCss(build).name))
    })

    it('the check fails, naming the author’s stylesheet', async () => {
      const [message] = orderFailures(await built('late', combo))

      expect(message).toContain('late.css')
    })

    it('control: a feeder that reads Vite’s own link first passes the page', async () => {
      expect(feed(fOwnFirst, await built('late', combo), PAGES.late!()).errors).toEqual([])
    })
  },
)

describe.each(MINIFIED)(
  'AC-layer-order-guard-38: an inversion found first fails, whatever comes after it ($vite, $transformer)',
  (combo) => {
    it('held stylesheets that invert, then another site’s link: the build fails, with no unreadable warning', async () => {
      const build = await built('certainThenExternal', combo)
      const [message] = orderFailures(build)

      expect(build.failed).toBe(true)
      expect(message).toContain('index.html')
      expect(message).toContain('@layer components.consumer')
      expect(message).toContain(entryCss(build).name)
      expect(orderWarnings(build)).toEqual([])
    })

    it('control: the other site’s link first warns and does not fail', async () => {
      const build = await built('externalThenInversion', combo)

      expect(build.failed, build.error).toBe(false)
      expect(orderWarnings(build)).toHaveLength(1)
    })

    it('F-first-unreadable warns on the first page', async () => {
      const report = feed(
        fFirstUnreadable,
        await built('certainThenExternal', combo),
        PAGES.certainThenExternal!(),
      )

      expect(report.warnings).not.toEqual([])
    })
  },
)

describe.each(COMBOS)(
  'AC-layer-order-guard-43: Lightning CSS refuses one arrangement, a control and not a requirement ($vite, $transformer, cssMinify $cssMinify)',
  (combo) => {
    // The 'lightningcss' clause records what a transformer does today with the layers @import
    // written above another site's: it refuses the build. A change to it is a decision, never a
    // quiet fix, and it asserts nothing of Nave's own.
    it('postcss: the build passes, the page computes INVERTED, with one warning naming the page and the URL; lightningcss: Lightning CSS’s own error, nothing of the check', async () => {
      const build = await built('layersFirstImport', combo)
      const isPostcss = combo.transformer === 'postcss'
      const warnings = orderWarnings(build)

      expect(build.failed).toBe(!isPostcss)
      expect(/external `@import` was found after a bundled `@import`/i.test(build.error)).toBe(
        !isPostcss,
      )
      expect(isOrderFailure(build)).toBe(false)
      expect(warnings.map((warning) => warning.includes(EXTERNAL))).toEqual(isPostcss ? [true] : [])
    })

    it('postcss: the page computes INVERTED', async () => {
      const verdict =
        combo.transformer === 'postcss' ? await computed('layersFirstImport', combo) : 'INVERTED'

      expect(verdict).toBe('INVERTED')
    })
  },
)

describe.each(MINIFIED)(
  'AC-layer-order-guard-45 (Vite part): an @import after the statement is hoisted above it ($vite, $transformer)',
  (combo) => {
    it('the @import is hoisted above the statement, the page computes INVERTED, and the build warns', async () => {
      const build = await built('statementThenImport', combo)
      const { css } = entryCss(build)

      expect(css.indexOf(EXTERNAL)).toBeLessThan(css.indexOf('tokens.defaults'))
      expect(await computed('statementThenImport', combo)).toBe('INVERTED')
      expect(orderWarnings(build)).toHaveLength(1)
    })

    it('control: the reader on the hoisted text cannot tell', async () => {
      const build = await built('statementThenImport', combo)

      const entries = entriesOfPage(build, PAGES.statementThenImport!())

      expect(replayLayerOrder(entries).outcome).toBe('cannot-tell')
    })
  },
)
