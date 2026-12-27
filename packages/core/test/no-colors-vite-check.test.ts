/**
 * The layer order check of `navePlugin()` on a page that loads the project's own token file ahead of
 * every Nave stylesheet, with `@navecss/tokens/no-colors` as the Nave token stylesheet: there the
 * sheet's values win over the project's, and the build fails.
 */
import { afterEach, describe, expect, it } from 'vitest'

import type { ScratchApp } from './helpers/vite-app.ts'

import { navePlugin } from '../src/vite.ts'
import { mainOf, pageHtml } from './helpers/layer-order-vite-pages.ts'
import { buildIn, comboName, MINIFIED, type PageBuild } from './helpers/layer-order-vite.ts'
import { makeUsedApp } from './helpers/used-atoms-app.ts'

const PROJECT = './project.css'
const NO_TOKENS = '@navecss/core/no-tokens'
const SHEET = '@navecss/tokens/no-colors'

const apps: ScratchApp[] = []
afterEach(() => {
  for (const app of apps) app.dispose()
  apps.length = 0
})

/**
 * Builds a page whose entry imports `stylesheets`, each a stylesheet of its own, in order.
 */
function build(
  stylesheets: readonly string[],
  combo: (typeof MINIFIED)[number],
): Promise<PageBuild> {
  const app = makeUsedApp(
    {
      'index.html': pageHtml(),
      'src/main.ts': mainOf(...stylesheets),
      'src/project.css': '@layer tokens.presets { :root { --nave-font-size-md: 37px; } }\n',
    },
    'copy',
  )
  apps.push(app)
  return buildIn(app.root, combo, [navePlugin()])
}

describe.each(MINIFIED.map((combo) => ({ combo, name: comboName(combo) })))(
  'AC-non-color-tokens-03: navePlugin() and the order of the sheet and the project’s file ($name)',
  ({ combo }) => {
    it.each([
      ['with core', [PROJECT, NO_TOKENS, SHEET]],
      ['without core', [PROJECT, SHEET]],
    ])(
      'AC-non-color-tokens-03: the project’s file first, %s, fails the build',
      async (_name, files) => {
        const { error, failed } = await build(files, combo)

        expect(failed).toBe(true)
        expect(error).toContain('@layer tokens.presets')
        expect(error).toContain('index.html')
      },
    )

    it('AC-non-color-tokens-03: the same files in the documented order build', async () => {
      const { error, failed } = await build([NO_TOKENS, SHEET, PROJECT], combo)

      expect(error).toBe('')
      expect(failed).toBe(false)
    })
  },
)
