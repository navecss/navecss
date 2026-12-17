/**
 * The Vite check on real builds of the main page shapes: an inverted page fails and names the page,
 * the stylesheet and the layer; a page that holds passes silently; inline styles are read where
 * the page has them; and the reader agrees with Chromium on every Vite, transformer and minifier
 * setting, whatever Lightning CSS made of the order statement.
 */
import type { Browser } from 'playwright'

import { afterAll, describe, expect, it } from 'vitest'

import type { LayerOrder } from '../../../src/collect.ts'
import type { Combo, PageApp, PageBuild } from '../../helpers/layer-order-vite.ts'

import { replayLayerOrder } from '../../../src/collect.ts'
import { viteInversion } from '../../../src/vite-layer-order-messages.ts'
import { layersStatement } from '../../helpers/astro-readme.ts'
import {
  entriesOfPage,
  feed,
  fLinks,
  fOrder,
  withReader,
} from '../../helpers/layer-order-feeders.ts'
import { folded, mBytes, mChunk } from '../../helpers/layer-order-mutants.ts'
import { computedOf, startBrowser, verdictOf } from '../../helpers/layer-order-vite-browser.ts'
import * as pages from '../../helpers/layer-order-vite-pages.ts'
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

const key = (name: string, combo: Combo, how = 'process'): string =>
  `${name} ${comboName(combo)} ${how}`

/**
 * The in-process build of the page `name` makes, on `combo`.
 */
const built = (name: keyof typeof SHAPES, combo: Combo): Promise<PageBuild> =>
  builtOnce(key(name, combo), () => buildPage(SHAPES[name](), combo))

const SHAPES = {
  good: pages.good,
  bad: () => pages.bad(),
  jsfirst: () => pages.jsfirst(),
  inline: pages.inline,
  inlineLate: pages.inlineLate,
  linked: () => pages.linked(),
  linkedFixed: () => pages.linked(pages.inlineStatement()),
  inlineModuleFirst: () => pages.bad('', '<script type="module">console.log(0)</script>'),
} satisfies Record<string, () => PageApp>

/**
 * Whether the page's entry stylesheet opens with the seven-name statement, comments and spacing
 * aside: a guard that a row reaches the case where Lightning CSS rewrote it.
 */
function hasStatementAtHead(build: PageBuild): boolean {
  return folded(entryCss(build).css).startsWith(folded(layersStatement()))
}

/**
 * The offender's layer of an inverted result, `undefined` for any other.
 */
const offenderOf = (result: LayerOrder): string | undefined =>
  result.outcome === 'inverted' ? result.layer : undefined

/**
 * Whether Lightning CSS touched the combination's CSS: its transformer, or its minifier.
 */
const isLightningTouched = (combo: Combo): boolean =>
  combo.transformer === 'lightningcss' || combo.cssMinify === undefined

describe.each(COMBOS)(
  'AC-layer-order-guard-09: vite build fails an inverted page ($vite, $transformer, cssMinify $cssMinify)',
  (combo) => {
    const cli = (name: 'bad' | 'good'): Promise<PageBuild> =>
      builtOnce(key(name, combo, 'cli'), () => buildPageCli(SHAPES[name](), combo))

    it('bad exits non-zero and names the page, the stylesheet and the layer, layer first', async () => {
      const build = await cli('bad')
      const [message] = orderFailures(build)

      expect(build.failed).toBe(true)
      expect(message).toBeDefined()
      expect(message).toContain('index.html')
      expect(message).toContain(entryCss(build).name)
      expect(message).toContain('@layer components.consumer')
      expect(message!.indexOf('components.consumer')).toBeLessThan(
        message!.indexOf(entryCss(build).name),
      )
    })

    it('the remedy is viteInversion’s: the entry by its path, both fixes, nothing of Next.js', async () => {
      const [message] = orderFailures(await cli('bad'))

      expect(message).toContain('Import @navecss/core/layers first in src/main.ts')
      expect(message).toContain("put Nave's order statement in a <style> first in its <head>")
      expect(message).not.toMatch(/_document|App Router/)
    })

    it('good exits 0 with no output from the check', async () => {
      const build = await cli('good')

      expect(build.failed).toBe(false)
      expect(build.warnings.join('\n')).not.toContain('nave: the layer')
    })

    it('control: bad, built with the failure left out, computes INVERTED in Chromium', async () => {
      const build = await built('bad', combo)

      expect(await verdictOf(browser, build, SHAPES.bad())).toBe('INVERTED')
    })

    it('M-chunk leaves bad green or good red on a build where Lightning CSS rewrote the statement', async () => {
      // bad and good hold no inline style, so F-links and F-order read them as the real feeder does;
      // the pages that show those two red are AC-layer-order-guard-10's.
      const chunk = withReader(mChunk)
      const bad = feed(chunk, await built('bad', combo), SHAPES.bad())
      const good = feed(chunk, await built('good', combo), SHAPES.good())
      const isRed = bad.errors.length === 0 || good.errors.length > 0

      expect(isRed).toBe(isLightningTouched(combo))
    })
  },
)

describe.each(COMBOS)(
  'AC-layer-order-guard-10: inline styles are read in document order ($vite, $transformer, cssMinify $cssMinify)',
  (combo) => {
    it('inline and jsfirst build green and compute HOLDS', async () => {
      for (const name of ['inline', 'jsfirst'] as const) {
        const build = await built(name, combo)

        expect(build.failed, `${name}: ${build.error}`).toBe(false)
        expect(orderWarnings(build), name).toEqual([])
        expect(await verdictOf(browser, build, SHAPES[name]()), name).toBe('HOLDS')
      }
    })

    it('inline-late fails the build and computes INVERTED', async () => {
      const build = await built('inlineLate', combo)

      expect(isOrderFailure(build)).toBe(true)
      expect(await verdictOf(browser, build, SHAPES.inlineLate())).toBe('INVERTED')
    })

    it('F-links fails inline, and F-order passes inline-late', async () => {
      expect(feed(fLinks, await built('inline', combo), SHAPES.inline()).errors).not.toEqual([])
      expect(feed(fOrder, await built('inlineLate', combo), SHAPES.inlineLate()).errors).toEqual([])
    })
  },
)

describe.each(COMBOS)(
  'AC-layer-order-guard-19: the check agrees with Chromium ($vite, $transformer, cssMinify $cssMinify)',
  (combo) => {
    it.each(['good', 'bad', 'inline', 'inlineLate', 'jsfirst'] as const)(
      '%s: a failure computes INVERTED, a silent pass HOLDS',
      async (name) => {
        const build = await built(name, combo)
        const { verdict } = await computedOf(browser, build, SHAPES[name]())

        expect(orderWarnings(build)).toEqual([])
        expect(isOrderFailure(build) ? 'INVERTED' : 'HOLDS').toBe(verdict)
      },
    )

    // Lightning CSS, as the transformer or as the minifier, rewrites the order statement away, so a
    // check that looked for its text would fail a page whose order holds.
    it('control: only postcss with cssMinify false keeps the seven-name statement at the head of good, which computes HOLDS everywhere', async () => {
      const build = await built('good', combo)

      expect(hasStatementAtHead(build)).toBe(
        combo.transformer === 'postcss' && combo.cssMinify === false,
      )
      expect(await verdictOf(browser, build, SHAPES.good())).toBe('HOLDS')
    })
  },
)

describe.each(COMBOS)(
  'AC-layer-order-guard-01 (Vite part): the reader agrees with Chromium on the built stylesheets ($vite, $transformer, cssMinify $cssMinify)',
  (combo) => {
    it.each(['good', 'bad', 'jsfirst'] as const)(
      '%s: holds or the offender, as the browser computes, with the registered names',
      async (name) => {
        const build = await built(name, combo)
        const result = replayLayerOrder(entriesOfPage(build, SHAPES[name]()))
        const { verdict } = await computedOf(browser, build, SHAPES[name]())

        expect(result.outcome === 'inverted' ? 'INVERTED' : 'HOLDS').toBe(verdict)
        expect(result.count).toBe('all')
        expect(result.registered.toSorted((a, b) => a.localeCompare(b))).toEqual([
          'atomic',
          'components.consumer',
          'components.nave',
          'overrides',
          'reset',
          'tokens.defaults',
          'tokens.presets',
        ])
      },
    )

    it('control: where Lightning CSS touched good, no seven-name statement heads it, and M-bytes says inverted while Chromium says HOLDS', async () => {
      const build = await built('good', combo)
      const entries = entriesOfPage(build, SHAPES.good())

      expect(hasStatementAtHead(build)).toBe(!isLightningTouched(combo))
      expect(mBytes(entries).outcome).toBe(isLightningTouched(combo) ? 'inverted' : 'holds')
      expect(await verdictOf(browser, build, SHAPES.good())).toBe('HOLDS')
    })
  },
)

describe.each(Object.keys(Object.groupBy(COMBOS, (combo) => combo.vite)))(
  'AC-layer-order-guard-20 (Vite part): the same answer before and after Lightning CSS (Vite %s)',
  (vite) => {
    const untouched = COMBOS.find((combo) => combo.vite === vite && !isLightningTouched(combo))!
    const touched = COMBOS.filter((combo) => combo.vite === vite && isLightningTouched(combo))

    it('guard: the text no Lightning CSS step touched opens with the statement as written', async () => {
      expect(hasStatementAtHead(await built('good', untouched))).toBe(true)
    })

    it.each(['good', 'bad', 'jsfirst'] as const)(
      '%s: the verdict, and the offender, agree on every pair',
      async (name) => {
        const before = replayLayerOrder(entriesOfPage(await built(name, untouched), SHAPES[name]()))
        for (const combo of touched) {
          const after = replayLayerOrder(entriesOfPage(await built(name, combo), SHAPES[name]()))

          expect(after.outcome, comboName(combo)).toBe(before.outcome)
          expect(offenderOf(after), comboName(combo)).toBe(offenderOf(before))
        }
      },
    )

    it('M-bytes disagrees on at least one pair, so the pairs reach the rewrite', async () => {
      const before = mBytes(entriesOfPage(await built('good', untouched), SHAPES.good()))
      const after = await Promise.all(
        touched.map(
          async (combo) => mBytes(entriesOfPage(await built('good', combo), SHAPES.good())).outcome,
        ),
      )

      expect(after.some((outcome) => outcome !== before.outcome)).toBe(true)
    })
  },
)

describe.each(MINIFIED)(
  'AC-layer-order-guard-33: a stylesheet the HTML links ahead of the entry is cleared by the inline fix only ($vite, $transformer)',
  (combo) => {
    it('as written, with the layers import already first in the entry, the build fails and the page computes INVERTED', async () => {
      const build = await built('linked', combo)

      expect(isOrderFailure(build)).toBe(true)
      expect(await verdictOf(browser, build, SHAPES.linked())).toBe('INVERTED')
    })

    it('control: the linked stylesheet is folded into the entry stylesheet ahead of the order statement', async () => {
      const { css } = entryCss(await built('linked', combo))

      expect(css.indexOf('#probe-o')).toBeGreaterThan(-1)
      expect(css.indexOf('#probe-o')).toBeLessThan(css.indexOf('tokens.defaults'))
    })

    it('the remedy names both fixes', async () => {
      const [message] = orderFailures(await built('linked', combo))

      expect(message).toContain('Import @navecss/core/layers first in src/main.ts')
      expect(message).toContain('<style> first in its <head>')
    })

    it('with the README’s inline statement first in <head>, the build is green and the page computes HOLDS', async () => {
      const build = await built('linkedFixed', combo)

      expect(build.failed, build.error).toBe(false)
      expect(orderWarnings(build)).toEqual([])
      expect(await verdictOf(browser, build, SHAPES.linkedFixed())).toBe('HOLDS')
    })
  },
)

describe('the printed inversion is viteInversion’s, built from what the check read', () => {
  it('equals the message built from the page, the stylesheet, the layer and the entry', async () => {
    const combo = COMBOS[0]!
    const build = await built('bad', combo)

    expect(orderFailures(build)).toEqual([
      viteInversion({
        page: 'index.html',
        stylesheet: entryCss(build).name,
        layer: 'components.consumer',
        entry: 'src/main.ts',
        conditions: [],
      }),
    ])
  })
})

describe.each(MINIFIED)(
  'the remedy names the entry module, not an inline module script Vite turns into a module of its own ($vite, $transformer)',
  (combo) => {
    it('a page whose first module script is inline: the build fails, and the remedy names src/main.ts and holds no html-proxy', async () => {
      const build = await built('inlineModuleFirst', combo)
      const [message] = orderFailures(build)

      expect(isOrderFailure(build)).toBe(true)
      expect(message).not.toContain('html-proxy')
      expect(message).toContain('Import @navecss/core/layers first in src/main.ts')
    })
  },
)
