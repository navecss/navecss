/* eslint-disable vitest/expect-expect -- table-driven and mutant checks that read better whole */
/**
 * AC-layer-order-guard-15's rows m2, m3 and the re-keyed row j, which the governing criterion
 * amended and no test covered: a route whose only stylesheet is unreadable, a route whose second
 * stylesheet is unreadable, and two routes broken one way beside a third broken another. Each is a
 * warning under the default and never a failure. The scratch feeders that the rows red are run
 * on the same builds.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { KeyShape } from './helpers/layer-order-next.ts'
import type { Recorded, Row } from './helpers/layer-order-strict-synth.ts'
import type { Variant } from './layer-order-next-variant.ts'

import { nextExternalImport, nextMissingFile, nextSomeLayers } from '../src/layer-order-texts.ts'
import { FIRST_FILE, FONTS_URL, SHAPES } from './helpers/layer-order-next.ts'
import { registerParity } from './helpers/layer-order-parity.ts'
import {
  buildRow,
  DIST,
  errorsOf,
  rowOf,
  runRecorded,
  warningsOf,
} from './helpers/layer-order-strict-synth.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'
import { loadVariant, removeVariants } from './layer-order-next-variant.ts'

registerIsolation()
registerParity()

/**
 * The row without its doctoring, as the build writes it.
 */
function withoutPrepare(row: Row): Row {
  const { prepare: _prepare, ...rest } = row
  return rest
}

afterAll(removeVariants)

const FIX = {
  some: "the first import of each one's root layout",
  other: "the first import of each route's root layout",
  external: '<link rel="stylesheet"',
  missing: 'Run next build again',
} as const

const BUILD_LEVEL = /could not be read for Next\.js|the order was checked on no App Router route/u

/**
 * Expects the warning to hold its own fix and none of the other three.
 */
function expectOnlyFix(warning: string, own: keyof typeof FIX): void {
  for (const [name, fix] of Object.entries(FIX)) {
    expect(warning.includes(fix), `the ${own} warning, fix of ${name}`).toBe(name === own)
  }
}

/**
 * Expects a resolved run that printed exactly these warnings and no failure.
 */
function expectOnlyWarnings(recorded: Recorded, warnings: readonly string[]): void {
  expect(recorded.outcome).toEqual({ kind: 'resolved' })
  expect(errorsOf(recorded)).toEqual([])
  expect(warningsOf(recorded)).toEqual(warnings)
  for (const warning of warningsOf(recorded)) expect(warning).not.toMatch(BUILD_LEVEL)
}

const SHOP_MISSING = `/shop (${FIRST_FILE})`
const SHOP_EXTERNAL = `/shop (${FONTS_URL})`

describe('AC-layer-order-guard-15: rows m2 and m3, an unreadable stylesheet where the route registers none', () => {
  describe.each(SHAPES)('%s keys', (shape) => {
    it('AC-layer-order-guard-15: row m2, the only listed stylesheet deleted warns once with the missing file and never fails', async () => {
      const project = await buildRow(rowOf('m2'), shape)
      const recorded = await runRecorded(project)

      expectOnlyWarnings(recorded, [nextMissingFile([SHOP_MISSING], DIST)])
      expectOnlyFix(warningsOf(recorded)[0]!, 'missing')
    })

    it('AC-layer-order-guard-15: row m2 control, the same route with the file present passes in silence', async () => {
      const row = rowOf('m2')
      const project = await buildRow(withoutPrepare(row), shape)

      expect(await runRecorded(project)).toEqual({ calls: [], outcome: { kind: 'resolved' } })
    })

    it('AC-layer-order-guard-15: row m3, a second stylesheet that is deleted warns once with the missing file and never fails', async () => {
      const project = await buildRow(rowOf('m3 missing'), shape)
      const recorded = await runRecorded(project)

      expectOnlyWarnings(recorded, [nextMissingFile([SHOP_MISSING], DIST)])
      expectOnlyFix(warningsOf(recorded)[0]!, 'missing')
    })

    it('AC-layer-order-guard-15: row m3, a second stylesheet that opens with an external @import warns once with the URL and never fails', async () => {
      const project = await buildRow(rowOf('m3 external'), shape)
      const recorded = await runRecorded(project)

      expectOnlyWarnings(recorded, [nextExternalImport([SHOP_EXTERNAL])])
      expectOnlyFix(warningsOf(recorded)[0]!, 'external')
    })

    it('AC-layer-order-guard-15: row m3 control, the same two stylesheets both present pass in silence', async () => {
      const row = rowOf('m3 missing')
      const project = await buildRow(withoutPrepare(row), shape)

      expect(await runRecorded(project)).toEqual({ calls: [], outcome: { kind: 'resolved' } })
    })
  })
})

describe('AC-layer-order-guard-15: row j, two routes broken one way and one broken another give two warnings', () => {
  describe.each(SHAPES)('%s keys', (shape) => {
    it('AC-layer-order-guard-15: row j, the reason of row b lists its two routes, the reason of row e lists its own, and neither lists the other’s', async () => {
      const project = await buildRow(rowOf('j'), shape)
      const recorded = await runRecorded(project)

      expect(recorded.outcome).toEqual({ kind: 'resolved' })
      expect(errorsOf(recorded)).toEqual([])
      const warnings = warningsOf(recorded)
      expect(warnings).toHaveLength(2)
      const some = warnings.find((text) => text.includes(FIX.some)) ?? ''
      const missing = warnings.find((text) => text.includes(FIX.missing)) ?? ''
      expect(some).toBe(nextSomeLayers(['/some']))
      expect(missing).toBe(
        nextMissingFile([`/gone (${FIRST_FILE})`, `/lost (${FIRST_FILE})`], DIST),
      )
      expect(some).not.toMatch(/\/lost|\/gone/u)
      expect(missing).not.toContain('/some')
      expectOnlyFix(some, 'some')
      expectOnlyFix(missing, 'missing')
    })
  })
})

describe('AC-layer-order-guard-15: the scratch feeders F-none-first and F-each red the rows', () => {
  const variants = new Map<string, Variant>()

  beforeAll(async () => {
    // A feeder that passes a route registering none unless its first entry is the unreadable one.
    variants.set(
      'F-none-first',
      await loadVariant({
        'layer-order': [
          [
            "import { existsSync, readFileSync } from 'node:fs'",
            `import { replayLayerOrder } from '@navecss/core/collect'
import { existsSync, readFileSync } from 'node:fs'`,
          ],
          [
            "if (result.outcome === 'cannot-tell') return cannotTell(result)",
            `const entries = route.chain.flatMap((entry) => entry.files).map((file) => sheets.entryOf(file))
  const first = entries[0]
  const isFirstRead = first !== undefined && !('unreadable' in first)
  const readOnly = replayLayerOrder(entries.filter((entry) => !('unreadable' in entry)))
  if (result.outcome === 'cannot-tell' && isFirstRead && readOnly.count === 'none') {
    return { kind: 'pass' }
  }
  if (result.outcome === 'cannot-tell') return cannotTell(result)`,
          ],
        ],
      }),
    )
    variants.set(
      'F-each',
      await loadVariant({
        'layer-order': [
          [
            'const warnings = warningsOf(listed, distDir)',
            'const warnings = listed.flatMap((item) => warningsOf([item], distDir))',
          ],
        ],
      }),
    )
  })

  /**
   * Runs the scratch feeder on the row's build.
   */
  async function mutantOn(name: string, id: string, shape: KeyShape): Promise<Recorded> {
    const project = await buildRow(rowOf(id), shape)
    return await runRecorded(project, {}, variants.get(name)!.checkBuild)
  }

  describe.each(SHAPES)('%s keys', (shape) => {
    it.each([
      ['m3 missing', [nextMissingFile([SHOP_MISSING], DIST)]],
      ['m3 external', [nextExternalImport([SHOP_EXTERNAL])]],
    ])(
      'AC-layer-order-guard-15: F-none-first passes row %s where the real check warns, so the row reds it',
      async (id, expected) => {
        const mutant = await mutantOn('F-none-first', id, shape)
        const real = await runRecorded(await buildRow(rowOf(id), shape))

        expect(warningsOf(real)).toEqual(expected)
        expect(warningsOf(mutant)).toEqual([])
      },
    )

    it('AC-layer-order-guard-15: F-none-first still warns on row m2, whose first entry is the unreadable one', async () => {
      const mutant = await mutantOn('F-none-first', 'm2', shape)

      expect(warningsOf(mutant)).toEqual([nextMissingFile([SHOP_MISSING], DIST)])
    })

    it('AC-layer-order-guard-15: F-each prints one warning per route on row j, where the real check prints one per reason, so the row reds it', async () => {
      const mutant = await mutantOn('F-each', 'j', shape)

      expect(warningsOf(mutant)).toHaveLength(3)
    })
  })
})
