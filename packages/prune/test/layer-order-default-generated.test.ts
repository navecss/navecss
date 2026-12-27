/**
 * Over 2,000 seeded routes, the check never passes one that some order Next.js can link inverts,
 * never stops one that an ordinary load can show holding, and passes, stops and lists as many as
 * the committed counts say, so a check that lists everything fails too.
 */
import { afterAll, describe, expect, it } from 'vitest'

import type { LayerOrderCheck } from '../src/layer-order.ts'

import { checkLayerOrder } from '../src/layer-order.ts'
import {
  generatedRoutes,
  orderOf,
  removeGenerated,
  writeGenerated,
} from './helpers/layer-order-generated.ts'
import { countCompared, registerParity } from './helpers/layer-order-parity.ts'
import { paritySets } from './helpers/layer-order-placed.ts'
import { loadVariant, removeVariants } from './layer-order-next-variant.ts'

registerParity()

afterAll(removeVariants)

const SEED = 949
const COUNT = 2000

/**
 * How many of the routes of the seed pass, stop and are listed. They change only when the
 * generator or the rule does.
 */
const COUNTS = { listed: 550, passed: 1292, stopped: 158 }

const routes = generatedRoutes(SEED, COUNT)
const orders = routes.map((route) => ({
  any: orderOf(route, false),
  ordinary: orderOf(route, true),
}))

type Check = typeof checkLayerOrder
type Said = 'listed' | 'passed' | 'stopped'

/**
 * What the check does with a route: it stops the build, lists it in a warning, or passes it.
 */
function saidBy({ stops, warnings }: LayerOrderCheck): Said {
  if (stops.length > 0) return 'stopped'
  return warnings.length > 0 ? 'listed' : 'passed'
}

/**
 * What the check said wrong over the routes, by their index, and how many it said each of.
 */
function readingOf(check: Check): {
  readonly counts: Record<Said, number>
  readonly unlabelled: readonly number[]
  readonly wrongPasses: readonly number[]
  readonly wrongStops: readonly number[]
} {
  const results = routes.map((route) => {
    const dir = writeGenerated(route)
    const result = check(dir, '.next')
    removeGenerated(dir)
    return { said: saidBy(result), warnings: result.warnings }
  })
  const where = (isWrong: (index: number) => boolean): number[] =>
    results.flatMap((_, index) => (isWrong(index) ? [index] : []))
  const count = (said: Said): number => results.filter((result) => result.said === said).length
  return {
    counts: { listed: count('listed'), passed: count('passed'), stopped: count('stopped') },
    unlabelled: where((index) =>
      results[index]!.warnings.some(
        (text) => !text.includes('some of Nave') && !/: \/a\/b \([^)]+\)\. /u.test(text),
      ),
    ),
    wrongPasses: where(
      (index) => results[index]!.said === 'passed' && orders[index]!.any !== 'holds',
    ),
    wrongStops: where(
      (index) => results[index]!.said === 'stopped' && orders[index]!.ordinary !== 'inverted',
    ),
  }
}

const DROPPED = 'if (isSettled(entries) && isSafeChain()) return []'
const SAFE = 'const isSafeChain = (): boolean =>'

const CHANGES = {
  'D-self-always': [DROPPED, 'void isSafeChain\n    if (isSettled(entries)) return []'],
  'D-safe-holds': [
    SAFE,
    `${SAFE} replayLayerOrder(chainOf(route, sheets).flat()).outcome === 'holds' ||`,
  ],
  'D-self-never': [DROPPED, 'void isSafeChain'],
  'D-no-failure-list': ['isOnFailure: isOnFailure(name)', 'isOnFailure: false'],
} as const

describe('AC-layer-order-default-25: generated routes', () => {
  it('AC-layer-order-default-25: the generated routes hold every kind of order, so each clause can fail', () => {
    for (const load of ['any', 'ordinary'] as const) {
      const found = new Set(orders.map((order) => order[load]))
      expect(found).toEqual(new Set(['holds', 'inverted', 'mixed']))
    }
  })

  it('AC-layer-order-default-25: no route passes unless every placement holds, none stops unless every ordinary one is inverted, each listing names an entry or file, and the counts are the committed ones', () => {
    const { counts, unlabelled, wrongPasses, wrongStops } = readingOf(checkLayerOrder)

    expect({ unlabelled, wrongPasses, wrongStops }).toEqual({
      unlabelled: [],
      wrongPasses: [],
      wrongStops: [],
    })
    expect(counts).toEqual(COUNTS)
  })

  it('AC-layer-order-default-09: over the generated routes', () => {
    const differing = routes.filter((route) => {
      const dir = writeGenerated(route)
      const { inversions, named } = paritySets(
        checkLayerOrder(dir, '.next', 'warn'),
        checkLayerOrder(dir, '.next', 'error'),
      )
      removeGenerated(dir)
      return JSON.stringify([inversions[0], named[0]]) !== JSON.stringify([inversions[1], named[1]])
    })

    expect(differing).toEqual([])
    countCompared(routes.length)
  })

  it.each([
    ['D-self-always', 'an entry that orders itself is dropped whatever the chain does'],
    ['D-safe-holds', 'a chain that is not out of order is enough to drop it'],
    ['D-self-never', 'it is never dropped'],
    ['D-no-failure-list', 'a failure’s file can keep an inversion from stopping the build'],
  ] as const)('AC-layer-order-default-25: control, %s (%s) turns it red', async (name, _what) => {
    const { checkLayerOrder: check } = await loadVariant({
      'layer-order-placement': [CHANGES[name]],
    })
    const { counts, wrongStops } = readingOf(check)

    expect(counts).not.toEqual(COUNTS)
    expect(wrongStops.length > 0).toBe(name === 'D-self-always')
  })
})
