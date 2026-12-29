/**
 * `next dev` with a linked folder in `pages/`: a page in it that is edited, added or removed is
 * served with its class and its rule, with no restart. On Linux, Turbopack tells only one of two
 * paths to a folder about an edit in it, so a folder declared by its path through the link too
 * would leave the page as it was; CI runs this file on Linux. Next.js 16.5 does not serve these
 * pages, so it runs on the oldest version this package supports.
 */
import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'

import { rendering } from '../helpers/linked-entries.ts'
import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { link } from '../helpers/symlinks.ts'
import { until } from '../helpers/until.ts'

const TIMEOUT = 900_000

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

type Server = Awaited<ReturnType<NextApp['dev']>>

const FLOOR = cells(['floor']).filter((cell) => cell.bundler === 'turbopack')

/**
 * A Pages Router app whose folder `pages/view` is a link.
 */
async function pagesApp(cell: (typeof FLOOR)[number]): Promise<NextApp> {
  const app = createNextApp(undefined, { nextRoot: await nextRootOf(cell) })
  apps.push(app)
  app.delete('app')
  app.write({
    'pages/_app.jsx':
      "import '../styles.css'\n\nexport default function App({ Component, pageProps }) {\n  return <Component {...pageProps} />\n}\n",
    'styles.css': "@import url('@navecss/core/layers');\n@import url('@navecss/core');\n",
    'views/one/index.jsx': rendering('grid'),
  })
  link(app.dir, 'pages/view', 'views/one')
  return app
}

/**
 * Waits until the page at `route` has the class `name` and the CSS it links has its rule.
 */
function untilServed(
  server: Server,
  route: string,
  name: string,
  nudge?: () => void,
): Promise<void> {
  const seen = async (): Promise<{ css: boolean; page: boolean }> => {
    const [{ text }, css] = [await server.get(route), await server.css(route)]
    return { css: css.includes(`.${name}`), page: text.includes(`class="${name}"`) }
  }
  return until(
    async () => {
      const { css, page } = await seen()
      return css && page
    },
    `${route} with the class and the rule of ${name}`,
    {
      explain: async () => `${JSON.stringify(await seen())}\n${server.output().slice(-2000)}`,
      ...(nudge !== undefined && { nudge }),
    },
  )
}

describe.skipIf(SKIP_REASON !== undefined)(
  `next dev with a linked folder in pages/${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  () => {
    it.each(FLOOR.map((cell) => [cell.name, cell] as const))(
      '%s: AC-layer-order-default-44: a page edited, added, edited again and removed is served as it is now, with no restart',
      async (_name, cell) => {
        const app = await pagesApp(cell)
        const server = await app.dev(cell.flags)
        await untilServed(server, '/view', 'nave-grid')

        const steps = [
          { file: 'views/one/index.jsx', route: '/view', atom: 'block', name: 'nave-block' },
          { file: 'views/one/more.jsx', route: '/view/more', atom: 'hidden', name: 'nave-hidden' },
          {
            file: 'views/one/more.jsx',
            route: '/view/more',
            atom: 'relative',
            name: 'nave-relative',
          },
        ]
        for (const { atom, file, name, route } of steps) {
          const write = (): void => app.write({ [file]: rendering(atom) })
          write()
          await untilServed(server, route, name, write)
        }

        app.delete('views/one/more.jsx')
        await until(async () => {
          const css = await server.css('/view')
          return css.includes('.nave-block') && !css.includes('.nave-relative')
        }, 'the CSS without the rule of the removed page')

        expect(await server.css('/view')).toContain('.nave-block')
      },
      TIMEOUT,
    )
  },
)
