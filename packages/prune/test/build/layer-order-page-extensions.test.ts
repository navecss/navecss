/**
 * Real `next build` runs of an app whose `pageExtensions` holds only extensions with a dot of their
 * own, so its files are `layout.page.jsx` and `page.page.jsx`: the layer order check passes the app
 * whose order holds and stops the one whose order does not, on both bundlers and both versions.
 * Two extensions are set because Next.js on webpack fails to build an app that sets only one.
 */
import { describe, expect, it } from 'vitest'

import type { Shape } from '../helpers/layer-order-strict-next.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { layoutOf } from '../helpers/layer-order-next-apps.ts'
import {
  both,
  buildSplit,
  configOf,
  orderLines,
  stopCount,
  textLines,
} from '../helpers/layer-order-strict-next.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { createUnorderedApp } from '../helpers/unordered-app.ts'

const TIMEOUT = 900_000
const suffix = SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`

const PAGE = 'export default function Page() {\n  return <main />\n}\n'
const NESTED = 'export default function Layout({ children }) {\n  return children\n}\n'
const OVERRIDES = '@layer overrides {\n  .over {\n    color: red;\n  }\n}\n'

/**
 * Builds the app with the root layout's imports in the given order: its page imports a stylesheet
 * that registers one of Nave's layers, and `/shop` has a layout and a `loading` file of its own.
 */
async function built(
  cell: Cell,
  shape: Shape,
  imports: readonly string[],
): ReturnType<typeof buildSplit> {
  const config = configOf(shape, "{ pageExtensions: ['page.jsx', 'page.js'] }")
  const app = createUnorderedApp(config, { nextRoot: await nextRootOf(cell) })
  try {
    app.delete('app/layout.jsx')
    app.delete('app/page.jsx')
    app.write({
      'app/layout.page.jsx': layoutOf(imports).replace('<Header />', ''),
      'app/over.css': OVERRIDES,
      'app/page.page.jsx': `import './over.css'\n\n${PAGE}`,
      'app/shop/layout.page.jsx': NESTED,
      'app/shop/loading.page.jsx': PAGE,
      'app/shop/page.page.jsx': PAGE,
    })
    return await buildSplit(app, cell)
  } finally {
    await app.remove()
  }
}

describe.skipIf(SKIP_REASON !== undefined)(
  `the layer order check on files named layout.page.jsx and page.page.jsx${suffix}`,
  () => {
    it.each(cells())(
      '$name: an app whose root layout imports Nave first builds with nothing printed',
      async (cell) => {
        const run = await built(cell, 'opt-in', ["import './globals.css'"])

        expect(run.code, both(run)).toBe(0)
        expect(orderLines(`${run.stdout}\n${run.stderr}`), both(run)).toEqual([])
      },
      TIMEOUT,
    )

    it.each(cells())(
      '$name: an app whose root layout imports an override before Nave is stopped by default, naming both routes',
      async (cell) => {
        const run = await built(cell, 'default', ["import './over.css'", "import './globals.css'"])

        expect(run.code, both(run)).not.toBe(0)
        const lines = textLines(run.stderr)
        expect(lines, both(run)).toHaveLength(2)
        for (const route of ['/', '/shop']) {
          expect(lines.join('\n')).toContain(`the layers on route ${route} are out of Nave's order`)
        }
        expect(lines.every((line) => line.includes('the first import of app/layout.'))).toBe(true)
        expect(stopCount(run.stderr), both(run)).toBe(2)
      },
      TIMEOUT,
    )
  },
)
