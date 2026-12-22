import { assertOptions } from '@navecss/core/collect'
/**
 * AC-layer-order-strict-02: `withNave()` refuses a value of `uncheckedLayerOrder` by core's one
 * check, never by one of its own. The scratch copy S-two-checks hands core the value in lower case,
 * a check of its own that takes what core refuses, and the refusal rows red on it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import type { StrictVariant } from './layer-order-strict-synth-variant.ts'

import { withNave } from '../src/with-nave.ts'
import { loadStrictVariant, removeStrictVariants } from './layer-order-strict-synth-variant.ts'

afterAll(removeStrictVariants)

const MESSAGE = "withNave(): uncheckedLayerOrder must be 'warn' or 'error'."

const variants = new Map<string, StrictVariant>()

beforeAll(async () => {
  variants.set(
    'S-two-checks',
    await loadStrictVariant({
      options: [
        [
          'assertOptions(options, ownAtomsOf(extend))',
          "assertOptions({ ...options, uncheckedLayerOrder: typeof options.uncheckedLayerOrder === 'string' ? (options.uncheckedLayerOrder.toLowerCase() as 'error') : options.uncheckedLayerOrder }, ownAtomsOf(extend))",
        ],
      ],
    }),
  )
})

/**
 * The message a call throws, or `undefined` when it returns.
 */
function thrown(call: () => unknown): string | undefined {
  try {
    call()
    return undefined
  } catch (error) {
    return (error as Error).message
  }
}

describe('AC-layer-order-strict-02: S-two-checks', () => {
  it.each(['Error', 'WARN'])(
    'AC-layer-order-strict-02: %s is refused by core and by withNave(), and S-two-checks lets it through',
    (value) => {
      const options = { uncheckedLayerOrder: value } as never

      expect(thrown(() => assertOptions(options, undefined))).toBe(
        "navePlugin(): uncheckedLayerOrder must be 'warn' or 'error'.",
      )
      expect(thrown(() => withNave({}, options))).toBe(MESSAGE)
      expect(thrown(() => variants.get('S-two-checks')!.withNave({}, options))).toBeUndefined()
    },
  )
})
