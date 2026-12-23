/**
 * AC-layer-order-strict-07 and AC-layer-order-strict-13: the readings the check vouches for still
 * pass under the opt-in. Each scratch copy of the check stops one of them (a route that registers
 * none of Nave's layers on a whole reading, one that lists no stylesheet, one that registers only
 * the two token layers, or every route), and the row it names reds: the real check prints nothing
 * for that row under the opt-in, the copy stops it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { KeyShape } from './helpers/layer-order-next.ts'
import type { Mutations, StrictVariant } from './layer-order-strict-synth-variant.ts'

import { registerParity } from './helpers/layer-order-parity.ts'
import {
  buildRow,
  EMPTY,
  errorsOf,
  expectRecord,
  rowOf,
  runRecorded,
  STRICT,
} from './helpers/layer-order-strict-synth.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'
import { loadStrictVariant, removeStrictVariants } from './layer-order-strict-synth-variant.ts'

registerIsolation()
registerParity()

afterAll(removeStrictVariants)

const SHAPES_RUN: readonly KeyShape[] = ['turbopack', 'webpack']

/**
 * Words only the stop for a route that registers some of Nave's layers holds.
 */
const SOME_LAYERS = "register some of Nave's seven layers and not all"

const PASS = "  return { kind: 'pass' }\n}"
const LISTED = "{ kind: 'listed', reason: 'some', label: '' }"

/**
 * The copy of the check that lists, under the reason "some layers", every route `condition` holds
 * for among those the real check passes.
 */
const stopping = (condition: string): Mutations => ({
  'layer-order': [[PASS, `  if (${condition}) return ${LISTED}\n  return { kind: 'pass' }\n}`]],
})

const MUTANTS: Readonly<Record<string, readonly [Mutations, string]>> = {
  'S-stop-none': [
    stopping("result.count === 'none' && route.chain.some((entry) => entry.files.length > 0)"),
    'f',
  ],
  'S-stop-empty': [stopping('route.chain.every((entry) => entry.files.length === 0)'), 'f2'],
  'S-stop-tokens': [stopping("result.count === 'some'"), 'k'],
  'S-stop-all': [stopping('true'), 'f'],
}

const variants = new Map<string, StrictVariant>()

beforeAll(async () => {
  for (const [name, [mutations]] of Object.entries(MUTANTS)) {
    variants.set(name, await loadStrictVariant(mutations))
  }
}, 60_000)

describe.each(SHAPES_RUN)('%s keys', (shape) => {
  it.each(Object.entries(MUTANTS).map(([name, [, row]]) => [name, row] as const))(
    'AC-layer-order-strict-07: %s reds row %s, which the opt-in passes in silence',
    async (name, id) => {
      const row = rowOf(id)

      expectRecord(await runRecorded(await buildRow(row, shape), STRICT), EMPTY)
      const mutant = await runRecorded(
        await buildRow(row, shape),
        STRICT,
        variants.get(name)!.checkBuild,
      )

      expect(mutant.outcome.kind).not.toBe('resolved')
      expect(errorsOf(mutant).join('\n')).toContain(SOME_LAYERS)
    },
  )

  it('AC-layer-order-strict-13: S-stop-all also stops the route that registers all seven in order', async () => {
    const row = rowOf('h')

    expectRecord(await runRecorded(await buildRow(row, shape), STRICT), EMPTY)
    const mutant = await runRecorded(
      await buildRow(row, shape),
      STRICT,
      variants.get('S-stop-all')!.checkBuild,
    )

    expect(mutant.outcome.kind).not.toBe('resolved')
    expect(errorsOf(mutant).join('\n')).toContain(SOME_LAYERS)
  })
})
