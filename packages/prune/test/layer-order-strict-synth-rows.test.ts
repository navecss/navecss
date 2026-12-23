/* eslint-disable unicorn/require-array-sort-compare, vitest/expect-expect, vitest/no-conditional-expect -- table-driven and mutant checks that read better whole */
/**
 * Under `uncheckedLayerOrder: 'error'` every route the check cannot vouch for stops the build once,
 * and a whole reading is judged as before; with the option absent or written as its default the
 * record is the one the whole-reading table states. Each row doctors a synthetic `.next`, in both
 * bundlers' key shapes, and the check is run with every channel recorded.
 */
import { describe, expect, it } from 'vitest'

import type { Row } from './helpers/layer-order-strict-synth.ts'

import { nextSomeLayersStop } from '../src/layer-order-stops.ts'
import { nextSomeLayers } from '../src/layer-order-texts.ts'
import { stopLine } from '../src/texts.ts'
import {
  CONSUMER_FILE,
  goodRoute,
  LAYERS_FILE,
  nextBuild,
  OVERRIDES_FILE,
  routeListing,
  SHAPES,
} from './helpers/layer-order-next.ts'
import { registerParity } from './helpers/layer-order-parity.ts'
import {
  buildRow,
  DEFAULT_SHAPES,
  defaultRecordOf,
  EMPTY,
  errorsOf,
  expectRecord,
  inversionOf,
  rows,
  runRecorded,
  stoppedWith,
  STRICT,
  strictRecordOf,
  warnedWith,
  warningsOf,
} from './helpers/layer-order-strict-synth.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'

registerIsolation()
registerParity()

const LISTING = /\d+ App Router routes?: [^.]*\./u

/**
 * The listing a stop or a warning gives its routes, as `1 App Router route: /shop (...).`.
 */
function listingOf(text: string): string {
  return LISTING.exec(text)?.[0] ?? ''
}

describe.each(SHAPES)('%s keys', (shape) => {
  describe('AC-layer-order-strict-07: under the opt-in each route is judged as the whole-reading table says', () => {
    it.each(rows())(
      'AC-layer-order-strict-07: row $id gives the stops the table names, once each, before the stop line',
      async (row: Row) => {
        const project = await buildRow(row, shape)
        const recorded = await runRecorded(project, STRICT)

        expectRecord(recorded, strictRecordOf(row), row.isUnordered)
        expect(warningsOf(recorded)).toEqual([])
      },
    )

    it.each(rows().filter((row) => row.stops.length > 0))(
      'AC-layer-order-strict-07: row $id lists the routes, labels and noun the warning lists under the default',
      async (row: Row) => {
        const project = await buildRow(row, shape)
        const strict = await runRecorded(project, STRICT)
        const defaults = await runRecorded(project, {})

        const stops = errorsOf(strict).map((text) => listingOf(text))
        const warnings = warningsOf(defaults).map((text) => listingOf(text))
        expect(warnings.every((listing) => listing !== '')).toBe(true)
        expect(stops.toSorted()).toEqual(warnings.toSorted())
      },
    )

    it.each(rows())(
      'AC-layer-order-strict-07: default control, row $id under the written default gives the whole-reading table’s outcome',
      async (row: Row) => {
        const project = await buildRow(row, shape)

        expectRecord(await runRecorded(project, {}), defaultRecordOf(row), row.isUnordered)
        expectRecord(
          await runRecorded(project, { uncheckedLayerOrder: 'warn' }),
          defaultRecordOf(row),
          row.isUnordered,
        )
      },
    )

    it('AC-layer-order-strict-07: rows b and g stop on the missing file naming the route, the file and the build directory', async () => {
      for (const id of ['b', 'g']) {
        const row = rows().find((candidate) => candidate.id === id)!
        const project = await buildRow(row, shape)
        const [message = ''] = errorsOf(await runRecorded(project, STRICT))

        expect(message).toContain('not in .next')
        expect(message).toMatch(/\/shop \(static\/chunks\/[\w-]+\.css\)/u)
      }
    })

    it('AC-layer-order-strict-07: row c stops on the inversion alone and prints no missing-file stop', async () => {
      const row = rows().find((candidate) => candidate.id === 'c')!
      const project = await buildRow(row, shape)
      const recorded = await runRecorded(project, STRICT)

      expect(errorsOf(recorded)).toEqual([inversionOf('/shop')])
      expect(recorded.outcome).toMatchObject({ message: stopLine(1) })
    })

    it('AC-layer-order-strict-07: row i counts one problem for the one message that lists three routes', async () => {
      const row = rows().find((candidate) => candidate.id === 'i')!
      const recorded = await runRecorded(await buildRow(row, shape), STRICT)

      expect(errorsOf(recorded)).toHaveLength(1)
      expect(errorsOf(recorded)[0]).toContain('3 App Router routes: ')
      expect(recorded.outcome).toMatchObject({ message: stopLine(1) })
    })

    it('AC-layer-order-strict-07: row j counts two problems and neither stop lists the other reason’s routes', async () => {
      const row = rows().find((candidate) => candidate.id === 'j')!
      const recorded = await runRecorded(await buildRow(row, shape), STRICT)
      const some =
        errorsOf(recorded).find((text) => text.includes('Make @navecss/core/layers')) ?? ''
      const missing = errorsOf(recorded).find((text) => text.includes('Run next build again')) ?? ''

      expect(errorsOf(recorded)).toHaveLength(2)
      expect(recorded.outcome).toMatchObject({ message: stopLine(2) })
      expect(some).toContain('1 App Router route: /some.')
      expect(some).not.toMatch(/\/lost|\/gone/u)
      expect(missing).toContain('2 App Router routes: ')
      expect(missing).not.toContain('/some')
    })
  })

  describe('AC-layer-order-strict-04: the record under the option absent, with the key absent and written as its default is the table’s', () => {
    it.each(rows())(
      'AC-layer-order-strict-04: row $id gives one record under the three default shapes, the table’s',
      async (row: Row) => {
        const project = await buildRow(row, shape)
        const records = []
        for (const [, config] of DEFAULT_SHAPES) records.push(await runRecorded(project, config))

        expect(records[1]).toEqual(records[0])
        expect(records[2]).toEqual(records[0])
        expectRecord(records[0]!, defaultRecordOf(row), row.isUnordered)
        // The silent rows print nothing at all, on any channel.
        if (row.warns.length === 0 && row.inversions.length === 0) {
          expect(records[0]).toEqual(EMPTY)
        }
      },
    )
  })

  describe('AC-layer-order-strict-14: an inversion fails under both values with the same record', () => {
    it('AC-layer-order-strict-14: the inverted rows give the same record under the default and under the opt-in', async () => {
      for (const id of ['a', 'c']) {
        const row = rows().find((candidate) => candidate.id === id)!
        const project = await buildRow(row, shape)
        const defaults = await runRecorded(project, {})
        const strict = await runRecorded(project, STRICT)

        expect(strict).toEqual(defaults)
        expect(errorsOf(strict)).toEqual([inversionOf('/shop')])
      }
    })

    it('AC-layer-order-strict-14: a route /a that is inverted and a route /b that registers only the consumer layer print as the default and the opt-in say', async () => {
      const routes = [
        routeListing('a', [OVERRIDES_FILE, LAYERS_FILE]),
        routeListing('b', [CONSUMER_FILE]),
      ]
      const project = await nextBuild({ shape, routes })

      const defaults = await runRecorded(project, {})
      expect(errorsOf(defaults)).toEqual([inversionOf('/a')])
      expect(warningsOf(defaults)).toEqual([nextSomeLayers(['/b'])])
      expect(defaults.outcome).toMatchObject({ message: stopLine(1) })

      const strict = await runRecorded(project, STRICT)
      expect(strict).toEqual(stoppedWith([inversionOf('/a'), nextSomeLayersStop(['/b'])], 2))
      expect(warningsOf(strict)).toEqual([])
    })

    it('AC-layer-order-strict-14: the green fixture passes with nothing printed under both values', async () => {
      const project = await nextBuild({ shape, routes: [goodRoute('ok')] })

      expect(await runRecorded(project, STRICT)).toEqual(EMPTY)
      expect(await runRecorded(project, {})).toEqual(EMPTY)
      expect(warnedWith([])).toEqual(EMPTY)
    })
  })
})
