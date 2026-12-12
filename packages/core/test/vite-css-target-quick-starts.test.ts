/**
 * AC-vite-css-target-37: the quick starts the documentation prints, built exactly as printed, keep
 * every `light-dark()`. Each fence is read from its document at test time and written, unedited,
 * as the scratch project's config; the test adds the tokens app, the transformer and (for
 * `CONSUMER-ATOMS.md`) the module the fence imports, never a line of the fence.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

import type { AstroApp } from './helpers/astro-app.ts'
import type { ScratchApp, Transformer } from './helpers/vite-app.ts'

import { extractFences } from './doc-fences.ts'
import { configText, makeAstroApp } from './helpers/astro-app.ts'
import { buildAstro, filesUnder } from './helpers/astro-build.ts'
import { BROWSER_KEEP } from './helpers/astro-checks.ts'
import { readCoreReadme, readmeSection } from './helpers/astro-readme.ts'
import { buildOutputs, makeApp } from './helpers/vite-app.ts'
import {
  FLOOR_APIS,
  type FloorApi,
  lightDarkCount,
  refConfig,
  TOKENS_APP,
  TRANSFORMERS,
} from './helpers/vite-floor.ts'

const SECOND = 240_000
const REPO_ROOT = path.resolve(import.meta.dirname, '../../..')
const CORE_ROOT = path.resolve(import.meta.dirname, '..')

const NAVE_PLUGIN_FENCE = 'plugins: [navePlugin('

/**
 * The first fence of `text` that runs `navePlugin()` under `plugins`.
 */
function pluginFence(doc: string, text: string): string {
  const found = extractFences(doc, text).find((fence) => fence.body.includes(NAVE_PLUGIN_FENCE))
  if (found === undefined) throw new Error(`${doc} holds no fence with ${NAVE_PLUGIN_FENCE}`)
  return found.body
}

const read = (...parts: string[]): string => readFileSync(path.join(...parts), 'utf8')

const FENCES: Readonly<Record<string, string>> = {
  "core README's Vite plugin setup": pluginFence(
    'README.md',
    readmeSection('### Vite plugin setup', readCoreReadme()),
  ),
  "root README's quick start": pluginFence(
    'README.md',
    readmeSection('## Quick start', read(REPO_ROOT, 'README.md')),
  ),
  'CONSUMER-ATOMS.md': pluginFence('CONSUMER-ATOMS.md', read(CORE_ROOT, 'CONSUMER-ATOMS.md')),
}

/**
 * What `CONSUMER-ATOMS.md`'s fence imports from `./src/design-system/atoms`.
 */
const ATOMS_MODULE = 'export const myAtoms = {}\n'

/**
 * `fence` without a `build` line of its own: the project a control states a target on.
 */
const withoutBuildLine = (fence: string): string => fence.replace(/^ *build: \{[^\n]*\},\n/m, '')

const withoutPlugin = (fence: string): string =>
  fence.replace(/plugins: \[navePlugin\([^\n]*\)\],/, 'plugins: [],')

const apps: (AstroApp | ScratchApp)[] = []

afterAll(() => {
  for (const app of apps) app.dispose()
})

/**
 * A scratch project: the tokens app, the modules a fence imports, and one config file per name.
 */
function scratchProject(configs: Readonly<Record<string, string>>): ScratchApp {
  const app = makeApp({ ...TOKENS_APP, 'src/design-system/atoms.ts': ATOMS_MODULE, ...configs })
  apps.push(app)
  return app
}

/**
 * The `light-dark(` count of a build of `app` with `configFile`, on `api`, under `transformer`.
 */
async function lightDarkOf(
  app: ScratchApp,
  configFile: string,
  leg: { api: FloorApi; target?: string; transformer: Transformer },
): Promise<number> {
  const { css } = await buildOutputs(
    {
      root: app.root,
      cacheDir: path.join(app.root, '.vite'),
      configFile: path.join(app.root, configFile),
      logLevel: 'silent',
      build: { write: false, ...(leg.target !== undefined && { target: leg.target }) },
      ...(leg.transformer === 'lightningcss' && { css: { transformer: leg.transformer } }),
    },
    leg.api,
  )
  return lightDarkCount(css)
}

describe.each(Object.entries(FENCES))('AC-vite-css-target-37 — %s', (_name, fence) => {
  describe.each(Object.entries(FLOOR_APIS))('Vite %s', (_version, api) => {
    it.each(TRANSFORMERS)(
      'AC-vite-css-target-37: built as printed under %s, it keeps every light-dark(); a stated JavaScript target keeps the plugin out, and no plugin lowers them',
      async (transformer) => {
        const app = scratchProject({
          'vite.config.ts': fence,
          'target.config.ts': withoutBuildLine(fence),
          'none.config.ts': withoutPlugin(withoutBuildLine(fence)),
        })
        mkdirSync(path.join(app.root, '.vite'), { recursive: true })

        const { css } = await buildOutputs(refConfig(app.root, transformer), api)
        const kept = lightDarkCount(css)
        expect(kept, 'KEPT: the reference build holds them').toBeGreaterThan(0)

        expect(await lightDarkOf(app, 'vite.config.ts', { api, transformer })).toBe(kept)

        const lowered = await lightDarkOf(app, 'none.config.ts', { api, transformer })
        expect(lowered, 'control: no plugin, Vite lowers them').toBe(0)
        expect(
          await lightDarkOf(app, 'target.config.ts', { api, transformer, target: 'es2020' }),
        ).toBe(0)
      },
      SECOND,
    )
  })
})

/**
 * The `light-dark(` count of everything an Astro build of the README's fence wrote.
 */
async function astroLightDark(hasPlugin: boolean): Promise<number> {
  const app = makeAstroApp({ options: BROWSER_KEEP })
  apps.push(app)
  const config = hasPlugin
    ? configText(app.settings)
    : withoutPlugin(withoutBuildLine(configText(app.settings)))
  writeFileSync(path.join(app.root, 'astro.config.mjs'), config)
  const result = await buildAstro(app)
  expect(result.error).toBeUndefined()
  const dist = path.join(app.root, 'dist')
  return filesUnder(dist)
    .filter((file) => /\.(?:css|html)$/.test(file))
    .map((file) => lightDarkCount(read(dist, file)))
    .reduce((total, count) => total + count, 0)
}

describe('AC-vite-css-target-37 — the Astro fence', () => {
  it(
    'AC-vite-css-target-37: built as printed, it keeps as many light-dark() as a build with no plugin, which keeps all of them',
    async () => {
      const kept = await astroLightDark(false)
      expect(kept, 'control: Astro keeps them with no plugin').toBeGreaterThan(0)
      expect(await astroLightDark(true)).toBe(kept)
    },
    SECOND,
  )
})
