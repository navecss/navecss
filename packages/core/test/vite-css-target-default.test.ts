/**
 * AC-vite-css-target-01, -02, -07 and -09: a project that states no CSS target gets Nave's floor
 * from the plugin, whatever `atomic` is, in both of Vite's keys, and under the default transformer
 * Lightning CSS's targets are read by nothing.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { navePlugin } from '../src/vite.ts'
import { withoutAtomicLayer } from './helpers/css-layer.ts'
import { appFiles, makeUsedApp } from './helpers/used-atoms-app.ts'
import { buildOutputs, makeApp, type ScratchApp, type Transformer } from './helpers/vite-app.ts'
import {
  bareConfig,
  cssAssets,
  cssTargetsOf,
  FLOOR,
  FLOOR_APIS,
  FLOOR_LC,
  type FloorApi,
  lightDarkCount,
  OLD_LC,
  refConfig,
  TOKENS_APP,
  TRANSFORMERS,
} from './helpers/vite-floor.ts'

const TIMEOUT = 180_000

let app: ScratchApp
let used: ScratchApp
beforeAll(() => {
  // eslint-disable-next-line unicorn/no-top-level-assignment-in-function -- the setup hook builds the app the suite shares; a hook cannot return it
  app = makeApp(TOKENS_APP)
  // eslint-disable-next-line unicorn/no-top-level-assignment-in-function -- the setup hook builds the app the suite shares; a hook cannot return it
  used = makeUsedApp(
    appFiles(
      {
        'src/App.ts': "import { cx } from '@navecss/core/cx'\nconsole.log(cx('flex'))\n",
        'src/own.css': TOKENS_APP['src/app.css']!,
        'src/tokens.ts': "import '@navecss/tokens/css'\nimport './own.css'\n",
      },
      ['App.ts', 'tokens.ts'],
    ),
  )
})
afterAll(() => {
  app?.dispose()
  used?.dispose()
})

/**
 * The build's CSS assets by file name.
 */
async function cssOf(
  api: FloorApi,
  config: Parameters<typeof buildOutputs>[0],
): Promise<Record<string, string>> {
  const outputs = await buildOutputs(config, api)
  return cssAssets(outputs.assets)
}

/**
 * All CSS assets joined, so a count or a comparison sees every stylesheet.
 */
const plugin = (): ReturnType<typeof navePlugin> => navePlugin({ atomic: 'all' })
const joined = (assets: Record<string, string>): string => Object.values(assets).join('\n')

describe.each(Object.entries(FLOOR_APIS))('on Vite %s', (_name, api) => {
  describe.each(TRANSFORMERS)('under %s', (transformer: Transformer) => {
    describe('AC-vite-css-target-01 — a project that states no CSS target gets the floor', () => {
      it(
        'AC-vite-css-target-01: every environment resolves build.cssTarget to the floor [red at HEAD]',
        async () => {
          const resolved = await api.resolveConfig(
            bareConfig(app.root, transformer, [navePlugin({ atomic: 'all' })]),
            'build',
          )
          const targets = Object.values(cssTargetsOf(resolved))

          expect(targets.length).toBeGreaterThan(0)
          for (const target of targets) expect(target).toEqual(FLOOR)
        },
        TIMEOUT,
      )

      it(
        'AC-vite-css-target-01: the CSS assets equal REF and keep every light-dark() [red at HEAD]',
        async () => {
          const ref = await cssOf(api, refConfig(app.root, transformer))
          const withPlugin = await cssOf(
            api,
            bareConfig(app.root, transformer, [navePlugin({ atomic: 'all' })]),
          )
          const kept = lightDarkCount(joined(ref))

          expect(kept).toBeGreaterThan(0)
          expect(lightDarkCount(joined(withPlugin))).toBe(kept)
          expect(withPlugin).toEqual(ref)
        },
        TIMEOUT,
      )

      it(
        'AC-vite-css-target-01: control, no plugin resolves Vite’s own default, lowers every light-dark() and differs from REF',
        async () => {
          const resolved = await api.resolveConfig(bareConfig(app.root, transformer, []), 'build')
          const lowered = await cssOf(api, bareConfig(app.root, transformer, []))
          const ref = await cssOf(api, refConfig(app.root, transformer))

          expect(lightDarkCount(joined(ref))).toBeGreaterThan(0)
          const targets = Object.values(cssTargetsOf(resolved))
          for (const target of targets) {
            expect(target).not.toEqual(FLOOR)
          }
          expect(lightDarkCount(joined(lowered))).toBe(0)
          expect(lowered).not.toEqual(ref)
        },
        TIMEOUT,
      )
    })

    describe('AC-vite-css-target-02 — the floor is set whatever atomic is', () => {
      it(
        'AC-vite-css-target-02: both atomic values resolve the floor and write the CSS of REF outside the atomic layer [red at HEAD]',
        async () => {
          const ref = joined(await cssOf(api, refConfig(used.root, transformer)))
          const sizes: Record<string, number> = {}

          for (const atomic of ['all', 'used'] as const) {
            const config = bareConfig(used.root, transformer, [navePlugin({ atomic })])
            const resolved = await api.resolveConfig(config, 'build')
            const targets = Object.values(cssTargetsOf(resolved))
            for (const target of targets) {
              expect(target).toEqual(FLOOR)
            }
            const css = joined(await cssOf(api, config))
            sizes[atomic] = css.length

            expect(lightDarkCount(ref)).toBeGreaterThan(0)
            expect(lightDarkCount(css)).toBe(lightDarkCount(ref))
            expect(withoutAtomicLayer(css)).toBe(withoutAtomicLayer(ref))
          }

          // The guard that the two values really differ in the fixture.
          expect(sizes.used).toBeLessThan(sizes.all!)
        },
        TIMEOUT,
      )
    })
  })

  describe('AC-vite-css-target-07 — the plugin sets Lightning CSS’s targets whatever build.target is', () => {
    describe.each([
      ['unset', undefined],
      ['es2020', 'es2020'],
      ['esnext', 'esnext'],
    ])('with build.target %s', (_label, target) => {
      it.each(TRANSFORMERS)(
        'AC-vite-css-target-07: under %s, css.lightningcss.targets resolves to the floor [red at HEAD]',
        async (transformer) => {
          const extra = target === undefined ? {} : { build: { target } }
          const resolved = await api.resolveConfig(
            bareConfig(app.root, transformer, [navePlugin({ atomic: 'all' })], extra),
            'build',
          )

          expect(resolved.css.lightningcss?.targets).toEqual(FLOOR_LC)
        },
        TIMEOUT,
      )

      it.each(TRANSFORMERS)(
        'AC-vite-css-target-07: control, under %s with no plugin the key is Vite’s own and never the floor',
        async (transformer) => {
          const extra = target === undefined ? {} : { build: { target } }
          const resolved = await api.resolveConfig(
            bareConfig(app.root, transformer, [], extra),
            'build',
          )

          // Measured: Vite leaves it undefined under the default transformer, and fills in its
          // own previous targets under 'lightningcss' (the spec says undefined for both).
          expect(resolved.css.lightningcss?.targets).toEqual(
            transformer === 'lightningcss' ? OLD_LC : undefined,
          )
        },
        TIMEOUT,
      )
    })
  })

  describe('AC-vite-css-target-09 — under the default transformer the targets are read by nothing', () => {
    const oldTargets = { css: { lightningcss: { targets: OLD_LC } } }

    it(
      'AC-vite-css-target-09: A and B write byte-identical CSS while their resolved targets differ',
      async () => {
        const a = bareConfig(app.root, 'postcss', [plugin()])
        const b = bareConfig(app.root, 'postcss', [plugin()], oldTargets)
        const resolvedA = await api.resolveConfig(a, 'build')
        const resolvedB = await api.resolveConfig(b, 'build')

        // Red at HEAD: A's targets are unset there, and become the floor with the change.
        expect(resolvedA.css.lightningcss?.targets).toEqual(FLOOR_LC)
        expect(resolvedB.css.lightningcss?.targets).toEqual(OLD_LC)
        expect(await cssOf(api, b)).toEqual(await cssOf(api, a))
      },
      TIMEOUT,
    )

    it(
      'AC-vite-css-target-09: a project that states build.cssTarget gets the same CSS with and without the plugin',
      async () => {
        const stated = { build: { cssTarget: FLOOR } }
        const withPlugin = await cssOf(api, bareConfig(app.root, 'postcss', [plugin()], stated))
        const without = await cssOf(api, bareConfig(app.root, 'postcss', [], stated))

        expect(lightDarkCount(joined(without))).toBeGreaterThan(0)
        expect(withPlugin).toEqual(without)
      },
      TIMEOUT,
    )

    it(
      'AC-vite-css-target-09: control, under lightningcss two stated targets write different CSS (the key is read there)',
      async () => {
        const stated = { build: { cssTarget: FLOOR } }
        const floor = await cssOf(
          api,
          bareConfig(app.root, 'lightningcss', [plugin()], {
            ...stated,
            css: { lightningcss: { targets: FLOOR_LC } },
          }),
        )
        const old = await cssOf(
          api,
          bareConfig(app.root, 'lightningcss', [plugin()], { ...stated, css: oldTargets.css }),
        )

        expect(old).not.toEqual(floor)
      },
      TIMEOUT,
    )
  })
})
