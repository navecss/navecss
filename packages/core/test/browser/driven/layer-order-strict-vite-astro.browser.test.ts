/**
 * AC-layer-order-strict-21, the Astro fixture: Astro writes its own HTML, so the plugin's client
 * environment writes no HTML page. Each build runs through Astro's own command and its outcome is
 * recorded here, as measured: under `uncheckedLayerOrder: 'error'`, the fixture of the layer order
 * criteria for Astro (as written, with its pages that hold islands), the same fixture with no
 * island page, and one page holding a single `client:load` island each exit non-zero with the
 * no-page failure once on stderr, after Astro built its two Vite environments and before it
 * generated a route; under the written default each exits 0 with nothing printed.
 */
/* eslint-disable unicorn/no-null -- a child process exit code and a JSON field are null by contract */
import { afterAll, describe, expect, it } from 'vitest'

import type { AstroApp } from '../../helpers/astro-app.ts'

import { viteNoPagesError } from '../../../src/vite-layer-order-messages.ts'
import { makeAstroApp } from '../../helpers/astro-app.ts'
import { shapeFiles } from '../../helpers/astro-shapes.ts'
import { countIn, orderLinesOf, runAstroCli } from '../../helpers/layer-order-strict-vite-cli.ts'

const apps: AstroApp[] = []
afterAll(() => {
  for (const app of apps) app.dispose()
})

const KEEP = "keep: ['inlineFlex', 'wFull', 'truncate']"
const WITHOUT_PAGES = {
  'src/pages/index.astro': null,
  'src/pages/about.astro': null,
  'src/pages/dyn.astro': null,
}
const ONE_ISLAND = `---
import Layout from '../layouts/Layout.astro'
import Load from '../components/Load.tsx'
---
<Layout><Load client:load /></Layout>
`

const FIXTURES: readonly (readonly [string, Record<string, string | null>])[] = [
  ['as the criteria for Astro write it (its pages hold islands)', shapeFiles(false)],
  ['with no page that holds an island', { ...shapeFiles(false), ...WITHOUT_PAGES }],
  [
    'with one page holding one client:load island',
    { ...shapeFiles(false), ...WITHOUT_PAGES, 'src/pages/index.astro': ONE_ISLAND },
  ],
]

/**
 * Builds the fixture with `astro build` under the option text `options`.
 */
async function built(
  files: Record<string, string | null>,
  options: string,
): ReturnType<typeof runAstroCli> {
  const app = makeAstroApp({ files, options: `{ ${KEEP}${options} }` })
  apps.push(app)
  return runAstroCli(app.root)
}

describe('AC-layer-order-strict-21: the Astro fixture under the opt-in, recorded', () => {
  it.each(FIXTURES)(
    'AC-layer-order-strict-21: %s exits non-zero with the no-page failure once, before any route is generated',
    async (_name, files) => {
      const run = await built(files, ", uncheckedLayerOrder: 'error'")

      expect(run.code).toBe(1)
      expect(countIn(run.stderr, viteNoPagesError('client'))).toBe(1)
      expect(orderLinesOf(run.stdout)).toEqual([])
      expect(countIn(run.stdout, '[vite] ✓ built')).toBeGreaterThan(0)
      expect(run.stdout).not.toContain('generating static routes')
    },
  )

  it.each(FIXTURES)(
    'AC-layer-order-strict-21: default control, %s exits 0 and prints nothing from the check',
    async (_name, files) => {
      for (const options of ['', ", uncheckedLayerOrder: 'warn'"]) {
        const run = await built(files, options)

        expect(run.code, run.stderr).toBe(0)
        expect(orderLinesOf(`${run.stdout}${run.stderr}`)).toEqual([])
        expect(run.stdout).toContain('generating static routes')
      }
    },
  )
})
