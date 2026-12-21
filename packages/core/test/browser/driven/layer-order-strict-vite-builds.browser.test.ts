/**
 * Real `vite build` runs under `navePlugin({ uncheckedLayerOrder })`, one command of a
 * combination's Vite from a config file, the plugin the built package: the refusal of another
 * value before any build (AC-layer-order-strict-02), a library build fails and a server build does
 * not (-21), a client-plus-server build fails at most once and the pages the check passes in
 * silence still pass (-22), the option applies the same under `atomic` `'all'` and `'used'` (-24),
 * a watch build prints the no-page text and goes on, another plugin's error stands, and a build
 * that writes no file still fails (-21),
 * and the option changes no byte of a build that passes (-31).
 */
/* eslint-disable unicorn/consistent-function-scoping, unicorn/no-array-callback-reference -- test fixtures read clearest as plain data and inline helpers */
import { describe, expect, it } from 'vitest'

import type { Combo, PageApp } from '../../helpers/layer-order-vite.ts'

import {
  viteInversion,
  viteNoPagesError,
  viteSomeLayers,
  viteSomeLayersError,
} from '../../../src/vite-layer-order-messages.ts'
import {
  countIn,
  orderLinesOf,
  runCli,
  runCliSequence,
} from '../../helpers/layer-order-strict-vite-cli.ts'
import { watchCli } from '../../helpers/layer-order-strict-vite-watch.ts'
import * as pages from '../../helpers/layer-order-vite-pages.ts'
import {
  bad,
  EXTERNAL,
  inlineStatement,
  jsfirstWith,
  somePages,
} from '../../helpers/layer-order-vite-pages.ts'
import { COMBOS, MINIFIED } from '../../helpers/layer-order-vite.ts'

const OPT_IN = "{ uncheckedLayerOrder: 'error' }"
const WRITTEN = "{ uncheckedLayerOrder: 'warn' }"
const PAGE = 'index.html'
const FAILS = 'the build fails because'
const REFUSAL = "navePlugin(): uncheckedLayerOrder must be 'warn' or 'error'."

const unhashed = (line: string): string =>
  line.replaceAll(/(assets\/[\w-]+?)-[\w-]{8}\.css/g, '$1-HASH.css')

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
 * A library source importing an inverted pair of stylesheets, with no HTML page in the build.
 */
const LIBRARY: PageApp = {
  files: {
    'src/lib.ts': "import './components.css'\nimport './app.css'\nexport const x = 1\n",
    'src/app.css': bad().files['src/app.css']!,
    'src/components.css': bad().files['src/components.css']!,
  },
}
const LIBRARY_BUILD = "lib: { entry: 'src/lib.ts', formats: ['es'] }"

/**
 * A plugin that takes the HTML page out of a build's second output, and prints that it did.
 */
const DROPS_SECOND_PAGE = `, (() => {
  let outputs = 0
  return {
    name: 'drops-second-page',
    enforce: 'post',
    generateBundle(options, bundle) {
      outputs += 1
      if (outputs !== 2 || !bundle['index.html']) return
      delete bundle['index.html']
      console.log('DROPPED index.html')
    },
  }
})()`

describe('AC-layer-order-strict-02: a value other than the two is refused before any build', () => {
  const [combo] = COMBOS as readonly [Combo, ...Combo[]]

  it('AC-layer-order-strict-02: a config file holding navePlugin({ uncheckedLayerOrder: true }) exits non-zero with the refusal once on stderr and writes no output file', async () => {
    const run = await runCli(jsfirstWith(''), combo, { plugin: '{ uncheckedLayerOrder: true }' })

    expect(run.code).not.toBe(0)
    expect(countIn(run.stderr, REFUSAL)).toBe(1)
    expect(run.stdout).not.toContain('building')
    expect(Object.keys(run.dist)).toEqual([])
  })

  it('AC-layer-order-strict-02: control, the opt-in written the same way builds', async () => {
    const run = await runCli(jsfirstWith(''), combo, { plugin: OPT_IN })

    expect(run.code, run.output).toBe(0)
    expect(Object.keys(run.dist)).toContain('index.html')
  })
})

describe.each(MINIFIED)(
  'AC-layer-order-strict-21: a build with no HTML page ($vite, $transformer)',
  (combo) => {
    it('AC-layer-order-strict-21: a library build exits non-zero with viteNoPagesError’s text once, naming the client environment', async () => {
      const run = await runCli(LIBRARY, combo, { plugin: OPT_IN, build: LIBRARY_BUILD })

      expect(run.code).not.toBe(0)
      expect(countIn(run.stderr, viteNoPagesError('client'))).toBe(1)
      expect(countIn(run.output, FAILS)).toBe(1)
    })

    it.each([
      [
        'generateBundle',
        ", { name: 'other', enforce: 'post', generateBundle: { order: 'post', handler() { throw new Error('OTHER') } } }",
      ],
      ['writeBundle', ", { name: 'other', writeBundle() { throw new Error('OTHER') } }"],
    ])(
      'AC-layer-order-strict-21: a library build beside a plugin whose %s throws fails with that error and no no-page text',
      async (_hook, others) => {
        const run = await runCli(LIBRARY, combo, {
          plugin: OPT_IN,
          build: LIBRARY_BUILD,
          others,
        })

        expect(run.code).not.toBe(0)
        expect(run.stderr).toContain('OTHER')
        expect(countIn(run.output, viteNoPagesError('client'))).toBe(0)
      },
    )

    it('AC-layer-order-strict-21: a library build that writes no file (build.write: false) still fails with the no-page text once', async () => {
      const run = await runCli(LIBRARY, combo, {
        plugin: OPT_IN,
        build: `${LIBRARY_BUILD}, write: false`,
      })

      expect(run.code).not.toBe(0)
      expect(countIn(run.stderr, viteNoPagesError('client'))).toBe(1)
      expect(Object.keys(run.dist)).toEqual([])
    })

    it('AC-layer-order-strict-21: a build of two outputs whose page another plugin drops from the second exits 0', async () => {
      const run = await runCli(jsfirstWith(''), combo, {
        plugin: OPT_IN,
        build: "rollupOptions: { output: [{}, { entryFileNames: 'second/[name].js' }] }",
        others: DROPS_SECOND_PAGE,
      })

      expect(run.output).toContain('DROPPED index.html')
      expect(run.code, run.output).toBe(0)
      expect(orderLinesOf(run.output)).toEqual([])
    })

    it('AC-layer-order-strict-21: a server build (vite build --ssr) exits 0 and prints nothing from the check', async () => {
      const run = await runCli(LIBRARY, combo, { plugin: OPT_IN, args: ['--ssr', 'src/lib.ts'] })

      expect(run.code, run.output).toBe(0)
      expect(orderLinesOf(run.output)).toEqual([])
    })

    it('AC-layer-order-strict-21: default control, both builds exit 0 with nothing printed', async () => {
      const library = await runCli(LIBRARY, combo, { plugin: WRITTEN, build: LIBRARY_BUILD })
      const server = await runCli(LIBRARY, combo, {
        plugin: WRITTEN,
        args: ['--ssr', 'src/lib.ts'],
      })

      for (const run of [library, server]) {
        expect(run.code, run.output).toBe(0)
        expect(orderLinesOf(run.output)).toEqual([])
      }
    })
  },
)

describe('AC-layer-order-strict-21: a watch build with no HTML page prints the text and goes on', () => {
  const combo = MINIFIED.find(
    (item) => item.vite === 'newest 8.x' && item.transformer === 'postcss',
  )!

  it('AC-layer-order-strict-21: the text is printed once for each build, and the watcher is still running after the rebuild', async () => {
    const watch = watchCli(LIBRARY, combo, { plugin: OPT_IN, build: LIBRARY_BUILD })
    const printed = (): number => countIn(watch.output(), viteNoPagesError('client'))
    const until = async (count: number): Promise<void> => {
      await expect
        .poll(printed, { timeout: 60_000, message: watch.output() })
        .toBeGreaterThanOrEqual(count)
    }
    try {
      await until(1)
      watch.edit('src/lib.ts', `${LIBRARY.files['src/lib.ts']!}export const y = 2\n`)
      await until(2)
      await new Promise((resolve) => setTimeout(resolve, 2000))

      expect(printed()).toBe(2)
      expect(watch.isRunning(), watch.output()).toBe(true)
    } finally {
      await watch.stop()
    }
  }, 180_000)
})

/**
 * AC-46 row a's page as the client, and a server entry importing the same stylesheets.
 */
function clientAndServer(isFixed = false): PageApp {
  const client = isFixed ? layersFirst(somePages.a()) : somePages.a()
  return {
    ...client,
    files: {
      ...client.files,
      'src/entry-server.ts':
        "import './consumer.css'\nimport './app.css'\nimport './components.css'\nexport const server = 1\n",
    },
  }
}

const ENVIRONMENTS = `  environments: { ssr: { build: { outDir: 'dist-ssr', rolldownOptions: { input: 'src/entry-server.ts' } } } },\n`
const DEFAULT_ORDER = `${ENVIRONMENTS}  builder: {},\n`
const SSR_FIRST = `${ENVIRONMENTS}  builder: { async buildApp(builder) { await builder.build(builder.environments.ssr); await builder.build(builder.environments.client) } },\n`

describe.each(MINIFIED)(
  'AC-layer-order-strict-22: a client-plus-server build fails at most once ($vite, $transformer)',
  (combo) => {
    const named = (output: string): number =>
      countIn(output, `the layer order on ${PAGE} was not checked`)

    it.each([
      ['the default build order', DEFAULT_ORDER],
      ['a builder that builds the server first', SSR_FIRST],
    ])(
      'AC-layer-order-strict-22: as written, %s: exits non-zero, the page named in exactly one stop text',
      async (_name, config) => {
        const run = await runCli(clientAndServer(), combo, {
          plugin: OPT_IN,
          config,
          args: ['--app'],
        })

        expect(run.code).not.toBe(0)
        expect(named(run.output)).toBe(1)
        expect(countIn(run.output, FAILS)).toBe(1)
        expect(countIn(run.stderr, viteSomeLayersError({ entry: 'src/main.ts', page: PAGE }))).toBe(
          1,
        )
      },
    )

    it.each([
      ['the default build order', DEFAULT_ORDER],
      ['a builder that builds the server first', SSR_FIRST],
    ])(
      'AC-layer-order-strict-22: with the layers first in the client entry, %s: exits 0, prints nothing from the check, and the server output exists',
      async (_name, config) => {
        const run = await runCli(clientAndServer(true), combo, {
          plugin: OPT_IN,
          config,
          args: ['--app'],
          also: ['dist-ssr'],
        })

        expect(run.code, run.output).toBe(0)
        expect(orderLinesOf(run.output)).toEqual([])
        expect(Object.keys(run.also['dist-ssr']!)).toContain('entry-server.js')
      },
    )

    it('AC-layer-order-strict-22: default control, the as-written app exits 0 with one viteSomeLayers warning naming the page once', async () => {
      const run = await runCli(clientAndServer(), combo, {
        plugin: WRITTEN,
        config: DEFAULT_ORDER,
        args: ['--app'],
      })

      expect(run.code, run.output).toBe(0)
      expect(countIn(run.output, viteSomeLayers({ entry: 'src/main.ts', page: PAGE }))).toBe(1)
    })

    it('AC-layer-order-strict-22: two commands, vite build then vite build --ssr: the first fails as above and the second passes with nothing printed', async () => {
      const [first, second] = await runCliSequence(clientAndServer(), combo, { plugin: OPT_IN }, [
        [],
        ['--ssr', 'src/entry-server.ts'],
      ])

      expect(first!.code).not.toBe(0)
      expect(named(first!.output)).toBe(1)
      expect(second!.code, second!.output).toBe(0)
      expect(orderLinesOf(second!.output)).toEqual([])
    })

    it.each([
      ['AC-12 page a', () => jsfirstWith('')],
      ['AC-12 page g', () => jsfirstWith(`${inlineStatement()}${link(EXTERNAL)}`)],
      ['AC-12 page h', () => jsfirstWith(`${link('/layers.css')}${link(EXTERNAL)}`)],
      ['AC-46 page b', () => somePages.b()],
      ['AC-46 page c', () => somePages.c()],
      ['AC-46 page d', () => somePages.d()],
      [
        'AC-29 row b',
        () => jsfirstWith('<link rel="alternate stylesheet" title="alt" href="/reg.css">'),
      ],
    ])(
      'AC-layer-order-strict-22: %s builds with exit 0 and nothing printed from the check',
      async (_name, make) => {
        const run = await runCli(make(), combo, { plugin: OPT_IN })

        expect(run.code, run.output).toBe(0)
        expect(orderLinesOf(run.output)).toEqual([])
      },
    )
  },
)

/**
 * The fixtures of AC-layer-order-strict-24, each with what it does under the default and under
 * the opt-in.
 */
const ATOMIC_FIXTURES: readonly {
  readonly app: () => PageApp
  readonly build?: string
  readonly byDefault: { code: 'fails' | 'passes'; text: string }
  readonly name: string
  readonly optedIn: { code: 'fails' | 'passes'; text: string }
}[] = [
  {
    name: 'AC-46 row a’s page',
    app: () => somePages.a(),
    byDefault: { code: 'passes', text: viteSomeLayers({ entry: 'src/main.ts', page: PAGE }) },
    optedIn: { code: 'fails', text: viteSomeLayersError({ entry: 'src/main.ts', page: PAGE }) },
  },
  {
    name: 'AC-09’s bad page',
    app: () => bad(),
    byDefault: { code: 'fails', text: "are out of Nave's order: @layer components.consumer" },
    optedIn: { code: 'fails', text: "are out of Nave's order: @layer components.consumer" },
  },
  {
    name: 'AC-11’s library build',
    app: () => LIBRARY,
    build: LIBRARY_BUILD,
    byDefault: { code: 'passes', text: '' },
    optedIn: { code: 'fails', text: viteNoPagesError('client') },
  },
]

describe.each(MINIFIED)(
  'AC-layer-order-strict-24: the option applies the same with atomic all and used ($vite, $transformer)',
  (combo) => {
    it.each(ATOMIC_FIXTURES)('AC-layer-order-strict-24: $name', async (fixture) => {
      const results = new Map<string, Awaited<ReturnType<typeof runCli>>>()
      for (const atomic of ['all', 'used']) {
        for (const [value, plugin] of [
          ['default', `{ atomic: '${atomic}', uncheckedLayerOrder: 'warn' }`],
          ['opt-in', `{ atomic: '${atomic}', uncheckedLayerOrder: 'error' }`],
        ] as const) {
          results.set(
            `${atomic} ${value}`,
            await runCli(fixture.app(), combo, { plugin, build: fixture.build }),
          )
        }
      }
      for (const atomic of ['all', 'used']) {
        const byDefault = results.get(`${atomic} default`)!
        const optedIn = results.get(`${atomic} opt-in`)!

        expect(byDefault.code === 0, `${atomic} default: ${byDefault.output}`).toBe(
          fixture.byDefault.code === 'passes',
        )
        expect(optedIn.code === 0, `${atomic} opt-in: ${optedIn.output}`).toBe(
          fixture.optedIn.code === 'passes',
        )
        expect(byDefault.output).toContain(fixture.byDefault.text)
        expect(optedIn.output).toContain(fixture.optedIn.text)
      }
      for (const value of ['default', 'opt-in']) {
        const all = results.get(`all ${value}`)!
        const used = results.get(`used ${value}`)!

        expect(all.code).toBe(used.code)
        // The stylesheet's file name holds a hash of its text, which differs with the atoms shipped.
        expect(orderLinesOf(all.stdout).map(unhashed)).toEqual(
          orderLinesOf(used.stdout).map(unhashed),
        )
        expect(orderLinesOf(all.stderr).map(unhashed)).toEqual(
          orderLinesOf(used.stderr).map(unhashed),
        )
      }
    })

    it('AC-layer-order-strict-24: the inversion text of bad is viteInversion’s', async () => {
      const run = await runCli(bad(), combo, {
        plugin: `{ atomic: 'all', uncheckedLayerOrder: 'error' }`,
      })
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
  },
)

describe.each(MINIFIED)(
  'AC-layer-order-strict-31: the option changes no byte of a build that passes ($vite, $transformer)',
  (combo) => {
    it.each([
      ['good', pages.good],
      ['jsfirst', () => pages.jsfirst()],
    ])(
      'AC-layer-order-strict-31: %s writes byte-identical output under the default and the opt-in, holding no name of the option and no failure text',
      async (_name, make) => {
        const written = await runCli(make(), combo, { plugin: WRITTEN })
        const optedIn = await runCli(make(), combo, { plugin: OPT_IN })
        const absent = await runCli(make(), combo)

        for (const run of [written, optedIn, absent]) expect(run.code, run.output).toBe(0)
        expect(Object.keys(optedIn.dist).length).toBeGreaterThan(0)
        expect(optedIn.dist).toEqual(written.dist)
        expect(optedIn.dist).toEqual(absent.dist)
        for (const text of Object.values(optedIn.dist)) {
          expect(text).not.toContain('uncheckedLayerOrder')
          expect(text).not.toContain(FAILS)
        }
      },
    )
  },
)
