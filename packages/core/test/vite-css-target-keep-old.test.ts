/**
 * AC-vite-css-target-14: the keep-old spelling works, changes nothing for JavaScript, and its
 * decoy fails. `build.target: 'baseline-widely-available'` restores Vite's previous CSS target
 * (and, under 'lightningcss', with `css.lightningcss.targets` of the previous targets).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { navePlugin } from '../src/vite.ts'
import { makeUsedApp } from './helpers/used-atoms-app.ts'
import { buildOutputs, type ScratchApp, type Transformer } from './helpers/vite-app.ts'
import {
  bareConfig,
  cssAssets,
  FLOOR_APIS,
  type FloorApi,
  lightDarkCount,
  OLD_LC,
  TOKENS_APP,
  TRANSFORMERS,
} from './helpers/vite-floor.ts'

const TIMEOUT = 180_000

let app: ScratchApp
beforeAll(() => {
  // eslint-disable-next-line unicorn/no-top-level-assignment-in-function -- the setup hook builds the app the suite shares; a hook cannot return it
  app = makeUsedApp({
    ...TOKENS_APP,
    'src/main.js': [
      "import '@navecss/tokens/css'",
      "import './app.css'",
      "import { cx } from '@navecss/core/cx'",
      "console.log(cx('flex'))",
      // A logical assignment, which an ES2020 target rewrites and Vite's default keeps.
      "globalThis.nave ??= cx('flex')",
      '',
    ].join('\n'),
  })
})
afterAll(() => {
  app?.dispose()
})

const plugin = (): ReturnType<typeof navePlugin> => navePlugin({ atomic: 'all' })
const joined = (assets: Record<string, string>): string => Object.values(assets).join('\n')

/**
 * The keep-old config of the quick start's changeset: the target, and under 'lightningcss' the
 * previous targets too.
 */
function keepOld(transformer: Transformer): NonNullable<Parameters<typeof bareConfig>[3]> {
  return {
    build: { target: 'baseline-widely-available' },
    css: transformer === 'lightningcss' ? { lightningcss: { targets: OLD_LC } } : {},
  }
}

async function outputs(
  api: FloorApi,
  config: Parameters<typeof buildOutputs>[0],
): ReturnType<typeof buildOutputs> {
  return buildOutputs(config, api)
}

describe.each(Object.entries(FLOOR_APIS))('on Vite %s', (_name, api) => {
  describe.each(TRANSFORMERS)('under %s', (transformer) => {
    it(
      'AC-vite-css-target-14: the keep-old CSS equals the no-plugin build’s and holds no light-dark()',
      async () => {
        const withPlugin = await outputs(
          api,
          bareConfig(app.root, transformer, [plugin()], keepOld(transformer)),
        )
        const without = await outputs(
          api,
          bareConfig(app.root, transformer, [], keepOld(transformer)),
        )

        expect(Object.keys(cssAssets(without.assets)).length).toBeGreaterThan(0)
        expect(cssAssets(withPlugin.assets)).toEqual(cssAssets(without.assets))
        const css = joined(cssAssets(withPlugin.assets))
        expect(lightDarkCount(css)).toBe(0)
      },
      TIMEOUT,
    )

    it(
      'AC-vite-css-target-14: the JavaScript equals the plugin build with no build.target stated',
      async () => {
        const stated = await outputs(
          api,
          bareConfig(app.root, transformer, [plugin()], keepOld(transformer)),
        )
        const unstated = await outputs(api, bareConfig(app.root, transformer, [plugin()]))

        expect(stated.js).toContain('flex')
        expect(stated.js).toBe(unstated.js)
        // Control: a JavaScript target that lowers the logical assignment changes the bytes.
        const lowered = await outputs(
          api,
          bareConfig(app.root, transformer, [plugin()], { build: { target: 'es2020' } }),
        )
        expect(lowered.js).not.toBe(stated.js)
      },
      TIMEOUT,
    )

    it(
      'AC-vite-css-target-14: control, the plugin build with no stated target differs from the no-plugin build',
      async () => {
        const withPlugin = await outputs(api, bareConfig(app.root, transformer, [plugin()]))
        const without = await outputs(api, bareConfig(app.root, transformer, []))

        expect(cssAssets(withPlugin.assets)).not.toEqual(cssAssets(without.assets))
      },
      TIMEOUT,
    )
  })

  it(
    'AC-vite-css-target-14: control, build.cssTarget "baseline-widely-available" fails the build with Unsupported target',
    async () => {
      const decoy = bareConfig(app.root, 'postcss', [plugin()], {
        build: { cssTarget: 'baseline-widely-available' },
      })

      await expect(outputs(api, decoy)).rejects.toThrow(/Unsupported target/)
    },
    TIMEOUT,
  )
})
