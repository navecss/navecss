/**
 * AC-nextjs-used-atoms-45 on `next dev` with Turbopack: a page follows an edit to a component it
 * reaches through a symbolic link to a directory. Linux gives one watch to each directory, so a file
 * the plugin declares by the path of the link takes the events of the component's own path, and the
 * page keeps its old class while the stylesheet is built for the new one. macOS reports both paths,
 * so the test passes there either way.
 */
import { mkdirSync, symlinkSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'

import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { until } from '../helpers/until.ts'

const TIMEOUT = 900_000

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

/**
 * The ways a page can reach a component through a linked directory: what its page imports, and the
 * file that is edited.
 */
const ROUTES = [
  { route: 'base', specifier: 'comp', file: 'real/comp/index.js' },
  { route: 'relative', specifier: '../../near/card', file: 'store/card/index.js' },
  { route: 'alias', specifier: '@/panel', file: 'shelf/panel/index.js' },
  { route: 'package', specifier: 'kit', file: 'packages/kit/index.js' },
] as const

const LINKS = [
  { at: 'src', to: 'real' },
  { at: 'near', to: 'store' },
  { at: 'far', to: 'shelf' },
  { at: 'node_modules/kit', to: '../packages/kit' },
] as const

const classOf = (atom: string): string =>
  `import { cx } from '@navecss/core/cx'\n\nexport const look = cx('${atom}')\n`

const pageImporting = (specifier: string): string =>
  [
    `import { look } from '${specifier}'`,
    '',
    'export default function Page() {',
    '  return <div id="t" className={look} />',
    '}',
    '',
  ].join('\n')

/**
 * An app with one page for each of `ROUTES`, every component using `grid`.
 */
function appWithLinks(): NextApp {
  const app = createNextApp()
  apps.push(app)
  app.write({
    'jsconfig.json': JSON.stringify({
      compilerOptions: { baseUrl: './src', paths: { '@/*': ['../far/*'] } },
    }),
    ...Object.fromEntries(ROUTES.map(({ file }) => [file, classOf('grid')])),
    ...Object.fromEntries(
      ROUTES.map(({ route, specifier }) => [`app/${route}/page.jsx`, pageImporting(specifier)]),
    ),
  })
  for (const { at, to } of LINKS) {
    mkdirSync(path.dirname(path.join(app.dir, at)), { recursive: true })
    symlinkSync(to, path.join(app.dir, at), 'dir')
  }
  return app
}

describe.skipIf(SKIP_REASON !== undefined)(
  `a component behind a linked directory${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  () => {
    it(
      'AC-nextjs-used-atoms-45: turbopack: next dev serves the class and the rule of each edit',
      async () => {
        const app = appWithLinks()
        const server = await app.dev([])
        const served = async (route: string): Promise<{ css: string; page: string }> => {
          const { text } = await server.get(`/${route}`)
          return {
            page: /id="t"[^>]*/u.exec(text)?.[0] ?? text,
            css: await server.css(`/${route}`),
          }
        }
        const untilServed = (route: string, atom: string): Promise<void> =>
          until(
            async () => {
              const { page, css } = await served(route)
              return page.includes(`nave-${atom}`) && css.includes(`.nave-${atom}`)
            },
            `/${route} to use ${atom} and its stylesheet to hold it`,
            {
              deadlineMs: 60_000,
              explain: async () => {
                const { page, css } = await served(route)
                return `page: ${page}\ncss: ${css.match(/\.nave-[a-z]+/gu)?.join(' ') ?? 'no atom'}`
              },
            },
          )
        for (const { route } of ROUTES) await untilServed(route, 'grid')

        for (const { route, file } of ROUTES) {
          for (const atom of ['flex', 'block']) {
            app.write({ [file]: classOf(atom) })
            await expect(untilServed(route, atom)).resolves.toBeUndefined()
          }
        }
      },
      TIMEOUT,
    )
  },
)
