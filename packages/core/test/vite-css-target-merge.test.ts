import type { InlineConfig, PluginOption, ResolvedConfig } from 'vite'

/**
 * AC-vite-css-target-03: a target the project states at the top level, or through `build.target`,
 * is left whole by the plugin (the merge matrix, part 1). Each row is resolved and built with the
 * plugin and without it, and the scratch plugins M1, M2 and M3 show the rows bite.
 */
import { isDeepStrictEqual } from 'node:util'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { navePlugin } from '../src/vite.ts'
import { buildOutputs, makeApp, type ScratchApp, type Transformer } from './helpers/vite-app.ts'
import {
  bareConfig,
  cssAssets,
  cssTargetsOf,
  FLOOR_APIS,
  FLOOR_LC,
  type FloorApi,
  lightDarkCount,
  mutantM1,
  mutantM2,
  mutantM3,
  refConfig,
  TOKENS_APP,
  TRANSFORMERS,
} from './helpers/vite-floor.ts'

const TIMEOUT = 180_000

let app: ScratchApp
beforeAll(() => {
  // eslint-disable-next-line unicorn/no-top-level-assignment-in-function -- the setup hook builds the app the suite shares; a hook cannot return it
  app = makeApp(TOKENS_APP)
})
afterAll(() => {
  app?.dispose()
})

type Calls = 'kept' | 'none' | undefined

interface Row {
  readonly id: string
  readonly build: NonNullable<InlineConfig['build']>
  /**
   * What the row asserts beyond "left whole", on the resolved config.
   */
  readonly holds?: (resolved: ResolvedConfig) => boolean
  /**
   * `light-dark(` calls in the CSS: the reference's count (`kept`), or none.
   */
  readonly calls?: Calls
  /**
   * Mutants that must break the row.
   */
  readonly mutants: readonly string[]
}

const PICK: Readonly<Record<string, () => PluginOption>> = {
  M1: mutantM1,
  M2: mutantM2,
  M3: mutantM3,
}

const ROWS: readonly Row[] = [
  {
    id: 'a: build.cssTarget names one engine',
    build: { cssTarget: ['chrome130'] },
    holds: (r) => isDeepStrictEqual(cssTargetsOf(r).client, ['chrome130']),
    // Not M2: its guard sees a stated top-level list and returns nothing (measured).
    mutants: ['M1'],
  },
  {
    id: 'b: build.cssTarget false',
    build: { cssTarget: false },
    holds: (r) => cssTargetsOf(r).client === false,
    calls: 'kept',
    mutants: [],
  },
  {
    id: 'c: build.target es2020',
    build: { target: 'es2020' },
    calls: 'none',
    mutants: ['M1', 'M2', 'M3'],
  },
  {
    id: 'd: build.target esnext',
    build: { target: 'esnext' },
    calls: 'kept',
    mutants: ['M3'],
  },
  {
    id: 'e: build.target chrome100 and safari15',
    build: { target: ['chrome100', 'safari15'] },
    holds: (r) => {
      const target = cssTargetsOf(r).client as string[]
      return !target.includes('edge125') && !target.includes('ios18')
    },
    mutants: ['M1'],
  },
  {
    id: 'f: build.target baseline-widely-available, spelled',
    build: { target: 'baseline-widely-available' },
    calls: 'none',
    mutants: ['M3'],
  },
  { id: 'g: build.target es2025', build: { target: 'es2025' }, mutants: [] },
]

/**
 * The row's project config: the transformer's own key states Lightning CSS's targets by hand under
 * 'lightningcss', so that only the build key is what the plugin could change.
 */
function rowConfig(
  root: string,
  transformer: Transformer,
  row: Row,
  plugins: PluginOption[],
): InlineConfig {
  return bareConfig(root, transformer, plugins, {
    build: row.build,
    css: transformer === 'lightningcss' ? { lightningcss: { targets: FLOOR_LC } } : {},
  })
}

/**
 * Whether `resolved` has the same CSS target and JavaScript target as `baseline`, whole.
 */
function isWhole(resolved: ResolvedConfig, baseline: ResolvedConfig): boolean {
  return (
    isDeepStrictEqual(cssTargetsOf(resolved), cssTargetsOf(baseline)) &&
    isDeepStrictEqual(resolved.build.target, baseline.build.target)
  )
}

const plugin = (): PluginOption => navePlugin({ atomic: 'all' })
const joined = (assets: Record<string, string>): string => Object.values(assets).join('\n')

async function cssOf(api: FloorApi, config: InlineConfig): Promise<Record<string, string>> {
  const outputs = await buildOutputs(config, api)
  return cssAssets(outputs.assets)
}

describe.each(Object.entries(FLOOR_APIS))('on Vite %s', (_name, api) => {
  describe.each(TRANSFORMERS)('under %s', (transformer) => {
    describe.each(ROWS)('AC-vite-css-target-03 row $id', (row) => {
      it(
        'AC-vite-css-target-03: the resolved targets equal the no-plugin resolve, whole',
        async () => {
          const withPlugin = await api.resolveConfig(
            rowConfig(app.root, transformer, row, [plugin()]),
            'build',
          )
          const without = await api.resolveConfig(
            rowConfig(app.root, transformer, row, []),
            'build',
          )

          expect(withPlugin.build.cssTarget).toEqual(without.build.cssTarget)
          expect(withPlugin.build.target).toEqual(without.build.target)
          expect(isWhole(withPlugin, without)).toBe(true)
          expect(row.holds?.(withPlugin) ?? true).toBe(true)
        },
        TIMEOUT,
      )

      it(
        'AC-vite-css-target-03: the CSS assets are byte-identical to the no-plugin build’s',
        async () => {
          const withPlugin = await cssOf(api, rowConfig(app.root, transformer, row, [plugin()]))
          const without = await cssOf(api, rowConfig(app.root, transformer, row, []))

          expect(withPlugin).toEqual(without)
        },
        TIMEOUT,
      )

      it.runIf(row.calls !== undefined)(
        'AC-vite-css-target-03: the CSS holds the light-dark() calls the row names',
        async () => {
          const withPlugin = await cssOf(api, rowConfig(app.root, transformer, row, [plugin()]))
          const ref = joined(await cssOf(api, refConfig(app.root, transformer)))
          const kept = lightDarkCount(ref)

          expect(kept).toBeGreaterThan(0)
          expect(lightDarkCount(joined(withPlugin))).toBe(row.calls === 'kept' ? kept : 0)
        },
        TIMEOUT,
      )

      it.each(row.mutants)(
        'AC-vite-css-target-03: control, mutant %s breaks the row',
        async (mutant) => {
          const withMutant = await api.resolveConfig(
            rowConfig(app.root, transformer, row, [PICK[mutant]!()]),
            'build',
          )
          const without = await api.resolveConfig(
            rowConfig(app.root, transformer, row, []),
            'build',
          )
          const isVerdict = isWhole(withMutant, without) && (row.holds?.(withMutant) ?? true)

          expect(isVerdict).toBe(false)
        },
        TIMEOUT,
      )
    })

    it(
      'AC-vite-css-target-03: control, row c’s CSS differs from the same project with build.target unset and the plugin on',
      async () => {
        const row = ROWS.find((candidate) => candidate.id.startsWith('c:'))!
        const stated = await cssOf(
          api,
          rowConfig(app.root, transformer, row, [navePlugin({ atomic: 'all' })]),
        )
        const unset = await cssOf(
          api,
          rowConfig(app.root, transformer, { ...row, build: {} }, [navePlugin({ atomic: 'all' })]),
        )

        // Red at HEAD: with no target stated the plugin sets nothing there, and both are lowered.
        expect(unset).not.toEqual(stated)
      },
      TIMEOUT,
    )
  })
})
