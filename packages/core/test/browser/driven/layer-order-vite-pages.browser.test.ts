/**
 * The Vite check on the page shapes that print or fail by count and condition: a page with none of
 * Nave's layers, or only the two token layers, passes silently; one with some warns; a conditional
 * offender's message carries its condition; a build with no HTML page, and the dev server, run no
 * check at all.
 */
import type { Browser } from 'playwright'

import { afterAll, describe, expect, it } from 'vitest'

import type { Combo, PageApp, PageBuild } from '../../helpers/layer-order-vite.ts'

import { viteInversion } from '../../../src/vite-layer-order-messages.ts'
import { navePlugin } from '../../../src/vite.ts'
import { makeAstroApp } from '../../helpers/astro-app.ts'
import { buildAstro } from '../../helpers/astro-build.ts'
import { BROWSER_KEEP } from '../../helpers/astro-checks.ts'
import { probeBundles } from '../../helpers/astro-probe-bundles.ts'
import { shapeFiles } from '../../helpers/astro-shapes.ts'
import {
  fAllHeldSome,
  feed,
  fHtml,
  fSilentSome,
  fSubsetTokens,
  fTokens,
  readingsOf,
} from '../../helpers/layer-order-feeders.ts'
import { computedOf, startBrowser, verdictOf } from '../../helpers/layer-order-vite-browser.ts'
import {
  bad,
  noneLinked,
  offenderPage,
  plain,
  plainInverted,
  printLinkedPage,
  somePages,
} from '../../helpers/layer-order-vite-pages.ts'
import {
  buildPage,
  builtOnce,
  comboName,
  COMBOS,
  entryCss,
  isOrderFailure,
  makePageApp,
  MINIFIED,
  orderFailures,
  orderWarnings,
} from '../../helpers/layer-order-vite.ts'
import { devCss, startDev, stopDev } from '../../helpers/vite-app.ts'
import { devConfig, warningLogger } from '../../helpers/vite-browser.ts'

const browser: Browser = await startBrowser()

const SITE = { base: '/', readPublic: (): undefined => undefined }

afterAll(async () => {
  await browser.close()
})

const wrapped = (open: string, close: string): string =>
  `${open}\n  @layer overrides {\n    #probe-o { display: block; }\n  }\n${close}\n`

/**
 * AC-40's offenders, each the first stylesheet of a page ahead of Nave's.
 */
const OFFENDERS: Readonly<Record<string, (isFixed?: boolean) => PageApp>> = {
  a: (isFixed) => offenderPage(wrapped('@media (min-width: 600px) {', '}'), isFixed),
  b: (isFixed) => offenderPage(wrapped('@supports (display: grid) {', '}'), isFixed),
  c: (isFixed) => offenderPage(wrapped('@container (min-width: 0px) {', '}'), isFixed),
  d: printLinkedPage,
  e: (isFixed) =>
    offenderPage(wrapped('@media screen {\n@supports (display: grid) {', '}\n}'), isFixed),
  f: (isFixed) => offenderPage('@layer overrides {\n  #probe-o { display: block; }\n}\n', isFixed),
  g: (isFixed) => offenderPage(wrapped('.a {', '}'), isFixed),
  aFalse: () => offenderPage(wrapped('@media (min-width: 99999px) {', '}')),
}

const PAGES: Readonly<Record<string, () => PageApp>> = {
  plain,
  noneLinked,
  plainInverted,
  someA: somePages.a,
  someB: somePages.b,
  someC: somePages.c,
  someD: somePages.d,
  someE: somePages.e,
  someF: somePages.f,
  someAFixed: somePages.aFixed,
  ...Object.fromEntries(
    Object.entries(OFFENDERS).map(([row, page]) => [`offender-${row}`, () => page(false)]),
  ),
  ...Object.fromEntries(
    Object.entries(OFFENDERS).map(([row, page]) => [`fixed-${row}`, () => page(true)]),
  ),
}

const built = (name: string, combo: Combo): Promise<PageBuild> =>
  builtOnce(`${name} ${comboName(combo)}`, () => buildPage(PAGES[name]!(), combo))

const readingOf = async (
  name: string,
  combo: Combo,
): Promise<ReturnType<typeof readingsOf>[number]['result']> =>
  readingsOf(await built(name, combo), PAGES[name]!())[0]!.result

const countOf = async (name: string, combo: Combo): Promise<string> => {
  const { count } = await readingOf(name, combo)
  return count
}

describe.each(MINIFIED)(
  'AC-layer-order-guard-37: a page that loads none of Nave’s layers passes silently ($vite, $transformer)',
  (combo) => {
    it.each(['plain', 'noneLinked'])(
      '%s exits 0 and prints nothing from the check, its count none',
      async (name) => {
        const build = await built(name, combo)

        expect(build.failed, build.error).toBe(false)
        expect(build.warnings.join('\n')).not.toContain('nave: the layer')
        expect(await countOf(name, combo)).toBe('none')
      },
    )

    it('control: plain with overrides registered ahead of Nave’s layers fails', async () => {
      expect(isOrderFailure(await built('plainInverted', combo))).toBe(true)
    })
  },
)

describe.each(MINIFIED)(
  'AC-layer-order-guard-46: a page that registers some of Nave’s names warns once ($vite, $transformer)',
  (combo) => {
    it('row a: one warning, viteSomeLayers’, naming the page and the entry; the count is some', async () => {
      const build = await built('someA', combo)
      const warnings = orderWarnings(build)

      expect(build.failed, build.error).toBe(false)
      expect(warnings).toHaveLength(1)
      expect(warnings[0]).toContain('index.html')
      expect(warnings[0]).toContain("registers some of Nave's seven layers and not all")
      expect(warnings[0]).toContain('Import @navecss/core/layers first in src/main.ts')
      expect(await countOf('someA', combo)).toBe('some')
    })

    it('row a: after the lazy chunk has loaded, the page computes INVERTED', async () => {
      const { verdict } = await computedOf(browser, await built('someA', combo), PAGES.someA!(), {
        isLazy: true,
      })

      expect(verdict).toBe('INVERTED')
    })

    it.each([
      ['someB', 'none'],
      ['someC', 'all'],
      ['someD', 'some'],
      ['someAFixed', 'all'],
    ])('%s passes and prints nothing; its count is %s', async (name, count) => {
      const build = await built(name, combo)

      expect(build.failed, build.error).toBe(false)
      expect(orderWarnings(build)).toEqual([])
      expect(await countOf(name, combo)).toBe(count)
    })

    it.each([
      ['e', 'some'],
      ['f', 'all'],
    ])(
      'row %s: one warning, viteSomeLayers’, naming the page; the count is %s',
      async (row, count) => {
        const name = `some${row.toUpperCase()}`
        const build = await built(name, combo)
        const warnings = orderWarnings(build)

        expect(build.failed, build.error).toBe(false)
        expect(warnings).toHaveLength(1)
        expect(warnings[0]).toContain('index.html')
        expect(warnings[0]).toContain("registers some of Nave's seven layers and not all")
        expect(await countOf(name, combo)).toBe(count)
      },
    )

    it('row f: on screen, after the lazy chunk has loaded, the page computes INVERTED', async () => {
      const { verdict } = await computedOf(browser, await built('someF', combo), PAGES.someF!(), {
        isLazy: true,
        media: 'screen',
      })

      expect(verdict).toBe('INVERTED')
    })

    it('F-subset-tokens passes row e with no warning, and F-all-held-some passes row f with none', async () => {
      expect(feed(fSubsetTokens, await built('someE', combo), PAGES.someE!()).warnings).toEqual([])
      expect(feed(fAllHeldSome, await built('someF', combo), PAGES.someF!()).warnings).toEqual([])
    })

    it('F-silent-some passes row a with no warning, and F-tokens warns on row d', async () => {
      expect(feed(fSilentSome, await built('someA', combo), PAGES.someA!()).warnings).toEqual([])
      expect(feed(fTokens, await built('someD', combo), PAGES.someD!()).warnings).not.toEqual([])
    })
  },
)

describe.each(COMBOS)(
  'AC-layer-order-guard-40 (Vite builds): the message carries the offender’s condition only when it has one ($vite, $transformer, cssMinify $cssMinify)',
  (combo) => {
    it.each(['a', 'b', 'c', 'd', 'e', 'f', 'g'])('row %s fails the build', async (row) => {
      expect(isOrderFailure(await built(`offender-${row}`, combo))).toBe(true)
    })

    it.each(['a', 'b', 'c', 'd', 'e'])(
      'row %s: the clause names the conditions the reader returned, outermost first',
      async (row) => {
        const name = `offender-${row}`
        const result = await readingOf(name, combo)
        const [message] = orderFailures(await built(name, combo))
        const conditions = result.outcome === 'inverted' ? (result.conditions ?? []) : []

        expect(conditions.length).toBe(row === 'e' ? 2 : 1)
        expect(message).toContain(
          `It is registered under ${conditions.join(' and ')}, and the build counts it`,
        )
      },
    )

    it('row e: the @media prelude comes before the @supports one', async () => {
      const result = await readingOf('offender-e', combo)
      const conditions = result.outcome === 'inverted' ? (result.conditions ?? []) : []

      expect(conditions.map((condition) => condition.split(' ', 1)[0])).toEqual([
        '@media',
        '@supports',
      ])
    })

    it('rows a and d: the condition as the page’s stylesheet writes it', async () => {
      const [a] = orderFailures(await built('offender-a', combo))
      const [d] = orderFailures(await built('offender-d', combo))
      const isUntouched = combo.transformer === 'postcss' && combo.cssMinify === false

      expect(a!.includes('min-width: 600px')).toBe(isUntouched)
      expect(d).toContain('under print,')
    })

    it.each(['f', 'g'])(
      'row %s: no clause, and the message equals the one built with no condition',
      async (row) => {
        const name = `offender-${row}`
        const build = await built(name, combo)
        const result = await readingOf(name, combo)
        const [message] = orderFailures(build)

        expect(result.outcome === 'inverted' && result.conditions).toBe(undefined)
        expect(message).not.toContain('It is registered under')
        expect(message).toBe(
          viteInversion({
            page: 'index.html',
            stylesheet: entryCss(build).name,
            layer: 'overrides',
            entry: 'src/main.ts',
            conditions: [],
          }),
        )
      },
    )

    it('control: row f computes INVERTED; row a with a false condition fails the build while the page holds', async () => {
      expect(
        await verdictOf(browser, await built('offender-f', combo), PAGES['offender-f']!()),
      ).toBe('INVERTED')
      expect(isOrderFailure(await built('offender-aFalse', combo))).toBe(true)
      expect(
        await verdictOf(
          browser,
          await built('offender-aFalse', combo),
          PAGES['offender-aFalse']!(),
        ),
      ).toBe('HOLDS')
    })
  },
)

describe.each(MINIFIED)(
  'AC-layer-order-guard-40 (Vite builds): the fix the message names clears rows a to e ($vite, $transformer)',
  (combo) => {
    it.each(['a', 'b', 'c', 'd', 'e'])(
      'row %s with the fix passes and the page computes HOLDS',
      async (row) => {
        const build = await built(`fixed-${row}`, combo)

        expect(build.failed, build.error).toBe(false)
        expect(orderWarnings(build)).toEqual([])
        expect(await verdictOf(browser, build, PAGES[`fixed-${row}`]!())).toBe('HOLDS')
      },
    )
  },
)

describe.each(Object.keys(Object.groupBy(COMBOS, (combo) => combo.vite)))(
  'AC-layer-order-guard-11: a bundle with no HTML page is read as nothing (Vite %s)',
  (vite) => {
    const combo = COMBOS.find((candidate) => candidate.vite === vite)!
    const source = {
      files: {
        'src/lib.ts': "import './components.css'\nimport './app.css'\nexport const x = 1\n",
        'src/app.css': bad().files['src/app.css']!,
        'src/components.css': bad().files['src/components.css']!,
      },
    }

    it.each([
      ['library', { lib: { entry: 'src/lib.ts', formats: ['es' as const] } }],
      ['server', { ssr: 'src/lib.ts' }],
    ])(
      'a %s build of an inverted import order exits 0 and prints nothing; its bundle holds no HTML',
      async (_name, options) => {
        const build = await buildPage(source, combo, {}, options)

        expect(build.failed, build.error).toBe(false)
        expect(build.warnings.join('\n')).not.toContain('nave: the layer')
        expect(Object.keys(build.files).filter((file) => file.endsWith('.html'))).toEqual([])
        expect(feed(fHtml, build, source).warnings).not.toEqual([])
      },
    )
  },
)

describe('AC-layer-order-guard-11: Astro, whose pages Vite’s bundle does not hold, is not checked', () => {
  it('the shapes whose components come first build, and the check prints nothing; control: no Vite bundle holds an .html file, and F-html warns on each', async () => {
    const app = makeAstroApp({ files: shapeFiles(false), options: BROWSER_KEEP, probe: {} })
    try {
      const result = await buildAstro(app)

      expect(result.error).toBe(undefined)

      const bundles = probeBundles(app)

      expect(result.output).not.toContain('nave: the layer')
      expect(bundles.length).toBeGreaterThan(0)
      for (const { environment, files } of bundles) {
        expect(
          Object.keys(files).filter((file) => file.endsWith('.html')),
          environment,
        ).toEqual([])
        expect(fHtml(files, SITE).warnings, environment).not.toEqual([])
      }
    } finally {
      app.dispose()
    }
  })
})

describe('AC-layer-order-guard-39 (Vite part): the dev server runs no order check', () => {
  it('bad, served and requested once, prints nothing from the check', async () => {
    const scratch = makePageApp(bad())
    const { logger, warned } = warningLogger()
    const server = await startDev({
      ...devConfig(scratch.root, [navePlugin()]),
      customLogger: logger,
    })
    try {
      await server.transformIndexHtml('/index.html', bad().files['index.html']!)
      await devCss(server, '/src/main.ts')

      expect(warned.join('\n')).not.toContain('nave: the layer')
    } finally {
      await stopDev(server)
      scratch.dispose()
    }
  })
})

describe.each(Object.keys(Object.groupBy(COMBOS, (combo) => combo.vite)))(
  'AC-layer-order-guard-13: the check reports the inversion once (Vite %s)',
  (vite) => {
    it('bad, with atomic "used", fails once, with one inversion message', async () => {
      const combo = COMBOS.find((candidate) => candidate.vite === vite)!
      const build = await buildPage(bad(), combo, { atomic: 'used' })

      expect(build.failed).toBe(true)
      expect(build.error.split("are out of Nave's order").length - 1).toBe(1)
    })
  },
)
