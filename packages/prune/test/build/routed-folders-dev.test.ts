/* eslint-disable vitest/expect-expect -- `untilServed` waits for what a row expects and throws when it never comes */
/**
 * `next dev` when a page is added in a new dot folder of `app/` and of `pages/`: it is served with
 * its class and its rule, with no restart, and on webpack also when it was added while the server
 * was stopped. An ordinary page is added first: when Next.js does not serve that one, the row says
 * nothing of the others.
 */
import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'
import type { DevServer } from '../helpers/next-dev.ts'

import { sentFor } from '../helpers/dev-sent.ts'
import { installPackageNotTellingWebpack } from '../helpers/file-links.ts'
import { rendering } from '../helpers/linked-entries.ts'
import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { pause } from '../helpers/next-process.ts'
import { ageFiles, configSavingAtOnce, isStylesheetSaved } from '../helpers/saved-cache.ts'
import { until } from '../helpers/until.ts'

const TIMEOUT = 900_000

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

interface AddedPage {
  readonly atom: string
  readonly className: string
  readonly file: string
  readonly route: string
}

const ORDINARY: AddedPage = {
  file: 'app/plain/x/page.jsx',
  route: '/plain/x',
  atom: 'hidden',
  className: 'nave-hidden',
}

const IN_DOT_FOLDERS: readonly AddedPage[] = [
  {
    file: 'app/.well-known/x/page.jsx',
    route: '/.well-known/x',
    atom: 'grid',
    className: 'nave-grid',
  },
  { file: 'pages/.dot/y.jsx', route: '/.dot/y', atom: 'block', className: 'nave-block' },
]

/**
 * An app with a page in each router, and an `_app` that imports the stylesheet with the atoms.
 */
async function bothRouters(cell: Cell, nextConfig?: string): Promise<NextApp> {
  const app = createNextApp(nextConfig, { nextRoot: await nextRootOf(cell) })
  apps.push(app)
  app.write({
    'pages/_app.jsx':
      "import '../app/globals.css'\n\nexport default function App({ Component, pageProps }) {\n  return <Component {...pageProps} />\n}\n",
    'pages/other.jsx': rendering('inlineFlex'),
  })
  return app
}

/**
 * Whether CSS, or a script that holds CSS as text, has a rule for the class.
 */
function hasRule(sent: string, className: string): boolean {
  return new RegExp(String.raw`\.${className}(?:\\n|\s)*\{`, 'u').test(sent)
}

/**
 * What the server sends for the page: its status, and whether the element has the class and what is
 * sent with it has the rule.
 */
async function seenOf(
  server: DevServer,
  { className, route }: AddedPage,
): Promise<{ hasClass: boolean; isRuleSent: boolean; status: number }> {
  const { status, text } = await server.get(route)
  return {
    status,
    hasClass: text.includes(`class="${className}"`),
    isRuleSent: hasRule(await sentFor(server, route), className),
  }
}

/**
 * Waits until the page is served with its class and its rule.
 */
async function untilServed(app: NextApp, server: DevServer, page: AddedPage): Promise<void> {
  await until(
    async () => {
      const { hasClass, isRuleSent } = await seenOf(server, page)
      return hasClass && isRuleSent
    },
    `${page.route} with the class and the rule of ${page.atom}`,
    {
      nudge: () => app.write({ [page.file]: rendering(page.atom) }),
      explain: async () =>
        `${page.route}: ${JSON.stringify(await seenOf(server, page))}\n${server.output().slice(-2000)}`,
    },
  )
}

/**
 * Next.js sometimes never builds a route added while the server runs. The row is then void: it
 * fails with this text and runs again, once, from a fresh app. A page in a dot folder that is not
 * served beside an ordinary one that is fails the row at once.
 */
const VOID = 'void: Next.js did not serve the ordinary page either'
const RETRY_ON_VOID = { count: 1, condition: new RegExp(VOID, 'u') }

async function untilOrdinaryServed(app: NextApp, server: DevServer): Promise<void> {
  try {
    await untilServed(app, server, ORDINARY)
  } catch (error) {
    throw new Error(`${VOID}\n${String(error)}`, { cause: error })
  }
}

const CELLS = cells().map((cell) => [cell.name, cell] as const)
const WEBPACK_CELLS = CELLS.filter(([, cell]) => cell.bundler === 'webpack')
const [WEBPACK_NEWEST, webpackNewest] = WEBPACK_CELLS.find(([, cell]) => cell.version === 'newest')!

/**
 * How long a page served without its rule is watched before it counts as never getting it.
 */
const WATCHED_MS = 30_000

describe.skipIf(SKIP_REASON !== undefined)(
  `next dev with a new dot folder${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  { retry: RETRY_ON_VOID, timeout: TIMEOUT },
  () => {
    it.each(CELLS)(
      '%s: AC-nextjs-used-atoms-46: a page added in one is served with its class and its rule, with no restart',
      async (_name, cell) => {
        const app = await bothRouters(cell)
        const server = await app.dev(cell.flags)
        await server.untilCss('/', '.nave-flex')
        const first = await sentFor(server, '/')
        for (const { className } of IN_DOT_FOLDERS) expect(hasRule(first, className)).toBe(false)

        app.write({ [ORDINARY.file]: rendering(ORDINARY.atom) })
        await untilOrdinaryServed(app, server)

        for (const page of IN_DOT_FOLDERS) {
          app.write({ [page.file]: rendering(page.atom) })
          await untilServed(app, server, page)
        }
      },
    )

    // Next.js finds these routes as it starts, so there is no ordinary page to wait for, and one
    // added beside them would have webpack build the stylesheet again whatever it was told.
    it.each(
      WEBPACK_CELLS.flatMap(([name, cell]) =>
        IN_DOT_FOLDERS.map((page) => [name, page.file, cell, page] as const),
      ),
    )(
      '%s: AC-nextjs-used-atoms-46: %s, added while the server is stopped, is served with its class and its rule',
      async (_name, _file, cell, page) => {
        const app = await bothRouters(cell, configSavingAtOnce())
        ageFiles(app)
        const stopped = await app.dev(cell.flags)
        await stopped.untilCss('/', '.nave-flex')
        await until(
          () => Promise.resolve(isStylesheetSaved(app, '.nave-flex')),
          'the stylesheet in the cache webpack saves',
        )
        await stopped.stop()

        app.write({ [page.file]: rendering(page.atom) })
        const server = await app.dev(cell.flags)

        await untilServed(app, server, page)
      },
    )

    // The page in `app/` comes with its rule all the same: Next.js builds the stylesheet for a new
    // App Router page itself.
    it(`${WEBPACK_NEWEST}: AC-nextjs-used-atoms-46: D-webpack-not-told: with a copy of the package that does not tell webpack, the page in pages/ is served with its class and never its rule`, async () => {
      const app = await bothRouters(webpackNewest)
      installPackageNotTellingWebpack(app)
      const server = await app.dev(webpackNewest.flags)
      await server.untilCss('/', '.nave-flex')
      app.write({ [ORDINARY.file]: rendering(ORDINARY.atom) })
      await untilOrdinaryServed(app, server)
      const [inApp, inPages] = IN_DOT_FOLDERS as [AddedPage, AddedPage]
      app.write({ [inApp.file]: rendering(inApp.atom) })
      await untilServed(app, server, inApp)

      app.write({ [inPages.file]: rendering(inPages.atom) })
      await until(async () => {
        const { hasClass } = await seenOf(server, inPages)
        return hasClass
      }, `${inPages.route} with the class of ${inPages.atom}`)

      const end = Date.now() + WATCHED_MS
      while (Date.now() < end) {
        expect(await seenOf(server, inPages)).toMatchObject({ hasClass: true, isRuleSent: false })
        await pause(1000)
      }
    })
  },
)
