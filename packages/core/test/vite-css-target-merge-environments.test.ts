import type { InlineConfig, PluginOption, ResolvedConfig } from 'vite'

/**
 * AC-vite-css-target-04 and AC-vite-css-target-06: a target set per environment, or by another
 * plugin, is left whole, an unstated environment still gets the floor (the merge matrix, part 2),
 * and the stated residual of R1 is pinned as a residual, not as a promise.
 */
import { writeFileSync } from 'node:fs'
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { navePlugin } from '../src/vite.ts'
import { makeApp, outputsOf, type ScratchApp, type Transformer } from './helpers/vite-app.ts'
import { WARNING_OPENING } from './helpers/vite-floor-warning.ts'
import {
  bareConfig,
  BUILT_PLUGIN_IMPORT,
  cssAssets,
  cssTargetsOf,
  FLOOR,
  FLOOR_APIS,
  FLOOR_LC,
  type FloorApi,
  lightDarkCount,
  mutantM1,
  mutantM2,
  refConfig,
  runViteCli,
  TOKENS_APP,
  TRANSFORMERS,
} from './helpers/vite-floor.ts'

const TIMEOUT = 180_000

const APP = {
  ...TOKENS_APP,
  'src/ssr.js': "import '@navecss/tokens/css'\nimport './app.css'\nconsole.log('ssr')\n",
}

let app: ScratchApp
beforeAll(() => {
  // eslint-disable-next-line unicorn/no-top-level-assignment-in-function -- the setup hook builds the app the suite shares; a hook cannot return it
  app = makeApp(APP)
})
afterAll(() => {
  app?.dispose()
})

type Build = NonNullable<InlineConfig['build']>
type EnvironmentsConfig = NonNullable<InlineConfig['environments']>

interface Row {
  readonly id: string
  readonly top?: Build
  readonly client?: Build
  readonly ssr?: Build
  /**
   * A scratch plugin placed after Nave, before it, or (for the residual) after it with its own
   * `configEnvironment` hook.
   */
  readonly other?: { readonly plugin: PluginOption; readonly position: 'after' | 'before' }
  readonly holds: (resolved: ResolvedConfig, baseline: ResolvedConfig) => boolean
  /**
   * `light-dark(` calls in the client's CSS: the reference's count, or none.
   */
  readonly calls?: 'kept' | 'none'
  readonly mutants: readonly ('M1' | 'M2')[]
}

const STATED = ['chrome130']

/**
 * A scratch plugin whose normal-order `config` hook returns `build`.
 */
function configPlugin(build: Build): PluginOption {
  return { name: 'scratch-config', config: () => ({ build }) }
}

const targets = (resolved: ResolvedConfig): Record<string, unknown> => cssTargetsOf(resolved)
const isSame = (resolved: ResolvedConfig, baseline: ResolvedConfig): boolean =>
  isDeepStrictEqual(targets(resolved), targets(baseline)) &&
  isDeepStrictEqual(resolved.build.target, baseline.build.target)

const ROWS: readonly Row[] = [
  {
    id: 'h: environments.client.build.cssTarget',
    client: { cssTarget: STATED },
    holds: (r) =>
      isDeepStrictEqual(targets(r).client, STATED) && isDeepStrictEqual(targets(r).ssr, FLOOR),
    mutants: ['M2'],
  },
  {
    id: 'i: environments.ssr.build.cssTarget',
    ssr: { cssTarget: STATED },
    holds: (r) =>
      isDeepStrictEqual(targets(r).client, FLOOR) && isDeepStrictEqual(targets(r).ssr, STATED),
    mutants: ['M1', 'M2'],
  },
  {
    id: 'j: a top-level and a per-environment list',
    top: { cssTarget: STATED },
    ssr: { cssTarget: ['chrome131'] },
    holds: isSame,
    mutants: [],
  },
  {
    id: 'k: a plugin listed after Nave, in a normal-order config hook',
    other: { plugin: configPlugin({ cssTarget: STATED }), position: 'after' },
    holds: isSame,
    mutants: ['M1', 'M2'],
  },
  {
    id: 'l: the same plugin listed before Nave',
    other: { plugin: configPlugin({ cssTarget: STATED }), position: 'before' },
    holds: isSame,
    mutants: [],
  },
  {
    id: 'm: a later plugin returns build.cssTarget esnext',
    other: { plugin: configPlugin({ cssTarget: 'esnext' }), position: 'after' },
    holds: (r) => targets(r).client === 'esnext' && targets(r).ssr === 'esnext',
    calls: 'kept',
    mutants: ['M1'],
  },
  {
    id: 'n: a later plugin returns build.target es2020',
    other: { plugin: configPlugin({ target: 'es2020' }), position: 'after' },
    holds: isSame,
    calls: 'none',
    mutants: [],
  },
]

/**
 * The two-environment config of `row` with `nave` as the Nave plugin (or none), the other plugin
 * of the row on its side of it, and Lightning CSS's targets stated by hand under 'lightningcss' so
 * that only the build key is what the plugin could change.
 */
function envConfig(
  root: string,
  transformer: Transformer,
  row: Pick<Row, 'client' | 'other' | 'ssr' | 'top'>,
  nave: PluginOption[],
): InlineConfig {
  const other = row.other ? [row.other.plugin] : []
  const plugins = row.other?.position === 'before' ? [...other, ...nave] : [...nave, ...other]
  const environments: EnvironmentsConfig = {
    client: { build: { ...row.client } },
    ssr: {
      build: {
        ...row.ssr,
        rolldownOptions: { input: path.join(root, 'src/ssr.js') },
      },
    },
  }
  return bareConfig(root, transformer, plugins, {
    environments,
    build: row.top ?? {},
    css: transformer === 'lightningcss' ? { lightningcss: { targets: FLOOR_LC } } : {},
  })
}

const PLUGIN = (): PluginOption => navePlugin({ atomic: 'all' })

/**
 * Builds the client and the ssr environment, and returns the client's CSS assets.
 */
async function clientCss(api: FloorApi, config: InlineConfig): Promise<Record<string, string>> {
  const builder = await api.createBuilder(config)
  let client: Record<string, string> = {}
  for (const name of ['client', 'ssr']) {
    const result = outputsOf(await builder.build(builder.environments[name]!))
    if (name === 'client') client = cssAssets(result.assets)
  }
  return client
}

const joined = (assets: Record<string, string>): string => Object.values(assets).join('\n')

describe.each(Object.entries(FLOOR_APIS))('on Vite %s', (_name, api) => {
  describe.each(TRANSFORMERS)('under %s', (transformer) => {
    describe.each(ROWS)('AC-vite-css-target-04 row $id', (row) => {
      it(
        'AC-vite-css-target-04: each environment resolves as the row says',
        async () => {
          const withPlugin = await api.resolveConfig(
            envConfig(app.root, transformer, row, [PLUGIN()]),
            'build',
          )
          const baseline = await api.resolveConfig(
            envConfig(app.root, transformer, row, []),
            'build',
          )

          expect(Object.keys(withPlugin.environments)).toEqual(
            expect.arrayContaining(['client', 'ssr']),
          )
          expect(row.holds(withPlugin, baseline), JSON.stringify(targets(withPlugin))).toBe(true)
        },
        TIMEOUT,
      )

      if (row.calls !== undefined) {
        it(
          `AC-vite-css-target-04: the client's CSS holds ${row.calls === 'kept' ? 'the reference’s' : 'no'} light-dark() calls`,
          async () => {
            const config = envConfig(app.root, transformer, row, [PLUGIN()])
            const css = joined(await clientCss(api, config))
            const refBuild = await api.build(
              refConfig(app.root, transformer, { build: { write: false } }),
            )
            const ref = joined(cssAssets(outputsOf(refBuild).assets))

            expect(lightDarkCount(ref)).toBeGreaterThan(0)
            expect(lightDarkCount(css)).toBe(row.calls === 'kept' ? lightDarkCount(ref) : 0)
          },
          TIMEOUT,
        )
      }

      it.each(row.mutants)(
        'AC-vite-css-target-04: control, mutant %s breaks the row',
        async (mutant) => {
          const scratch = mutant === 'M1' ? mutantM1() : mutantM2()
          const withMutant = await api.resolveConfig(
            envConfig(app.root, transformer, row, [scratch]),
            'build',
          )
          const baseline = await api.resolveConfig(
            envConfig(app.root, transformer, row, []),
            'build',
          )

          expect(row.holds(withMutant, baseline)).toBe(false)
        },
        TIMEOUT,
      )
    })

    it(
      'AC-vite-css-target-04: row i, the vite build CLI from a config file exits 0 and prints no CSS target warning',
      async () => {
        const dir = makeApp(APP)
        try {
          const config = [
            BUILT_PLUGIN_IMPORT,
            'export default {',
            "  logLevel: 'info',",
            "  plugins: [navePlugin({ atomic: 'all' })],",
            `  css: { transformer: ${JSON.stringify(transformer)}, ${
              transformer === 'lightningcss'
                ? `lightningcss: { targets: ${JSON.stringify(FLOOR_LC)} }`
                : ''
            } },`,
            '  environments: {',
            '    client: {},',
            `    ssr: { build: { cssTarget: ${JSON.stringify(STATED)}, rolldownOptions: { input: 'src/ssr.js' } } },`,
            '  },',
            '  builder: {',
            '    async buildApp(builder) {',
            "      for (const name of ['client', 'ssr']) await builder.build(builder.environments[name])",
            '    },',
            '  },',
            '}',
            '',
          ].join('\n')
          writeFileSync(path.join(dir.root, 'vite.config.mjs'), config)

          const result = await runViteCli(dir, api)

          expect(result.output).toContain('built in')
          expect(result.code).toBe(0)
          expect(result.output).not.toContain(WARNING_OPENING)
        } finally {
          dir.dispose()
        }
      },
      TIMEOUT,
    )
  })

  describe('AC-vite-css-target-06 — the stated residual of R1', () => {
    // This documents R1's stated residual, not a promise: a plugin whose own configEnvironment
    // hook is ordered post and listed after Nave has its list concatenated with the floor, and
    // Vite takes the lowest version per engine. A change to the value below is a decision,
    // never a quiet fix. Nave's hook sits on its post-enforced plugin object, so the
    // later plugin is post-enforced too: a normal-order plugin's hook runs before Nave's whatever
    // its place in the list, and Nave then leaves its list whole.
    it.each(TRANSFORMERS)(
      'AC-vite-css-target-06: under %s, documents R1’s residual: the later post hook’s list lands after the floor',
      async (transformer) => {
        const later: PluginOption = {
          name: 'scratch-later-post',
          enforce: 'post',
          configEnvironment: {
            order: 'post',
            handler: (name: string) =>
              name === 'ssr' ? { build: { cssTarget: STATED } } : undefined,
          },
        }
        const resolved = await api.resolveConfig(
          envConfig(app.root, transformer, { other: { plugin: later, position: 'after' } }, [
            PLUGIN(),
          ]),
          'build',
        )

        expect(cssTargetsOf(resolved)).toEqual({ client: FLOOR, ssr: [...FLOOR, ...STATED] })
      },
      TIMEOUT,
    )

    // Nave's configEnvironment hook is ordered post. Vite runs hooks by `order` before `enforce`, so
    // without that order Nave's hook would join the normal bucket, run before a later post-enforced
    // plugin's normal-order hook, and that plugin's list would be concatenated with the floor.
    it.each(TRANSFORMERS)(
      'AC-vite-css-target-04: under %s, a later post-enforced plugin’s normal-order configEnvironment list is left whole',
      async (transformer) => {
        const later: PluginOption = {
          name: 'scratch-later-post-normal',
          enforce: 'post',
          configEnvironment: (name: string) =>
            name === 'ssr' ? { build: { cssTarget: STATED } } : undefined,
        }
        const resolved = await api.resolveConfig(
          envConfig(app.root, transformer, { other: { plugin: later, position: 'after' } }, [
            PLUGIN(),
          ]),
          'build',
        )

        expect(cssTargetsOf(resolved)).toEqual({ client: FLOOR, ssr: STATED })
      },
      TIMEOUT,
    )
  })
})
