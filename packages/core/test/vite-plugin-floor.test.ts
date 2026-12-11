/**
 * AC-directive-core-36, as amended by AC-vite-css-target-19, and the `?raw` row of
 * AC-directive-core-32: the Vite plugin supplies both floor keys when a project sets neither, a
 * project that sets both gets byte-identical CSS with and without it, and a `?raw` import hands back
 * a stylesheet's text as it is.
 */
import type { InlineConfig } from 'vite'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { navePlugin } from '../src/vite.ts'
import { withoutAtomicLayer } from './helpers/css-layer.ts'
import { appFiles, makeUsedApp } from './helpers/used-atoms-app.ts'
import { APP_FILES } from './helpers/vite-app-files.ts'
import {
  appConfig,
  buildOutputs,
  devCss,
  makeApp,
  type ScratchApp,
  startDev,
  type Transformer,
} from './helpers/vite-app.ts'
import { FLOOR, FLOOR_APIS, FLOOR_LC, OLD_LC } from './helpers/vite-floor.ts'

const TRANSFORMERS: readonly Transformer[] = ['postcss', 'lightningcss']

const NO_DIRECTIVE = {
  'index.html': APP_FILES['index.html']!,
  'src/main.js': "import '@navecss/tokens/css'\nimport './app.css'",
  'src/app.css': [
    '.card { color: light-dark(#111, #eee); &:hover { color: red } }',
    '.chip { background: oklch(from var(--x, red) l c h); }',
    '',
  ].join('\n'),
}

let app: ScratchApp
let raw: ScratchApp
beforeAll(() => {
  // eslint-disable-next-line unicorn/no-top-level-assignment-in-function -- the setup hook builds the app the suite shares; a hook cannot return it
  app = makeApp(NO_DIRECTIVE)
  // eslint-disable-next-line unicorn/no-top-level-assignment-in-function -- the setup hook builds the app the suite shares; a hook cannot return it
  raw = makeApp({
    'index.html': APP_FILES['index.html']!,
    'src/main.js': "import text from './r.css?raw'\nconsole.log(text)",
    'src/r.css': '.raw { @nave flex; }\n',
  })
})
afterAll(() => {
  app?.dispose()
  raw?.dispose()
})

/**
 * A bare config, with neither floor key set by the project.
 */
function bare(
  root: string,
  transformer: Transformer,
  plugins: ReturnType<typeof navePlugin>[],
): InlineConfig {
  return {
    root,
    configFile: false as const,
    logLevel: 'silent' as const,
    plugins,
    css: { transformer },
  }
}

/**
 * How many `light-dark(` calls `css` holds.
 */
const tokens = (css: string): number => css.split('light-dark(').length - 1

describe.each(Object.entries(FLOOR_APIS))(
  'AC-directive-core-36 (amended by AC-vite-css-target-19), on Vite %s',
  (_version, api) => {
    it.each(TRANSFORMERS)(
      'under %s, with neither key set the plugin supplies the floor; without it Vite’s default stays',
      async (transformer) => {
        const without = await api.resolveConfig(bare(app.root, transformer, []), 'build')
        const withPlugin = await api.resolveConfig(
          bare(app.root, transformer, [navePlugin()]),
          'build',
        )

        for (const environment of Object.values(withPlugin.environments)) {
          expect(environment.build.cssTarget).toEqual(FLOOR)
        }
        expect(withPlugin.css.lightningcss?.targets).toEqual(FLOOR_LC)
        expect(without.environments.client!.build.cssTarget).not.toEqual(FLOOR)
        // Without the plugin Vite fills Lightning CSS's targets with its own default under that
        // transformer only.
        expect(without.css.lightningcss?.targets).toEqual(
          transformer === 'lightningcss' ? OLD_LC : undefined,
        )
      },
    )

    it.each(TRANSFORMERS)(
      'under %s, a project stating both keys emits byte-identical CSS with and without it',
      async (transformer) => {
        const stated = (plugins: ReturnType<typeof navePlugin>[]): InlineConfig => ({
          ...bare(app.root, transformer, plugins),
          build: { cssTarget: FLOOR, write: false },
          css: { transformer, lightningcss: { targets: FLOOR_LC } },
        })
        const without = await buildOutputs(stated([]), api)
        const withPlugin = await buildOutputs(stated([navePlugin({ atomic: 'all' })]), api)

        expect(without.css.length).toBeGreaterThan(0)
        expect(withPlugin.assets).toEqual(without.assets)
      },
    )

    it.each(TRANSFORMERS)(
      'control under %s: with neither key set, the CSS with the plugin differs from the CSS without it',
      async (transformer) => {
        const build = (plugins: ReturnType<typeof navePlugin>[]): ReturnType<typeof buildOutputs> =>
          buildOutputs({ ...bare(app.root, transformer, plugins), build: { write: false } }, api)
        const without = await build([])
        const withPlugin = await build([navePlugin({ atomic: 'all' })])

        expect(withPlugin.assets).not.toEqual(without.assets)
      },
    )

    it('the documented floor keeps every light-dark(); build.cssTarget alone rewrites them (README claim)', async () => {
      const floor = await buildOutputs(appConfig(app.root, 'lightningcss', [navePlugin()]), api)
      const targetOnly = await buildOutputs(
        {
          ...bare(app.root, 'lightningcss', []),
          build: { cssTarget: FLOOR, write: false },
        },
        api,
      )

      expect(tokens(floor.css)).toBeGreaterThan(0)
      expect(tokens(targetOnly.css)).toBe(0)
    })
  },
)

describe('AC-directive-core-36 (amended 2026-10-03, and by AC-vite-css-target-19) — a project that imports the atom layer', () => {
  const CONSUMER_CSS = [
    "@import url('@navecss/core/layers');",
    "@import url('@navecss/core');",
    '.card { color: light-dark(#111, #eee); &:hover { color: red } }',
    '',
  ].join('\n')

  it.each(TRANSFORMERS)(
    'under %s, with both keys stated, atomic: all emits byte-identical CSS and the default only changes the atomic layer',
    async (transformer) => {
      const quickStart = makeUsedApp(
        appFiles({
          'src/app.css': CONSUMER_CSS,
          'src/App.ts': "import { cx } from '@navecss/core/cx'\nconsole.log(cx('flex'))\n",
        }),
      )
      try {
        const build = (plugins: ReturnType<typeof navePlugin>[]): ReturnType<typeof buildOutputs> =>
          buildOutputs({
            ...bare(quickStart.root, transformer, plugins),
            build: { cssTarget: FLOOR, write: false },
            css: { transformer, lightningcss: { targets: FLOOR_LC } },
          })
        const without = await build([])
        const everyAtom = await build([navePlugin({ atomic: 'all' })])
        const byDefault = await build([navePlugin()])

        // The guard that the fixture reaches Nave's atom layer.
        expect(without.css).toMatch(/@layer atomic\s*\{/)
        expect(everyAtom.assets).toEqual(without.assets)
        expect(withoutAtomicLayer(byDefault.css)).toBe(withoutAtomicLayer(without.css))
        expect(byDefault.css).not.toBe(without.css)
      } finally {
        quickStart.dispose()
      }
    },
  )
})

describe('AC-directive-core-32 — a ?raw import is returned as the file’s text', () => {
  it.each(TRANSFORMERS)('in build under %s, @nave is unchanged', async (transformer) => {
    const { js } = await buildOutputs(appConfig(raw.root, transformer, [navePlugin()]))

    expect(js).toContain('@nave flex')
  })

  it.each(TRANSFORMERS)('in dev under %s, @nave is unchanged', async (transformer) => {
    const server = await startDev(appConfig(raw.root, transformer, [navePlugin()]))
    try {
      const result = await server.transformRequest('/src/r.css?raw')
      await devCss(server, '/src/main.js')

      expect(result?.code).toContain('@nave flex')
    } finally {
      await server.close()
    }
  })
})
