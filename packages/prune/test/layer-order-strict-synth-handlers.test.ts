/* eslint-disable unicorn/consistent-function-scoping -- table-driven checks that read better whole */
/**
 * Under `uncheckedLayerOrder: 'error'` a route handler's manifest file counts for nothing: Next.js
 * lists no page's stylesheets in it, so a build ends as it would had it not been written. The
 * other rows pin which files the check reads as a page's, which `page` files it sees in the
 * project, and how the no-record path prints its stops. Each runs on a synthetic build with every
 * channel recorded, in both bundlers' key shapes.
 */
import { mkdirSync, renameSync, symlinkSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Project } from './helpers/project.ts'

import {
  NEXT_INLINE_CSS_STOP,
  nextNoManifestStop,
  nextSomeLayersStop,
  nextUnreadableManifestStop,
} from '../src/layer-order-stops.ts'
import { nextUnreadableManifest, nextUnreadableVersion } from '../src/layer-order-texts.ts'
import {
  CONSUMER_FILE,
  goodRoute,
  LAYERS_FILE,
  nextBuild,
  OVERRIDES_FILE,
  routeListing,
  SHAPES,
  writeBuildFile,
} from './helpers/layer-order-next.ts'
import {
  builtOf,
  deleteOwnManifests,
  HANDLER_APP_FILES,
  HANDLER_MANIFEST,
  handlerApp,
  MANIFEST,
  NEXT_VERSION,
  ownManifests,
  PLAIN_CSS,
  plantRouteHandlerManifest,
  projectOf,
  refuseManifest,
  refuseRouteHandlerManifest,
  renameOwnManifests,
  withoutRecord,
} from './helpers/layer-order-strict-synth-builds.ts'
import {
  EMPTY,
  inversionOf,
  runRecorded,
  stoppedWith,
  STRICT,
  warnedWith,
} from './helpers/layer-order-strict-synth.ts'
import { pageCalling, registerIsolation } from './helpers/plugin-fixtures.ts'

registerIsolation()

const DIST = '.next'
const PAGE_FILE = (dir: string): string => `server/app/${dir}/${MANIFEST}`
const versionWarning = nextUnreadableVersion(NEXT_VERSION)
const noManifest = nextNoManifestStop(NEXT_VERSION)
const PAGE_APP = {
  'app/page.tsx': pageCalling("'flex'"),
  'app/layout.tsx': 'export default 1\n',
}

/**
 * A manifest file that reads as data and whose only key does not end in `/page`.
 */
const routeless = (key: string): string =>
  `globalThis.__RSC_MANIFEST=(globalThis.__RSC_MANIFEST||{});globalThis.__RSC_MANIFEST["${key}"]={"entryCSSFiles":{}};`

describe.each(SHAPES)('%s keys', (shape) => {
  describe("AC-layer-order-strict-10: a route handler's manifest file is not a sign of a page to check", () => {
    it('AC-layer-order-strict-10: an app with no App Router page and one handler resolves with nothing printed under the opt-in', async () => {
      const project = await handlerApp(shape)

      expect(ownManifests(project).map((file) => path.basename(file))).toEqual([
        'route_client-reference-manifest.js',
      ])
      expect(await runRecorded(project, STRICT)).toEqual(EMPTY)
    })

    it('AC-layer-order-strict-10: a residual, the same app under the default is warned once although it has no App Router page', async () => {
      expect(await runRecorded(await handlerApp(shape), {})).toEqual(warnedWith([versionWarning]))
    })
  })

  describe('AC-layer-order-strict-18: the handler app with experimental.inlineCss', () => {
    it('AC-layer-order-strict-18: it resolves with nothing printed under both values', async () => {
      const project = await handlerApp(shape)

      expect(await runRecorded(project, { ...STRICT, isInlineCss: true })).toEqual(EMPTY)
      expect(await runRecorded(project, { isInlineCss: true })).toEqual(EMPTY)
    })
  })

  describe('AC-layer-order-strict-16: page manifest files gone while a handler’s stays', () => {
    const DOCTORINGS = [
      ['deleted', deleteOwnManifests],
      ['renamed', renameOwnManifests],
    ] as const

    it.each(DOCTORINGS)(
      'AC-layer-order-strict-16: rows j and k, the page manifests %s stop on the missing lists, with atoms in the CSS and with none',
      async (_how, doctor) => {
        const withAtoms = await nextBuild({ shape, routes: [goodRoute('ok')] })
        const withoutAtoms = await withoutRecord(shape, [goodRoute('ok')], PLAIN_CSS)
        for (const project of [withAtoms, withoutAtoms]) {
          doctor(project)
          plantRouteHandlerManifest(project)

          expect(await runRecorded(project, STRICT)).toEqual(stoppedWith([noManifest]))
        }
        expect(await runRecorded(withAtoms, {})).toEqual(warnedWith([versionWarning]))
        expect(await runRecorded(withoutAtoms, {})).toEqual(EMPTY)
      },
    )

    it('AC-layer-order-strict-16: row l, app holding a layout and a handler only, with a page under src/app, resolves with nothing printed', async () => {
      const project = await builtOf({
        files: {
          'app/layout.tsx': 'export default 1\n',
          'app/api/route.ts': 'export const GET = 1\n',
          'src/app/page.tsx': pageCalling("'flex'"),
        },
        routes: [],
        shape,
      })
      plantRouteHandlerManifest(project)

      expect(await runRecorded(project, STRICT)).toEqual(EMPTY)
    })

    it('AC-layer-order-strict-16: row h, a page file that is a symlink to a file outside app stops', async () => {
      const project = await projectOf(PAGE_APP, shape, [goodRoute('ok')])
      mkdirSync(path.join(project.dir, 'shared'))
      renameSync(path.join(project.dir, 'app/page.tsx'), path.join(project.dir, 'shared/page.tsx'))
      symlinkSync(path.join(project.dir, 'shared/page.tsx'), path.join(project.dir, 'app/page.tsx'))
      deleteOwnManifests(project)

      expect(await runRecorded(project, STRICT)).toEqual(stoppedWith([noManifest]))
    })

    it('AC-layer-order-strict-16: row i, a page in a private folder below a routed one is no page', async () => {
      const project = await projectOf(
        {
          'app/shop/_lib/page.tsx': pageCalling("'flex'"),
          'app/layout.tsx': 'export default 1\n',
        },
        shape,
        [goodRoute('ok')],
      )
      deleteOwnManifests(project)

      expect(await runRecorded(project, STRICT)).toEqual(EMPTY)
    })
  })

  describe('AC-layer-order-strict-09: which files are named as unread', () => {
    const HANDLER_WARNING = nextUnreadableManifest([HANDLER_MANIFEST], DIST, NEXT_VERSION)

    it('AC-layer-order-strict-09: row j, a refused handler file beside a route read whole is not named under the opt-in, and is under the default', async () => {
      const project = await nextBuild({ shape, routes: [goodRoute('ok')] })
      refuseRouteHandlerManifest(project)

      expect(await runRecorded(project, STRICT)).toEqual(EMPTY)
      expect(await runRecorded(project, {})).toEqual(warnedWith([HANDLER_WARNING]))
    })

    it('AC-layer-order-strict-09: row k1, a refused handler file as the only own file, with no App Router page, resolves with nothing printed', async () => {
      const project = await builtOf({ files: { ...HANDLER_APP_FILES }, routes: [], shape })
      refuseRouteHandlerManifest(project)

      expect(await runRecorded(project, STRICT)).toEqual(EMPTY)
      expect(await runRecorded(project, {})).toEqual(warnedWith([HANDLER_WARNING, versionWarning]))
    })

    it('AC-layer-order-strict-09: row k2, the same with an App Router page stops on the missing lists alone', async () => {
      const project = await builtOf({ files: { ...PAGE_APP }, routes: [], shape })
      refuseRouteHandlerManifest(project)

      expect(await runRecorded(project, STRICT)).toEqual(stoppedWith([noManifest]))
      expect(await runRecorded(project, {})).toEqual(warnedWith([HANDLER_WARNING, versionWarning]))
    })

    it('AC-layer-order-strict-09: row l, a file of Next.js’s own with no page key is not named', async () => {
      const project = await nextBuild({ shape, routes: [goodRoute('ok')] })
      writeBuildFile(project, PAGE_FILE('_not-found'), routeless('/_not-found/pages'))

      expect(await runRecorded(project, STRICT)).toEqual(EMPTY)
    })

    it('AC-layer-order-strict-09: row m, a refused file and a file with no page key are listed in one stop, in path order', async () => {
      const project = await nextBuild({ shape, routes: [goodRoute('ok')] })
      refuseManifest(project, 'shop')
      writeBuildFile(project, PAGE_FILE('about'), routeless('/about/pages'))
      const stop = nextUnreadableManifestStop(
        [PAGE_FILE('about'), PAGE_FILE('shop')],
        DIST,
        NEXT_VERSION,
      )

      expect(await runRecorded(project, STRICT)).toEqual(stoppedWith([stop]))
    })
  })

  describe('AC-layer-order-strict-17: with no record, every stop is printed', () => {
    it('AC-layer-order-strict-17: row e, a route registering some layers and an inverted one stop twice, and the default prints nothing', async () => {
      const project = await withoutRecord(
        shape,
        [
          routeListing('some', [OVERRIDES_FILE, CONSUMER_FILE]),
          routeListing('bad', [OVERRIDES_FILE, LAYERS_FILE]),
        ],
        PLAIN_CSS,
      )

      expect(await runRecorded(project, STRICT)).toEqual(
        stoppedWith([inversionOf('/bad'), nextSomeLayersStop(['/some'])]),
      )
      expect(await runRecorded(project, {})).toEqual(EMPTY)
    })
  })

  describe('AC-layer-order-strict-18: the inline stop still stops a build that wrote a page file', () => {
    it('AC-layer-order-strict-18: beside a handler’s file, the inline text stops the build', async () => {
      const project = await nextBuild({ shape, routes: [goodRoute('ok')] })
      plantRouteHandlerManifest(project)

      expect(await runRecorded(project, { ...STRICT, isInlineCss: true })).toEqual(
        stoppedWith([NEXT_INLINE_CSS_STOP]),
      )
    })
  })
})
