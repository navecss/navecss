/**
 * The layer order check on synthetic `.next` directories of a Next.js build, in both bundlers' key
 * shapes: the whole-reading condition (a route stops the build only on a list the check read
 * whole), the warnings grouped by reason, and what the check reads of a route (its own chain, never
 * another route's entries or the keys outside `app/`).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Printed } from './helpers/hook-run.ts'
import type { BuildSpec, KeyShape, RouteSpec } from './helpers/layer-order-next.ts'
import type { Project } from './helpers/project.ts'

import { routeManifests } from '../src/layer-order-manifests.ts'
import { nextUnreadableManifest, nextUnreadableVersion } from '../src/layer-order-texts.ts'
import {
  BOUNDARY_FILE,
  CONSUMER_FILE,
  deleteSheet,
  FIRST_FILE,
  FONTS_URL,
  goodRoute,
  LATE_FILE,
  LAYERS_FILE,
  nextBuild,
  OVERRIDES_FILE,
  PLAIN_FILE,
  routeListing,
  runOrderCheck,
  SHAPES,
  SILENT,
  TOKENS_FILE,
  withEntry,
  writeBuildFile,
  writeManifest,
} from './helpers/layer-order-next.ts'
import { registerParity } from './helpers/layer-order-parity.ts'
import { builtOf } from './helpers/layer-order-strict-synth-builds.ts'
import { pageCalling, registerIsolation } from './helpers/plugin-fixtures.ts'

registerIsolation()
registerParity()

const ONE_PROBLEM = 'Nave stopped the build: 1 problem, listed above.'
const EXTERNAL_FILE = 'static/chunks/external.css'
const EXTERNAL_TEXT = `@import url('${FONTS_URL}');\n@layer overrides {\n  .x {\n    color: red;\n  }\n}\n`
const PLAIN_EXTERNAL_TEXT = `@import url('${FONTS_URL}');\n.m {\n  color: red;\n}\n`
const GOOD_FIRST_FILE = 'static/chunks/good-first.css'
const GOOD_FIRST_TEXT =
  '@layer tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, overrides;\n'
const BUILD_LEVEL = /could not be read for Next\.js/u
const NOT_CHECKED = /the layer order was not checked on/u

/**
 * Each warning's own fix, a phrase no other warning holds.
 */
const FIX = {
  some: "the first import of each one's root layout",
  other: "the first import of each route's root layout",
  external: '<link rel="stylesheet"',
  missing: 'Run next build again',
} as const

/**
 * Builds the app and runs the check on it.
 */
async function run(
  shape: KeyShape,
  routes: readonly RouteSpec[],
  prepare: (project: Project) => void = () => {},
  sheets: BuildSpec['sheets'] = {},
): Promise<Printed> {
  const project = await nextBuild({
    shape,
    routes,
    sheets: { [GOOD_FIRST_FILE]: GOOD_FIRST_TEXT, ...sheets },
  })
  prepare(project)
  return await runOrderCheck(project)
}

/**
 * Expects the build to stop once, with one message that names the route, the layer and the
 * stylesheet, and returns it.
 */
function expectStopped(printed: Printed, route: string, layer: string, stylesheet: string): string {
  expect(printed.error?.message).toBe(ONE_PROBLEM)
  expect(printed.errors).toHaveLength(1)
  const [message = ''] = printed.errors
  expect(message).toContain(`route ${route} `)
  expect(message).toContain(`@layer ${layer} is registered in ${stylesheet}`)
  expect(printed.warnings).toEqual([])
  return message
}

/**
 * Expects no failure and exactly one warning, and returns it.
 */
function expectWarned(printed: Printed): string {
  expect(printed.error).toBeUndefined()
  expect(printed.errors).toEqual([])
  expect(printed.warnings).toHaveLength(1)
  const [warning = ''] = printed.warnings
  expect(warning).toMatch(NOT_CHECKED)
  expect(warning).not.toMatch(BUILD_LEVEL)
  return warning
}

/**
 * Expects the warning to hold its own fix and none of the other three.
 */
function expectOnlyFix(warning: string, own: keyof typeof FIX): void {
  for (const [name, fix] of Object.entries(FIX)) {
    expect(warning.includes(fix), `the ${own} warning, fix of ${name}`).toBe(name === own)
  }
}

const good = (): RouteSpec => goodRoute('ok')

describe('AC-layer-order-guard-15: the whole-reading condition', () => {
  describe.each(SHAPES)('%s keys', (shape) => {
    it('AC-layer-order-guard-15: row a, an inverted route stops the build naming the route, the stylesheet and the layer', async () => {
      const printed = await run(shape, [
        good(),
        routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE]),
      ])

      const message = expectStopped(printed, '/shop', 'overrides', OVERRIDES_FILE)
      expect(message.indexOf('@layer overrides')).toBeLessThan(message.indexOf(OVERRIDES_FILE))
      expect(message).toContain('the first import of app/layout')
    })

    it('AC-layer-order-guard-15: row a, the message names the root layout of a route group', async () => {
      const route: RouteSpec = {
        dir: '(shop)/shop',
        entries: {
          '(shop)/layout': [OVERRIDES_FILE, LAYERS_FILE],
          '(shop)/shop/page': [PLAIN_FILE],
        },
      }
      const printed = await run(shape, [good(), route])

      expect(expectStopped(printed, '/shop', 'overrides', OVERRIDES_FILE)).toContain(
        'the first import of app/(shop)/layout',
      )
    })

    it('AC-layer-order-guard-15: row b, the first file deleted gives the missing-file warning and no failure', async () => {
      const printed = await run(
        shape,
        [good(), routeListing('shop', [FIRST_FILE, OVERRIDES_FILE, LAYERS_FILE])],
        (project) => deleteSheet(project, FIRST_FILE),
      )

      const warning = expectWarned(printed)
      expect(warning).toContain(`1 App Router route: /shop (${FIRST_FILE})`)
      expect(warning).toContain('not in .next')
      expect(warning).toContain('Run next build again')
      expect(warning).toMatch(
        /report it to @navecss\/prune with this output and your Next\.js version/u,
      )
      expectOnlyFix(warning, 'missing')
    })

    it('AC-layer-order-guard-15: row b control, the same route with the file present is an inversion that fails', async () => {
      const printed = await run(shape, [
        good(),
        routeListing('shop', [FIRST_FILE, OVERRIDES_FILE, LAYERS_FILE]),
      ])

      expect(expectStopped(printed, '/shop', 'overrides', OVERRIDES_FILE)).toContain(
        'the first import of app/layout',
      )
    })

    it('AC-layer-order-guard-15: row c, a file deleted after the inversion and after all seven registered still fails', async () => {
      const printed = await run(
        shape,
        [good(), routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE, LATE_FILE])],
        (project) => deleteSheet(project, LATE_FILE),
      )

      expect(expectStopped(printed, '/shop', 'overrides', OVERRIDES_FILE)).toContain(
        'the first import of app/layout',
      )
    })

    it.each([
      ['template', 'template', [OVERRIDES_FILE, LAYERS_FILE]],
      ['loading boundary', 'loading', [OVERRIDES_FILE, LAYERS_FILE]],
      ['parallel-route slot', '@modal/page', [OVERRIDES_FILE, LAYERS_FILE]],
      ['error boundary', 'error', [LAYERS_FILE]],
      ['not-found boundary', 'not-found', [LAYERS_FILE]],
    ])(
      'AC-layer-order-guard-15: row d, a %s whose stylesheet registers a layer warns and does not fail',
      async (_kind, name, page) => {
        const route = withEntry(routeListing('shop', page), name, [CONSUMER_FILE])
        const printed = await run(shape, [good(), route])

        const warning = expectWarned(printed)
        expect(warning).toContain(`1 App Router route: /shop (app/shop/${name})`)
        expect(warning).toContain(
          "Make @navecss/core/layers the first import of each route's root layout.",
        )
        expect(warning).toContain(
          "open that stylesheet with @import url('@navecss/core/layers'); too",
        )
        expectOnlyFix(warning, 'other')
      },
    )

    it.each(['error', 'not-found'])(
      'AC-layer-order-guard-15: row d, the same %s beside a page out of order fails as row a and lists nothing',
      async (name) => {
        const inverted = routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE])
        const printed = await run(shape, [good(), withEntry(inverted, name, [CONSUMER_FILE])])

        expect(expectStopped(printed, '/shop', 'overrides', OVERRIDES_FILE)).toContain(
          'the first import of app/layout',
        )
        expect(printed.warnings).toEqual([])
      },
    )

    it('AC-layer-order-guard-15: row d control, the same chain with no extra entry fails', async () => {
      const printed = await run(shape, [
        good(),
        routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE]),
      ])

      expect(expectStopped(printed, '/shop', 'overrides', OVERRIDES_FILE)).toContain(
        'the first import of app/layout',
      )
    })

    it('AC-layer-order-guard-15: row d, a route with no Nave CSS whose loading boundary lists a stylesheet with no layer passes and prints nothing', async () => {
      const route = withEntry(routeListing('shop', [PLAIN_FILE]), 'loading', [BOUNDARY_FILE])
      const printed = await run(shape, [good(), route])

      expect(printed).toEqual(SILENT)
    })

    it('AC-layer-order-guard-15: row m, a route whose only stylesheet opens with an external @import and registers none of the seven warns once with the external reason and never fails', async () => {
      const printed = await run(shape, [good(), routeListing('shop', [EXTERNAL_FILE])], () => {}, {
        [EXTERNAL_FILE]: PLAIN_EXTERNAL_TEXT,
      })

      const warning = expectWarned(printed)
      expect(warning).toContain(`1 App Router route: /shop (${FONTS_URL})`)
      expectOnlyFix(warning, 'external')
    })

    it('AC-layer-order-guard-15: row m control, the same route without the @import passes and prints nothing', async () => {
      const printed = await run(shape, [good(), routeListing('shop', [EXTERNAL_FILE])], () => {}, {
        [EXTERNAL_FILE]: PLAIN_EXTERNAL_TEXT.replace(`@import url('${FONTS_URL}');\n`, ''),
      })

      expect(printed).toEqual(SILENT)
    })

    it.each([
      ['inverted', [OVERRIDES_FILE, CONSUMER_FILE]],
      ['in order', [CONSUMER_FILE, OVERRIDES_FILE]],
    ])(
      'AC-layer-order-guard-15: row e, a chain that registers only consumer and overrides (%s) warns and does not fail',
      async (_order, files) => {
        const printed = await run(shape, [good(), routeListing('shop', files)])

        const warning = expectWarned(printed)
        expect(warning).toContain('1 App Router route: /shop.')
        expect(warning).toContain(
          "Make @navecss/core/layers the first import of each one's root layout",
        )
        expectOnlyFix(warning, 'some')
      },
    )

    it('AC-layer-order-guard-15: row e control, the same inverted chain with the seven names added after it fails', async () => {
      const printed = await run(shape, [
        good(),
        routeListing('shop', [OVERRIDES_FILE, CONSUMER_FILE, LAYERS_FILE]),
      ])

      expect(expectStopped(printed, '/shop', 'overrides', OVERRIDES_FILE)).toContain(
        'the first import of app/layout',
      )
    })

    it('AC-layer-order-guard-15: row f, a route that registers none of the seven passes and prints nothing', async () => {
      const printed = await run(shape, [good(), routeListing('shop', [PLAIN_FILE])])

      expect(printed).toEqual(SILENT)
    })

    it('AC-layer-order-guard-15: row f2, entries that list no stylesheet (any kind) pass and print nothing', async () => {
      let route = routeListing('shop', [])
      for (const name of ['loading', 'error', 'template', 'not-found', '@modal/page']) {
        route = withEntry(route, name, [])
      }
      const printed = await run(shape, [good(), route])

      expect(printed).toEqual(SILENT)
    })

    it('AC-layer-order-guard-15: row g, a whole good route with its first file deleted gives the row b warning', async () => {
      const printed = await run(
        shape,
        [good(), routeListing('shop', [GOOD_FIRST_FILE, PLAIN_FILE])],
        (project) => deleteSheet(project, GOOD_FIRST_FILE),
      )

      const warning = expectWarned(printed)
      expect(warning).toContain(`1 App Router route: /shop (${GOOD_FIRST_FILE})`)
      expectOnlyFix(warning, 'missing')
    })

    it('AC-layer-order-guard-15: row h, a whole good route passes and prints nothing', async () => {
      const printed = await run(shape, [
        good(),
        routeListing('shop', [GOOD_FIRST_FILE, PLAIN_FILE]),
      ])

      expect(printed).toEqual(SILENT)
    })

    it('AC-layer-order-guard-15: row i, three routes broken the same way give one warning listing all three with the plural noun', async () => {
      const routes = ['one', 'two', 'three'].map((dir) =>
        routeListing(dir, [FIRST_FILE, OVERRIDES_FILE, LAYERS_FILE]),
      )
      const printed = await run(shape, [good(), ...routes], (project) =>
        deleteSheet(project, FIRST_FILE),
      )

      const warning = expectWarned(printed)
      expect(warning).toContain('3 App Router routes: ')
      for (const dir of ['one', 'two', 'three'])
        expect(warning).toContain(`/${dir} (${FIRST_FILE})`)
      expectOnlyFix(warning, 'missing')
    })

    it('AC-layer-order-guard-15: row i, one route broken the same way uses the singular', async () => {
      const printed = await run(
        shape,
        [good(), routeListing('one', [FIRST_FILE, OVERRIDES_FILE, LAYERS_FILE])],
        (project) => deleteSheet(project, FIRST_FILE),
      )

      const warning = expectWarned(printed)
      expect(warning).toContain('1 App Router route: /one')
      expect(warning).not.toContain('routes:')
    })

    it("AC-layer-order-guard-15: row j, routes broken by row b and by row e give two warnings, each listing its own routes and never the other reason's", async () => {
      const printed = await run(
        shape,
        [
          good(),
          routeListing('lost', [FIRST_FILE, OVERRIDES_FILE, LAYERS_FILE]),
          routeListing('gone', [FIRST_FILE, OVERRIDES_FILE, LAYERS_FILE]),
          routeListing('some', [OVERRIDES_FILE, CONSUMER_FILE]),
        ],
        (project) => deleteSheet(project, FIRST_FILE),
      )

      expect(printed.error).toBeUndefined()
      expect(printed.errors).toEqual([])
      expect(printed.warnings).toHaveLength(2)
      const some = printed.warnings.find((text) => text.includes(FIX.some)) ?? ''
      const missing = printed.warnings.find((text) => text.includes(FIX.missing)) ?? ''
      expect(some).toContain('1 App Router route: /some.')
      expect(some).not.toMatch(/\/lost|\/gone/u)
      expect(missing).toContain('2 App Router routes: ')
      expect(missing).toContain('/lost (')
      expect(missing).toContain('/gone (')
      expect(missing).not.toContain('/some')
      expectOnlyFix(some, 'some')
      expectOnlyFix(missing, 'missing')
    })

    it('AC-layer-order-guard-15: row k, a route that registers only the two token layers passes and prints nothing', async () => {
      const printed = await run(shape, [good(), routeListing('shop', [TOKENS_FILE])])

      expect(printed).toEqual(SILENT)
    })

    it('AC-layer-order-guard-15: row l, an external @import ahead of the seven warns with the URL and the link fix, and does not fail', async () => {
      const printed = await run(
        shape,
        [good(), routeListing('shop', [EXTERNAL_FILE, LAYERS_FILE])],
        () => {},
        { [EXTERNAL_FILE]: EXTERNAL_TEXT },
      )

      const warning = expectWarned(printed)
      expect(warning).toContain(`1 App Router route: /shop (${FONTS_URL})`)
      expect(warning).toContain('<link rel="stylesheet" href="..."> in the root layout\'s <head>')
      expect(warning).not.toContain('<style')
      expect(warning).not.toMatch(/next build/iu)
      expectOnlyFix(warning, 'external')
    })

    it('AC-layer-order-guard-15: row l, two such routes give one warning listing both', async () => {
      const printed = await run(
        shape,
        [
          good(),
          routeListing('shop', [EXTERNAL_FILE, LAYERS_FILE]),
          routeListing('cart', [EXTERNAL_FILE, LAYERS_FILE]),
        ],
        () => {},
        { [EXTERNAL_FILE]: EXTERNAL_TEXT },
      )

      const warning = expectWarned(printed)
      expect(warning).toContain('2 App Router routes: ')
      expect(warning).toContain(`/shop (${FONTS_URL})`)
      expect(warning).toContain(`/cart (${FONTS_URL})`)
    })

    it('AC-layer-order-guard-15: row l control, the same stylesheet without the @import is an inversion that fails', async () => {
      const printed = await run(
        shape,
        [good(), routeListing('shop', [EXTERNAL_FILE, LAYERS_FILE])],
        () => {},
        { [EXTERNAL_FILE]: EXTERNAL_TEXT.replace(`@import url('${FONTS_URL}');\n`, '') },
      )

      expect(expectStopped(printed, '/shop', 'overrides', EXTERNAL_FILE)).toContain(
        'the first import of app/layout',
      )
    })

    it('AC-layer-order-guard-15: a relative @import that the build does not hold is a missing file, not an external one', async () => {
      const printed = await run(
        shape,
        [good(), routeListing('shop', [EXTERNAL_FILE, LAYERS_FILE])],
        () => {},
        { [EXTERNAL_FILE]: EXTERNAL_TEXT.replace(FONTS_URL, './gone.css') },
      )

      const warning = expectWarned(printed)
      expect(warning).toContain('/shop (./gone.css)')
      expectOnlyFix(warning, 'missing')
    })

    it('AC-layer-order-guard-15: every one of these is a warning and none holds the build-level text', async () => {
      const printed = await run(
        shape,
        [
          good(),
          routeListing('lost', [FIRST_FILE, OVERRIDES_FILE, LAYERS_FILE]),
          routeListing('some', [OVERRIDES_FILE, CONSUMER_FILE]),
          withEntry(routeListing('other', [OVERRIDES_FILE, LAYERS_FILE]), 'loading', [
            CONSUMER_FILE,
          ]),
          routeListing('ext', [EXTERNAL_FILE, LAYERS_FILE]),
        ],
        (project) => deleteSheet(project, FIRST_FILE),
        { [EXTERNAL_FILE]: EXTERNAL_TEXT },
      )

      expect(printed.error).toBeUndefined()
      expect(printed.errors).toEqual([])
      expect(printed.warnings).toHaveLength(4)
      for (const warning of printed.warnings) expect(warning).not.toMatch(BUILD_LEVEL)
      const owners = (['some', 'other', 'external', 'missing'] as const).map((name) =>
        printed.warnings.filter((warning) => warning.includes(FIX[name])),
      )
      expect(owners.map((found) => found.length)).toEqual([1, 1, 1, 1])
    })
  })
})

describe('AC-layer-order-guard-15: key shapes the check cannot place', () => {
  describe.each(SHAPES)('%s keys', (shape) => {
    it.each([
      ['a root that holds no project', '[project]/elsewhere/app/shop/page'],
      ['an absolute path of another project', '/somewhere/else/app/shop/page'],
      ['a relative path', 'app/shop/page'],
    ])(
      'AC-layer-order-guard-15: entries keyed by %s are a list the check does not read, so its file is named and the build-level warning fires beside it',
      async (_name, key) => {
        const route = routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE])
        const spec: BuildSpec = { shape, routes: [route], version: '16.4.1' }
        const project = await nextBuild(spec)
        writeManifest(project, spec, route, {
          [key]: [{ path: OVERRIDES_FILE }, { path: LAYERS_FILE }],
        })
        const printed = await runOrderCheck(project)

        expect(printed.error).toBeUndefined()
        expect(printed.errors).toEqual([])
        expect(printed.warnings).toEqual([
          nextUnreadableManifest(
            ['server/app/shop/page_client-reference-manifest.js'],
            '.next',
            '16.4.1',
          ),
          nextUnreadableVersion('16.4.1'),
        ])
      },
    )
  })
})

describe('AC-layer-order-guard-15: a manifest the check reads only in part', () => {
  describe.each(SHAPES)('%s keys', (shape) => {
    it('AC-layer-order-guard-15: an item with no path is an unreadable entry, so the route is listed and the build is not stopped', async () => {
      const route = routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE])
      const spec: BuildSpec = { shape, routes: [route] }
      const project = await nextBuild(spec)
      const file = path.join(project.dir, '.next/server/app/shop/page_client-reference-manifest.js')
      const text = readFileSync(file, 'utf8')
      const changed = text.replace(`"path":"${OVERRIDES_FILE}"`, () => `"href":"${OVERRIDES_FILE}"`)
      expect(changed, 'the manifest names the stylesheet by path').not.toBe(text)
      writeFileSync(file, changed)
      const printed = await runOrderCheck(project)

      expect(printed.error).toBeUndefined()
      expect(printed.errors).toEqual([])
      expect(printed.warnings).toHaveLength(1)
      expect(printed.warnings[0]).toContain(
        'the layer order was not checked on 1 App Router route: /shop ((an item with no path: ',
      )
      expect(printed.warnings[0]).toContain('Next.js lists a stylesheet for each that is not in')
    })

    it('AC-layer-order-guard-28: a manifest that cannot be run still gives the build-level warning', async () => {
      const route = goodRoute('one')
      const spec: BuildSpec = { shape, routes: [route], version: '16.4.1' }
      const project = await nextBuild(spec)
      writeBuildFile(
        project,
        'server/app/one/page_client-reference-manifest.js',
        'not a script (\n',
      )
      const printed = await runOrderCheck(project)

      expect(printed.errors).toEqual([])
      expect(printed.warnings).toHaveLength(2)
      expect(printed.warnings[0]).toContain('server/app/one/page_client-reference-manifest.js')
      expect(printed.warnings[1]).toContain('the layer order could not be read for Next.js 16.4.1')
    })
  })
})

/**
 * The nested app of AC-layer-order-guard-16: each route in its own root layout group, `nested` with
 * a root layout that imports the overrides first and a nested layout that imports Nave's layers.
 */
function chainRoutes(): { good: RouteSpec; nested: RouteSpec } {
  return {
    nested: {
      dir: '(n)/nested',
      entries: {
        '(n)/layout': [OVERRIDES_FILE],
        '(n)/nested/layout': [LAYERS_FILE],
        '(n)/nested/page': [PLAIN_FILE],
      },
    },
    good: {
      dir: '(g)/good',
      entries: { '(g)/layout': [LAYERS_FILE], '(g)/good/page': [PLAIN_FILE] },
    },
  }
}

describe('AC-layer-order-guard-16: a route reads its own chain, in layout order', () => {
  describe.each(SHAPES)('%s keys', (shape) => {
    it('AC-layer-order-guard-16: the entries read for nested are the root layout, the nested layout and the page, in order', async () => {
      const { good, nested } = chainRoutes()
      const project = await nextBuild({ shape, routes: [nested, good] })

      const route = routeManifests(project.dir, '.next').find((found) => found.route === '/nested')
      const listing = route?.chain.filter((entry) => entry.files.length > 0)

      expect(route?.chain.map((entry) => entry.entry)).toEqual([
        'app/layout',
        'app/(n)/layout',
        'app/(n)/nested/layout',
        'app/(n)/nested/page',
      ])
      expect(listing?.map((entry) => entry.entry)).toEqual([
        'app/(n)/layout',
        'app/(n)/nested/layout',
        'app/(n)/nested/page',
      ])
      // The files, in the order the entries list them, are the root layout's, the nested layout's and the page's.
      expect([...new Set(route?.chain.flatMap((entry) => entry.files))]).toEqual([
        OVERRIDES_FILE,
        LAYERS_FILE,
        PLAIN_FILE,
      ])
      // Webpack lists each entry's own files; Turbopack lists each one's with those above it.
      const lists =
        shape === 'webpack'
          ? [[OVERRIDES_FILE], [LAYERS_FILE], [PLAIN_FILE]]
          : [
              [OVERRIDES_FILE],
              [OVERRIDES_FILE, LAYERS_FILE],
              [OVERRIDES_FILE, LAYERS_FILE, PLAIN_FILE],
            ]
      expect(listing?.map((entry) => entry.files)).toEqual(lists)
    })

    it('AC-layer-order-guard-16: the entries read for good hold no entry of nested or of any other route', async () => {
      const { good, nested } = chainRoutes()
      const project = await nextBuild({ shape, routes: [nested, good] })

      const route = routeManifests(project.dir, '.next').find((found) => found.route === '/good')
      const names = route?.chain.map((entry) => entry.entry)

      expect(names).toEqual([
        'app/layout',
        'app/(g)/layout',
        'app/(g)/good/layout',
        'app/(g)/good/page',
      ])
      expect([...new Set(route?.chain.flatMap((entry) => entry.files))]).toEqual([
        LAYERS_FILE,
        PLAIN_FILE,
      ])
      expect(route?.others).toEqual([])
    })

    it('AC-layer-order-guard-16: control, the manifest of good lists no entry of nested, on either bundler', async () => {
      const { good, nested } = chainRoutes()
      const project = await nextBuild({ shape, routes: [nested, good] })
      const text = readFileSync(
        `${project.dir}/.next/server/app/(g)/good/page_client-reference-manifest.js`,
        'utf8',
      )

      expect(text.includes('(n)/nested/layout')).toBe(false)
    })

    it('AC-layer-order-guard-16: keys outside app/ are not read', async () => {
      const { good, nested } = chainRoutes()
      const project = await nextBuild({ shape, routes: [nested, good] })

      for (const route of routeManifests(project.dir, '.next')) {
        for (const entry of [...route.chain, ...route.others]) {
          expect(entry.entry.startsWith('app/')).toBe(true)
          expect(entry.entry).not.toContain('node_modules')
        }
      }
    })

    it('AC-layer-order-guard-16: on synthetic manifests, good passes and nested fails the build (its root layout imports overrides first; the real nested app builds green, AC-layer-order-guard-14)', async () => {
      const { good, nested } = chainRoutes()
      const printed = await run(shape, [nested, good])

      expect(expectStopped(printed, '/nested', 'overrides', OVERRIDES_FILE)).toContain(
        'the first import of app/(n)/layout',
      )
      expect(printed.errors.join('\n')).not.toContain('/good')
    })

    it('AC-layer-order-guard-16: control, good alone passes and prints nothing', async () => {
      const printed = await run(shape, [chainRoutes().good])

      expect(printed).toEqual(SILENT)
    })
  })
})

describe('AC-layer-order-guard-34: a route whose manifest lists no stylesheet passes silently', () => {
  describe.each(SHAPES)('%s keys', (shape) => {
    it('AC-layer-order-guard-34: a user route whose entryCSSFiles holds no entry passes silently', async () => {
      const route = routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE])
      const spec: BuildSpec = { shape, routes: [good(), route] }
      const project = await nextBuild(spec)
      writeManifest(project, spec, route, {})

      expect(await runOrderCheck(project)).toEqual(SILENT)
    })

    it('AC-layer-order-guard-34: the built-in routes pass silently and are never named', async () => {
      const printed = await run(shape, [
        good(),
        { dir: '_global-error', entries: {} },
        { dir: '_not-found', entries: { '_not-found/page': [PLAIN_FILE] } },
      ])

      expect(printed).toEqual(SILENT)
    })

    it('AC-layer-order-guard-34: a built-in key carrying an inverted list is not read', async () => {
      const spec: BuildSpec = {
        shape,
        routes: [good(), { dir: '_global-error', entries: {} }],
        builtInFiles: [OVERRIDES_FILE, LAYERS_FILE],
      }
      const project = await nextBuild(spec)

      expect(await runOrderCheck(project)).toEqual(SILENT)
    })

    it('AC-layer-order-guard-34: control, the same list under a user route key fails', async () => {
      const printed = await run(shape, [
        good(),
        routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE]),
      ])

      expect(expectStopped(printed, '/shop', 'overrides', OVERRIDES_FILE)).toContain(
        'the first import of app/layout',
      )
    })

    it('AC-layer-order-guard-34: a build with a user route that fails is not made to name a built-in route', async () => {
      const printed = await run(shape, [
        routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE]),
        { dir: '_not-found', entries: { '_not-found/page': [OVERRIDES_FILE, LAYERS_FILE] } },
      ])

      expect(expectStopped(printed, '/shop', 'overrides', OVERRIDES_FILE)).toContain(
        'the first import of app/layout',
      )
      expect(printed.errors.join('\n')).not.toContain('_not-found')
    })
  })
})

describe('AC-layer-order-guard-47: an entry of another kind that lists no stylesheet, or only one that registers none of Nave’s names, is ignored', () => {
  describe.each(SHAPES)('%s keys', (shape) => {
    it.each(['template', 'loading', 'error', 'not-found', '@modal/page'])(
      'AC-layer-order-guard-47: a %s entry with entryCSSFiles [] passes silently',
      async (name) => {
        const route = withEntry(routeListing('shop', [PLAIN_FILE]), name, [])
        const printed = await run(shape, [good(), route])

        expect(printed).toEqual(SILENT)
      },
    )

    it.each(['template', 'loading', 'error', 'not-found', '@modal/page'])(
      'AC-layer-order-guard-47: a %s entry whose stylesheet registers no layer passes silently',
      async (name) => {
        const route = withEntry(routeListing('shop', [PLAIN_FILE]), name, [BOUNDARY_FILE])
        const printed = await run(shape, [good(), route])

        expect(printed).toEqual(SILENT)
      },
    )

    it.each(['template', 'loading', 'error', 'not-found', '@modal/page'])(
      'AC-layer-order-guard-47: control, the same %s entry whose stylesheet registers a layer, ahead of a page that registers all seven, warns once, naming the route and the entry, and does not fail',
      async (name) => {
        const route = withEntry(routeListing('shop', [LAYERS_FILE]), name, [CONSUMER_FILE])
        const printed = await run(shape, [good(), route])

        const warning = expectWarned(printed)
        expect(warning).toContain(`/shop (app/shop/${name})`)
      },
    )

    it('AC-layer-order-guard-47: the built-in /_not-found with a whole reading passes silent and names no built-in route', async () => {
      const printed = await run(shape, [
        {
          dir: '_not-found',
          entries: { '_not-found/layout': [LAYERS_FILE], '_not-found/page': [PLAIN_FILE] },
        },
        good(),
      ])

      expect(printed).toEqual(SILENT)
    })
  })
})

describe('AC-layer-order-guard-17: the Pages Router is not read, the App Router beside it is', () => {
  const PAGES_MANIFEST = 'server/pages-manifest.json'

  it.each(SHAPES)(
    'AC-layer-order-guard-17: a Pages Router-only build (no App Router manifest, Nave atoms in its CSS) passes and prints nothing (%s)',
    async (shape) => {
      const files = { 'pages/index.tsx': pageCalling("'flex'") }
      const project = await builtOf({ files, routes: [], shape })
      writeBuildFile(project, PAGES_MANIFEST, '{"/":"pages/index.js"}\n')

      expect(await runOrderCheck(project)).toEqual(SILENT)
    },
  )

  it.each(SHAPES)(
    'AC-layer-order-guard-17: in a mixed build the failure names the App Router route only (%s)',
    async (shape) => {
      const project = await nextBuild({
        shape,
        routes: [good(), routeListing('shop', [OVERRIDES_FILE, LAYERS_FILE])],
      })
      writeBuildFile(project, PAGES_MANIFEST, '{"/legacy":"pages/legacy.js"}\n')
      writeBuildFile(project, 'server/pages/legacy.js', 'module.exports = {}\n')
      const printed = await runOrderCheck(project)

      expect(printed.errors).toHaveLength(1)
      expect(printed.errors[0]).toContain('route /shop ')
      expect([...printed.errors, ...printed.warnings].join('\n')).not.toContain('/legacy')
    },
  )
})
