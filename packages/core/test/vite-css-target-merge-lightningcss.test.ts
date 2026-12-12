import type { InlineConfig, PluginOption } from 'vite'

/**
 * AC-vite-css-target-13: `css.lightningcss.targets`, set by the project or by another plugin, is
 * used whole and never merged key by key; the plugin's two keys fill independently.
 */
import { isDeepStrictEqual } from 'node:util'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { navePlugin } from '../src/vite.ts'
import { makeApp, type ScratchApp } from './helpers/vite-app.ts'
import { bareConfig, FLOOR, FLOOR_APIS, FLOOR_LC, TOKENS_APP } from './helpers/vite-floor.ts'

const TIMEOUT = 180_000
const STATED = { chrome: 130 << 16 }

let app: ScratchApp
beforeAll(() => {
  // eslint-disable-next-line unicorn/no-top-level-assignment-in-function -- the setup hook builds the app the suite shares; a hook cannot return it
  app = makeApp(TOKENS_APP)
})
afterAll(() => {
  app?.dispose()
})

/**
 * A scratch plugin whose normal-order `config` hook returns `targets`.
 */
const targetsPlugin = (): PluginOption => ({
  name: 'scratch-targets',
  config: () => ({ css: { lightningcss: { targets: STATED } } }),
})

/**
 * The control: a scratch plugin that merges the floor key by key into whatever `targets` the
 * project stated, from a `config` hook ordered `post`.
 */
const mergingPlugin = (): PluginOption => ({
  name: 'scratch-merging',
  config: { order: 'post', handler: () => ({ css: { lightningcss: { targets: FLOOR_LC } } }) },
})

const nave = (): PluginOption => navePlugin({ atomic: 'all' })

describe.each(Object.entries(FLOOR_APIS))('on Vite %s', (_name, api) => {
  const resolve = async (
    plugins: PluginOption[],
    extra: InlineConfig = {},
  ): ReturnType<typeof api.resolveConfig> =>
    api.resolveConfig(bareConfig(app.root, 'lightningcss', plugins, extra), 'build')

  describe('AC-vite-css-target-13 — the two keys fill independently', () => {
    it(
      'AC-vite-css-target-13: row p, a project targets of one engine is used whole',
      async () => {
        const resolved = await resolve([nave()], { css: { lightningcss: { targets: STATED } } })

        expect(resolved.css.lightningcss?.targets).toEqual(STATED)
        expect(Object.keys(resolved.css.lightningcss?.targets ?? {})).toEqual(['chrome'])
        expect(resolved.environments.client!.build.cssTarget).toEqual(FLOOR)
      },
      TIMEOUT,
    )

    it(
      'AC-vite-css-target-13: row q, a project targets of {} is used whole',
      async () => {
        const resolved = await resolve([nave()], { css: { lightningcss: { targets: {} } } })

        expect(resolved.css.lightningcss?.targets).toEqual({})
        expect(resolved.environments.client!.build.cssTarget).toEqual(FLOOR)
      },
      TIMEOUT,
    )

    it(
      'AC-vite-css-target-13: row r, a later plugin’s targets equal the no-plugin resolve with that plugin',
      async () => {
        const resolved = await resolve([nave(), targetsPlugin()])
        const baseline = await resolve([targetsPlugin()])

        expect(baseline.css.lightningcss?.targets).toEqual(STATED)
        expect(resolved.css.lightningcss?.targets).toEqual(baseline.css.lightningcss?.targets)
        expect(resolved.environments.client!.build.cssTarget).toEqual(FLOOR)
      },
      TIMEOUT,
    )

    it(
      'AC-vite-css-target-13: row s, a project build.cssTarget alone leaves the targets to the plugin',
      async () => {
        const resolved = await resolve([nave()], { build: { cssTarget: ['chrome130'] } })

        expect(resolved.css.lightningcss?.targets).toEqual(FLOOR_LC)
        expect(resolved.environments.client!.build.cssTarget).toEqual(['chrome130'])
      },
      TIMEOUT,
    )

    it(
      'AC-vite-css-target-13: control, a plugin that merges the floor key by key adds engines to row p',
      async () => {
        const resolved = await resolve([mergingPlugin()], {
          css: { lightningcss: { targets: STATED } },
        })
        const keys = Object.keys(resolved.css.lightningcss?.targets ?? {})

        expect(keys).toEqual(expect.arrayContaining(['edge', 'firefox', 'safari', 'ios_saf']))
        expect(isDeepStrictEqual(resolved.css.lightningcss?.targets, STATED)).toBe(false)
      },
      TIMEOUT,
    )

    // Nave's config hook is ordered post. Vite runs hooks by `order` before `enforce`, so without
    // that order Nave's hook would join the normal bucket and run before a later post-enforced
    // plugin's normal-order hook, which would then merge its engines over the floor key by key.
    it(
      'AC-vite-css-target-13: row t, a later post-enforced plugin’s targets are used whole, not merged over the floor',
      async () => {
        const later: PluginOption = {
          name: 'scratch-targets-post',
          enforce: 'post',
          config: () => ({ css: { lightningcss: { targets: STATED } } }),
        }
        const resolved = await resolve([nave(), later])

        expect(resolved.css.lightningcss?.targets).toEqual(STATED)
        expect(Object.keys(resolved.css.lightningcss?.targets ?? {})).toEqual(['chrome'])
      },
      TIMEOUT,
    )
  })
})
