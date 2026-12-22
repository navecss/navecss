/**
 * AC-layer-order-strict-01 and -02, the Vite plugin's half: `navePlugin()` takes
 * `uncheckedLayerOrder` with one name and two values, read off the built declarations and
 * type-checked in a consumer's file; any other value is refused by one check, when the plugin is
 * made, with one message. Scratch copies of the plugin's source (`helpers/layer-order-strict-variant.ts`)
 * show each criterion red where the check is looser, later or leaves a flag unrefused.
 */
/* eslint-disable unicorn/no-null, unicorn/consistent-function-scoping, unicorn/prefer-iterator-to-array -- the refused values include null on purpose */
import { afterAll, describe, expect, it } from 'vitest'

import type { NaveViteOptions } from '../src/vite.ts'

import { assertOptions } from '../src/collect.ts'
import { navePlugin } from '../src/vite.ts'
import { loadVariant, removeVariants } from './helpers/layer-order-strict-variant.ts'
import { builtDeclarations, typeDiagnostics } from './helpers/layer-order-strict-vite-types.ts'
import { madeSilently } from './helpers/layer-order-strict-vite.ts'

afterAll(removeVariants)

const REFUSAL = "navePlugin(): uncheckedLayerOrder must be 'warn' or 'error'."

/**
 * The shapes of the option the check reads, each as the argument of `navePlugin()`.
 */
const SHAPES: readonly (readonly [string, undefined | Record<string, unknown>])[] = [
  ['absent', undefined],
  ['absent key (other keys)', { keep: ['flex'] }],
  ['absent key (undefined)', { uncheckedLayerOrder: undefined }],
  ['the written default', { uncheckedLayerOrder: 'warn' }],
  ['the opt-in', { uncheckedLayerOrder: 'error' }],
]

describe('AC-layer-order-strict-01: navePlugin takes the option, under each shape, and prints nothing', () => {
  it.each(SHAPES)(
    'AC-layer-order-strict-01: %s returns the two plugins and prints nothing',
    (_name, options) => {
      const made = madeSilently(() => (options === undefined ? navePlugin() : navePlugin(options)))

      expect(made).toEqual({ calls: [], outcome: 'resolved', message: '' })
    },
  )

  it('AC-layer-order-strict-01: the built declarations name the option once, with the two values', () => {
    const declarations = builtDeclarations()
    const found = [...declarations.matchAll(/\buncheckedLayerOrder\??: ([^;\n]+);/g)].map(
      (match) => match[1],
    )

    expect(found).toEqual(["'error' | 'warn'"])
  })

  it('AC-layer-order-strict-01: a consumer file compiles with each value and refuses true, false and another string', () => {
    const diagnostics = typeDiagnostics(`
      import { navePlugin } from '@navecss/core/vite'

      navePlugin({ uncheckedLayerOrder: 'warn' })
      navePlugin({ uncheckedLayerOrder: 'error' })
      // @ts-expect-error true is not a value of the option
      navePlugin({ uncheckedLayerOrder: true })
      // @ts-expect-error false is not a value of the option
      navePlugin({ uncheckedLayerOrder: false })
      // @ts-expect-error another string literal is not a value of the option
      navePlugin({ uncheckedLayerOrder: 'strict' })
    `)

    expect(diagnostics).toEqual([])
  })

  it('AC-layer-order-strict-01: control, the same file with a value that is allowed under the expect-error directive, or a refused one without it, fails to compile', () => {
    const allowed = typeDiagnostics(`
      import { navePlugin } from '@navecss/core/vite'
      // @ts-expect-error
      navePlugin({ uncheckedLayerOrder: 'error' })
    `)
    const refused = typeDiagnostics(`
      import { navePlugin } from '@navecss/core/vite'
      navePlugin({ uncheckedLayerOrder: true })
    `)

    expect(allowed).not.toEqual([])
    expect(refused).not.toEqual([])
  })
})

const VALUES: readonly (readonly [string, unknown])[] = [
  ['true', true],
  ['false', false],
  ['null', null],
  ['0', 0],
  ['1', 1],
  ['the empty string', ''],
  ['error with a trailing space', 'error '],
  ['Error', 'Error'],
  ['WARN', 'WARN'],
  ['warning', 'warning'],
  ['ignore', 'ignore'],
  ['strict', 'strict'],
  ['an empty object', {}],
  ['an array', ['error']],
  // eslint-disable-next-line unicorn/new-for-builtins -- a String object is a value a JavaScript config can hold, and it is refused too
  ['a String object', new String('error')],
]

/**
 * The message `make()` throws, or `undefined` when it does not.
 */
function thrownBy(make: () => unknown): string | undefined {
  try {
    make()
  } catch (error) {
    return (error as Error).message
  }
  return undefined
}

describe('AC-layer-order-strict-02: any other value is refused when navePlugin() is called, by one check', () => {
  it.each(VALUES)(
    'AC-layer-order-strict-02: %s is refused by navePlugin(), synchronously, with the one message',
    (_name, value) => {
      expect(thrownBy(() => navePlugin({ uncheckedLayerOrder: value } as never))).toBe(REFUSAL)
    },
  )

  it.each(VALUES)(
    'AC-layer-order-strict-02: %s is refused by assertOptions with the same message',
    (_name, value) => {
      expect(
        thrownBy(() => {
          assertOptions({ uncheckedLayerOrder: value } as never, undefined)
        }),
      ).toBe(REFUSAL)
    },
  )

  it('AC-layer-order-strict-02: true and false get the same refusal as every other value', () => {
    const messages = [true, false, 'strict'].map((value) =>
      thrownBy(() => navePlugin({ uncheckedLayerOrder: value } as never)),
    )

    expect(new Set(messages)).toEqual(new Set([REFUSAL]))
  })

  it('AC-layer-order-strict-02: the two allowed values and an absent one are not refused', () => {
    for (const value of ['warn', 'error', undefined]) {
      expect(
        thrownBy(() => navePlugin({ uncheckedLayerOrder: value } as NaveViteOptions)),
      ).toBeUndefined()
    }
  })
})

describe('AC-layer-order-strict-02: the scratch plugins turn the criterion red', () => {
  /**
   * The values `make` does not refuse with the message.
   */
  const unrefused = (make: (value: unknown) => unknown): string[] =>
    VALUES.filter(([, value]) => thrownBy(() => make(value)) !== REFUSAL).map(([name]) => name)

  it('S-bool (true taken as the opt-in) leaves true unrefused', async () => {
    const plugin = await loadVariant({
      'vite-options': [
        [
          "uncheckedLayerOrder !== 'warn' &&\n    uncheckedLayerOrder !== 'error'",
          "uncheckedLayerOrder !== 'warn' &&\n    uncheckedLayerOrder !== 'error' &&\n    uncheckedLayerOrder !== true",
        ],
      ],
      vite: [
        [
          "options.uncheckedLayerOrder ?? 'warn'",
          "(options.uncheckedLayerOrder === (true as never) ? 'error' : options.uncheckedLayerOrder) ?? 'warn'",
        ],
      ],
    })

    expect(unrefused((value) => plugin({ uncheckedLayerOrder: value } as never))).toEqual(['true'])
  })

  it('S-loose (nothing refused, any value but the opt-in read as the default) leaves every value unrefused', async () => {
    const plugin = await loadVariant({
      'vite-options': [['uncheckedLayerOrder !== undefined &&', 'false &&']],
    })

    expect(unrefused((value) => plugin({ uncheckedLayerOrder: value } as never))).toEqual(
      VALUES.map(([name]) => name),
    )
  })

  it('S-late (the refusal made when the build runs) lets the call itself pass', async () => {
    const plugin = await loadVariant({
      vite: [['assertOptions(options, own)', 'void own']],
    })

    expect(unrefused((value) => plugin({ uncheckedLayerOrder: value } as never))).toEqual(
      VALUES.map(([name]) => name),
    )
  })
})
