/**
 * The layer order check on builds where it reads nothing from a page. Only a page's manifest file
 * counts, under both values of `uncheckedLayerOrder`: a build that wrote none although the App Router
 * has a page is named once, a page's file that gives no route or holds its lists in a shape the
 * check does not read is named, and an app of route handlers alone prints nothing. Each build is
 * synthetic, in both bundlers' key shapes, with every channel recorded.
 */
import { describe, expect, it } from 'vitest'

import * as stops from '../src/layer-order-stops.ts'
import * as texts from '../src/layer-order-texts.ts'
import { NEXT_VERSION, SHAPES } from './helpers/layer-order-next.ts'
import { registerParity } from './helpers/layer-order-parity.ts'
import { compactRows } from './helpers/layer-order-signs-compact.ts'
import { noPageManifestRows } from './helpers/layer-order-signs-copies.ts'
import {
  handlerOnlyRows,
  pageFileRows,
  routelessRows,
  unrecordedRows,
  wholeFileRows,
} from './helpers/layer-order-signs-rows.ts'
import {
  APP_DIRECTORIES,
  emptyRows,
  shapeRows,
  unchangedRows,
} from './helpers/layer-order-signs-shapes.ts'
import { signDifferences } from './helpers/layer-order-signs.ts'
import { ownManifests } from './helpers/layer-order-strict-synth-builds.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'

registerIsolation()
registerParity()

describe('an app whose App Router holds only route handlers', () => {
  it.each(handlerOnlyRows())(
    'AC-layer-order-default-13: $name: nothing is printed under either value',
    async (row) => {
      expect(await signDifferences([row])).toEqual({})
    },
  )

  it('AC-layer-order-default-13: the build wrote a handler’s manifest file and no page’s', async () => {
    for (const shape of SHAPES) {
      const project = await handlerOnlyRows()[0]!.make(shape)

      expect(ownManifests(project)).toEqual([
        expect.stringMatching(/\/api\/route_client-reference-manifest\.js$/u),
      ])
    }
  })
})

describe('a project with a page whose build wrote no page’s manifest', () => {
  it.each(Object.entries(noPageManifestRows()))(
    'AC-layer-order-default-14: row %s, with and without atoms, a build directory and experimental.inlineCss',
    async (_letter, rows) => {
      expect(await signDifferences(rows)).toEqual({})
    },
  )

  it('AC-layer-order-default-14: with no record and no atom the default does not run the check', async () => {
    expect(await signDifferences(unrecordedRows())).toEqual({})
  })

  it('AC-layer-order-default-14: both texts name no route, give the version and say that --debug-build-paths can be the cause', () => {
    for (const text of [
      texts.nextNoManifest(NEXT_VERSION),
      stops.nextNoManifestStop(NEXT_VERSION),
    ]) {
      expect(text).not.toMatch(/\d+ App Router routes?:/u)
      expect(text).toContain(`this build ran Next.js ${NEXT_VERSION}`)
      expect(text).toContain(
        'If --debug-build-paths limited this build to paths with no App Router page, that is why, and there is nothing to report',
      )
    }
  })
})

describe('only a page’s manifest file counts', () => {
  it.each(Object.entries(pageFileRows()))(
    'AC-layer-order-default-16: row %s',
    async (_letter, rows) => {
      expect(await signDifferences(rows)).toEqual({})
    },
  )
})

describe('a page’s manifest file that gives no route is named under both values', () => {
  it.each(Object.entries(routelessRows()))(
    'AC-layer-order-default-17: row %s',
    async (_letter, rows) => {
      expect(await signDifferences(rows)).toEqual({})
    },
  )
})

describe.each(APP_DIRECTORIES)('lists in a shape the check does not read, %s', (appDirectory) => {
  it('AC-layer-order-default-18: control, rewriting a manifest to its own value changes nothing', async () => {
    expect(await signDifferences(unchangedRows(appDirectory))).toEqual({})
  })

  it.each(Object.entries(shapeRows(appDirectory)))(
    'AC-layer-order-default-18: row %s names the file under both values, takes no route from it and checks the others',
    async (_letter, rows) => {
      expect(rows.length).toBeGreaterThan(0)
      expect(await signDifferences(rows)).toEqual({})
    },
  )

  // Residual: a list that reads as empty cannot be told from a route with no CSS.
  it('AC-layer-order-default-19: a residual, a list that reads as empty beside a route that registers all seven passes in silence', async () => {
    expect(await signDifferences(emptyRows(appDirectory))).toEqual({})
  })
})

it('AC-layer-order-default-18: a file is read whole or not at all, and one key inside the App Router directory is enough', async () => {
  expect(await signDifferences(wholeFileRows())).toEqual({})
})

it('AC-layer-order-default-18: the compact form Turbopack writes from Next.js 16.5.1 is named too, and control: it is read when unchanged', async () => {
  expect(await signDifferences(compactRows())).toEqual({})
})
