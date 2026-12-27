/* eslint-disable unicorn/consistent-function-scoping, unicorn/no-array-callback-reference -- table-driven and mutant checks that read better whole */
/**
 * Under `uncheckedLayerOrder: 'error'`, a manifest file the check cannot read, or from which it
 * takes no route, stops the build naming the file while the routes it can read are still checked;
 * the build-level case stops once with no route; and a list that reads as empty beside a route
 * that registers all seven stays a stated residual. Each row doctors a synthetic build in both
 * bundlers' key shapes.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Project } from './helpers/project.ts'

import { nextUnreadableManifestStop, nextUnreadableVersionStop } from '../src/layer-order-stops.ts'
import { nextUnreadableManifest, nextUnreadableVersion } from '../src/layer-order-texts.ts'
import { checkLayerOrder } from '../src/layer-order.ts'
import { writeBuildCss } from './helpers/build-output.ts'
import {
  goodRoute,
  LAYERS_FILE,
  nextBuild,
  OVERRIDES_FILE,
  PLAIN_FILE,
  routeListing,
  SHAPES,
  writeBuildFile,
  writeManifest,
} from './helpers/layer-order-next.ts'
import { registerParity } from './helpers/layer-order-parity.ts'
import {
  emptiedBuild,
  lockManifest,
  MANIFEST,
  NEXT_VERSION,
  PLAIN_CSS,
  plantRouteHandlerManifest,
  refuseManifest,
  renameKey,
} from './helpers/layer-order-strict-synth-builds.ts'
import {
  DEFAULT_SHAPES,
  EMPTY,
  errorsOf,
  expectRecord,
  GOOD_FIRST_TEXT,
  inversionOf,
  runRecorded,
  stoppedWith,
  STRICT,
  warnedWith,
  warningsOf,
} from './helpers/layer-order-strict-synth.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'

registerIsolation()
registerParity()

const DIST = '.next'
const FILE = (dir: string): string => `server/app/${dir}/${MANIFEST}`
const INVERTED = [OVERRIDES_FILE, LAYERS_FILE]
const FIXTURE = path.join(import.meta.dirname, 'fixtures/shared-runs')
const FROZEN = readFileSync(path.join(FIXTURE, 'page_client-reference-manifest.js.txt'), 'utf8')
const FROZEN_ROUTE = '[locale]/shop/[id]'
const FROZEN_SHEETS = [
  'static/chunks/3-677620qnrau.css',
  'static/chunks/1-q4dqwi-q9bu.css',
  'static/chunks/1bvra1bb5ozi2.css',
]
const manifestStop = (...dirs: string[]): string =>
  nextUnreadableManifestStop(dirs.map(FILE), DIST, NEXT_VERSION)
const manifestWarning = (...dirs: string[]): string =>
  nextUnreadableManifest(dirs.map(FILE), DIST, NEXT_VERSION)

describe.each(SHAPES)('%s keys', (shape) => {
  describe('AC-layer-order-strict-09: a manifest file the check cannot read, or takes no route from, stops the build naming the file', () => {
    it('AC-layer-order-strict-09: row a, one file refused beside a route read whole stops once naming the file, the stop line counting 1', async () => {
      const project = await nextBuild({
        shape,
        routes: [goodRoute('ok'), routeListing('shop', INVERTED)],
      })
      refuseManifest(project, 'shop')

      expect(await runRecorded(project, STRICT)).toEqual(stoppedWith([manifestStop('shop')]))
      expectRecord(await runRecorded(project, {}), warnedWith([manifestWarning('shop')]))
    })

    it('AC-layer-order-strict-09: row b, one file refused and the read route inverted stops with the inversion and the file, counting 2', async () => {
      const project = await nextBuild({
        shape,
        routes: [routeListing('one', INVERTED), routeListing('two', [PLAIN_FILE])],
      })
      refuseManifest(project, 'two')

      expect(await runRecorded(project, STRICT)).toEqual(
        stoppedWith([inversionOf('/one'), manifestStop('two')]),
      )
      const defaults = await runRecorded(project, {})
      expect(errorsOf(defaults)).toEqual([inversionOf('/one')])
      expect(warningsOf(defaults)).toEqual([manifestWarning('two')])
    })

    it('AC-layer-order-strict-09: row c, two files refused give one stop naming both, counting 1', async () => {
      const project = await nextBuild({
        shape,
        routes: [goodRoute('ok'), routeListing('one', INVERTED), routeListing('two', INVERTED)],
      })
      refuseManifest(project, 'one')
      refuseManifest(project, 'two')

      expect(await runRecorded(project, STRICT)).toEqual(stoppedWith([manifestStop('one', 'two')]))
    })

    it('AC-layer-order-strict-09: row d, the only own file refused stops with the file and the build-level case, counting 2', async () => {
      const project = await nextBuild({ shape, routes: [routeListing('shop', INVERTED)] })
      refuseManifest(project, 'shop')
      const recorded = await runRecorded(project, STRICT)

      expect(errorsOf(recorded)).toHaveLength(2)
      expect(errorsOf(recorded)).toContain(manifestStop('shop'))
      expect(errorsOf(recorded)).toContain(nextUnreadableVersionStop(NEXT_VERSION))
      expect(warningsOf(recorded)).toEqual([])
      expect(recorded.outcome).toMatchObject({
        message: 'Nave stopped the build: 2 problems, listed above.',
      })
      const defaults = await runRecorded(project, {})
      expect(warningsOf(defaults)).toEqual([
        manifestWarning('shop'),
        nextUnreadableVersion(NEXT_VERSION),
      ])
    })

    it('AC-layer-order-strict-09: row e, every file read resolves with nothing printed, and its inverted variant stops on the inversion alone', async () => {
      const read = await nextBuild({ shape, routes: [goodRoute('ok'), goodRoute('shop')] })
      expect(await runRecorded(read, STRICT)).toEqual(EMPTY)

      const inverted = await nextBuild({
        shape,
        routes: [goodRoute('ok'), routeListing('shop', INVERTED)],
      })
      expect(await runRecorded(inverted, STRICT)).toEqual(stoppedWith([inversionOf('/shop')]))
    })

    it('AC-layer-order-strict-09: row f, a refused file of Next.js’s own route is named nowhere', async () => {
      const project = await nextBuild({
        shape,
        routes: [goodRoute('ok'), routeListing('_not-found', [PLAIN_FILE])],
      })
      refuseManifest(project, '_not-found')

      expect(await runRecorded(project, STRICT)).toEqual(EMPTY)
      expect(await runRecorded(project, {})).toEqual(EMPTY)
    })

    it('AC-layer-order-strict-09: row g, a page manifest of the project’s own that reads as data and holds no page key stops naming the file, counting 1', async () => {
      const project = await nextBuild({
        shape,
        routes: [goodRoute('ok'), routeListing('shop', [PLAIN_FILE])],
      })
      renameKey(project, 'shop')

      expect(await runRecorded(project, STRICT)).toEqual(stoppedWith([manifestStop('shop')]))
      for (const [, config] of DEFAULT_SHAPES) {
        expect(await runRecorded(project, config)).toEqual(warnedWith([manifestWarning('shop')]))
      }
    })

    it('AC-layer-order-strict-09: row h, a route handler’s manifest file that holds no page key resolves with nothing printed', async () => {
      const project = await nextBuild({ shape, routes: [goodRoute('ok')] })
      plantRouteHandlerManifest(project)

      expect(await runRecorded(project, STRICT)).toEqual(EMPTY)
      expect(await runRecorded(project, {})).toEqual(EMPTY)
    })

    it('AC-layer-order-strict-09: row i, the frozen Next.js 16.5.1 Turbopack manifest, every stylesheet it lists written in order, resolves with nothing printed', async () => {
      const project = await frozenBuild(shape, false)

      expect(await runRecorded(project, STRICT)).toEqual(EMPTY)
      expect(await runRecorded(project, {})).toEqual(EMPTY)
    })

    it('AC-layer-order-strict-09: row i control, the same manifest with an inverted first stylesheet is read and stops on the inversion', async () => {
      const project = await frozenBuild(shape, true)
      const recorded = await runRecorded(project, STRICT)

      expect(errorsOf(recorded)).toHaveLength(1)
      expect(errorsOf(recorded)[0]).toContain('route /[locale]/shop/[id] ')
      expect(errorsOf(recorded)[0]).toContain(
        `@layer overrides is registered in ${FROZEN_SHEETS[0]}`,
      )
    })

    it.skipIf(process.getuid?.() === 0)(
      'AC-layer-order-strict-09: a file the process may not open is named, as a file it could not read',
      async () => {
        const project = await nextBuild({
          shape,
          routes: [goodRoute('ok'), routeListing('shop', INVERTED)],
        })
        const restore = lockManifest(project, 'shop')
        try {
          expect(await runRecorded(project, STRICT)).toEqual(stoppedWith([manifestStop('shop')]))
        } finally {
          restore()
        }
      },
    )

    it('AC-layer-order-strict-09: a row a to d fixture under the default keeps the warnings and never stops', async () => {
      const project = await nextBuild({
        shape,
        routes: [goodRoute('ok'), routeListing('shop', INVERTED)],
      })
      refuseManifest(project, 'shop')

      for (const [, config] of DEFAULT_SHAPES) {
        expect(await runRecorded(project, config)).toEqual(warnedWith([manifestWarning('shop')]))
      }
    })
  })

  describe('AC-layer-order-strict-10: the build-level case stops once, with no route', () => {
    const two = (): ReturnType<typeof goodRoute>[] => [goodRoute('one'), goodRoute('two')]

    it('AC-layer-order-strict-10: the real build resolves with nothing printed', async () => {
      const project = await nextBuild({ shape, routes: two() })

      expect(await runRecorded(project, STRICT)).toEqual(EMPTY)
    })

    it.each([
      ['emptied', '16.2.0', []],
      ['renamed', '16.5.1', ['one', 'two']],
    ] as const)(
      'AC-layer-order-strict-10: entries %s stop once with the text for the version the project resolves (%s) and list no route, beside the stop that names the files %j',
      async (how, version, unread) => {
        const project = await nextBuild({ shape, routes: two(), version })
        for (const route of two()) {
          writeManifest(
            project,
            { shape, routes: two() },
            route,
            how === 'emptied'
              ? {}
              : { '[project]/renamed/app/page': [{ path: PLAIN_FILE, inlined: false }] },
          )
        }
        const recorded = await runRecorded(project, STRICT)

        const files = unread.map(FILE)
        const isNamed = files.length > 0

        expect(recorded).toEqual(
          stoppedWith([
            ...(isNamed ? [nextUnreadableManifestStop(files, DIST, version)] : []),
            nextUnreadableVersionStop(version),
          ]),
        )
        expect(errorsOf(recorded).at(-1)).not.toMatch(/\/one|\/two|\d+ App Router routes?:/u)
        expect(errorsOf(recorded).at(-1)).toContain(`Next.js ${version}`)
        expect(await runRecorded(project, {})).toEqual(
          warnedWith([
            ...(isNamed ? [nextUnreadableManifest(files, DIST, version)] : []),
            nextUnreadableVersion(version),
          ]),
        )
      },
    )

    it('AC-layer-order-strict-10: control, an app with no Nave CSS and every manifest emptied resolves with nothing printed', async () => {
      const project = await emptiedBuild(shape, two())
      writeBuildCss(project, PLAIN_CSS)

      expect(checkLayerOrder(project.dir, DIST, 'error')).toEqual({ stops: [], warnings: [] })
    })

    it('AC-layer-order-strict-10: control, a mixed app (one route registering all seven, one none) resolves with nothing printed', async () => {
      const project = await nextBuild({
        shape,
        routes: [goodRoute('one'), routeListing('two', [PLAIN_FILE])],
      })

      expect(await runRecorded(project, STRICT)).toEqual(EMPTY)
    })
  })

  describe('AC-layer-order-strict-32: a stated residual, a list that reads as empty beside a route registering all seven passes in silence', () => {
    // Residual: a list that reads as empty cannot be told from a route with no CSS, so the opt-in
    // vouches for every route whose list the build could read. The check takes `/b` as a route
    // that lists no stylesheet and `/a` registers all seven, so nothing fires.
    const routes = [goodRoute('a'), goodRoute('b')]
    const BOTH_VALUES = [{}, STRICT]
    const READS_AS_EMPTY: readonly (readonly [string, (dir: string) => unknown])[] = [
      ['no entry in entryCSSFiles', () => ({})],
      [
        'an empty list for every entry',
        (dir) => ({ '[project]/app/layout': [], [`[project]/app/${dir}/page`]: [] }),
      ],
    ]
    /**
     * Shapes the check does not take for a route with no stylesheet: it names their file.
     */
    const NAMED: readonly (readonly [string, (dir: string) => unknown])[] = [
      [
        'entries keyed for another project',
        () => ({ '/somewhere/else/app/b/page': [{ path: LAYERS_FILE, inlined: false }] }),
      ],
      ['entryCSSFiles that is not an object', () => 'nothing'],
      [
        'lists that are not arrays',
        (dir) => ({ [`[project]/app/${dir}/page`]: { path: LAYERS_FILE, inlined: false } }),
      ],
    ]

    it.each(READS_AS_EMPTY)(
      'AC-layer-order-strict-32: a residual, %s on /b reads as a route with no stylesheet and the build resolves with nothing printed under both values',
      async (_name, doctored) => {
        const plan = { shape, routes }
        const project = await nextBuild(plan)
        writeManifest(project, plan, routes[1]!, doctored('b'))

        for (const config of BOTH_VALUES) {
          expect(await runRecorded(project, config)).toEqual(EMPTY)
        }
      },
    )

    it.each(READS_AS_EMPTY)(
      'AC-layer-order-strict-32: control, %s on both routes gives the build-level warning, and its stop under the opt-in',
      async (_name, doctored) => {
        const plan = { shape, routes }
        const project = await nextBuild(plan)
        writeManifest(project, plan, routes[0]!, doctored('a'))
        writeManifest(project, plan, routes[1]!, doctored('b'))

        expect(await runRecorded(project, STRICT)).toEqual(
          stoppedWith([nextUnreadableVersionStop(NEXT_VERSION)]),
        )
        expect(await runRecorded(project, {})).toEqual(
          warnedWith([nextUnreadableVersion(NEXT_VERSION)]),
        )
      },
    )

    it.each(NAMED)(
      'AC-layer-order-strict-32: %s on /b is a list the check does not read, and its file is named under both values',
      async (_name, doctored) => {
        const plan = { shape, routes }
        const project = await nextBuild(plan)
        writeManifest(project, plan, routes[1]!, doctored('b'))

        expect(await runRecorded(project, STRICT)).toEqual(stoppedWith([manifestStop('b')]))
        expect(await runRecorded(project, {})).toEqual(warnedWith([manifestWarning('b')]))
      },
    )
  })
})

/**
 * A build whose one App Router route is the frozen manifest, beside a route read whole, with every
 * stylesheet the manifest lists written holding Nave's seven-name statement first and nothing out
 * of order; `isInverted` makes the first one register `overrides` ahead of the others instead.
 */
async function frozenBuild(shape: 'turbopack' | 'webpack', isInverted: boolean): Promise<Project> {
  const project = await nextBuild({ shape, routes: [goodRoute('ok')] })
  writeBuildFile(project, `server/app/${FROZEN_ROUTE}/${MANIFEST}`, FROZEN)
  const [first = '', second = '', third = ''] = FROZEN_SHEETS
  writeBuildFile(
    project,
    first,
    isInverted ? '@layer overrides {\n  .o {\n    color: red;\n  }\n}\n' : GOOD_FIRST_TEXT,
  )
  writeBuildFile(project, second, isInverted ? GOOD_FIRST_TEXT : PLAIN_CSS)
  writeBuildFile(project, third, PLAIN_CSS)
  return project
}
