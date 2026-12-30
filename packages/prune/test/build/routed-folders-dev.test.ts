/* eslint-disable vitest/expect-expect -- `untilServed` waits for what a row expects and throws when it never comes */
/**
 * `next dev` when a page is added in a new dot folder of `app/` and of `pages/`. One in
 * `.well-known` is served with its class and its rule. One in a folder with another dot name is too
 * on webpack; on Turbopack its rule can wait until a file the plugin read is edited or the server
 * is started again. An ordinary page is added first: when Next.js does not serve that one, the row
 * says nothing of the others. While a page is waited for, no file but the one just written is.
 */
import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'
import type { DevServer } from '../helpers/next-dev.ts'

import { sentFor } from '../helpers/dev-sent.ts'
import { installPackageWith } from '../helpers/file-links.ts'
import { rendering } from '../helpers/linked-entries.ts'
import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { pause } from '../helpers/next-process.ts'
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

const WELL_KNOWN = [
  {
    file: 'app/.well-known/x/page.jsx',
    route: '/.well-known/x',
    atom: 'grid',
    className: 'nave-grid',
  },
  { file: 'pages/.well-known/y.jsx', route: '/.well-known/y', atom: 'gap', className: 'nave-gap' },
] as const satisfies readonly AddedPage[]

const DOT: AddedPage = {
  file: 'pages/.dot/y.jsx',
  route: '/.dot/y',
  atom: 'block',
  className: 'nave-block',
}

const MORE: AddedPage = {
  file: 'pages/.more/z.jsx',
  route: '/.more/z',
  atom: 'relative',
  className: 'nave-relative',
}

const ADDED = [ORDINARY, ...WELL_KNOWN, DOT, MORE]

/**
 * An app with a page in each router, and an `_app` that imports the stylesheet with the atoms.
 */
async function bothRouters(cell: Cell): Promise<NextApp> {
  const app = createNextApp(undefined, { nextRoot: await nextRootOf(cell) })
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
 * Waits until the page is served as `isAsExpected` says. `nudge` writes the last edit again, the
 * page itself when it is omitted.
 */
async function untilSeen(
  app: NextApp,
  server: DevServer,
  page: AddedPage,
  {
    isAsExpected,
    nudge = () => add(app, page),
    what,
  }: {
    readonly isAsExpected: (seen: Awaited<ReturnType<typeof seenOf>>) => boolean
    readonly nudge?: (() => void) | undefined
    readonly what: string
  },
): Promise<void> {
  await until(
    async () => isAsExpected(await seenOf(server, page)),
    `${page.route} with ${what} of ${page.atom}`,
    {
      nudge,
      explain: async () =>
        `${page.route}: ${JSON.stringify(await seenOf(server, page))}\n${server.output().slice(-2000)}`,
    },
  )
}

const untilServed = (
  app: NextApp,
  server: DevServer,
  page: AddedPage,
  nudge?: () => void,
): Promise<void> =>
  untilSeen(app, server, page, {
    nudge,
    what: 'the class and the rule',
    isAsExpected: ({ hasClass, isRuleSent }) => hasClass && isRuleSent,
  })

const untilClass = (app: NextApp, server: DevServer, page: AddedPage): Promise<void> =>
  untilSeen(app, server, page, { what: 'the class', isAsExpected: ({ hasClass }) => hasClass })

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
const [TURBOPACK_NEWEST, turbopackNewest] = CELLS.find(
  ([, cell]) => cell.bundler === 'turbopack' && cell.version === 'newest',
)!

/**
 * The copy of the package that gives Turbopack another name than `.well-known`.
 */
const NOT_DECLARING = { file: 'messages.js', from: "= '.well-known'", to: "= 'not-well-known'" }

/**
 * How long a page served without its rule is watched before it counts as never getting it.
 */
const WATCHED_MS = 30_000

/**
 * Starts the server, and expects none of the atoms of the pages added later in what it sends.
 */
async function start(app: NextApp, cell: Cell): Promise<DevServer> {
  const server = await app.dev(cell.flags)
  await server.untilCss('/', '.nave-flex')
  const first = await sentFor(server, '/')
  for (const { className } of ADDED) expect(hasRule(first, className)).toBe(false)
  return server
}

const add = (app: NextApp, page: AddedPage): void =>
  app.write({ [page.file]: rendering(page.atom) })

/**
 * Writes `app/page.jsx` with a text it did not have.
 */
function editHomePage(app: NextApp): void {
  app.write({ 'app/page.jsx': `${rendering('flex')}// ${Date.now()}\n` })
}

describe.skipIf(SKIP_REASON !== undefined)(
  `next dev with a new dot folder${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  { retry: RETRY_ON_VOID, timeout: TIMEOUT },
  () => {
    it.each(CELLS)(
      '%s: AC-nextjs-used-atoms-46: a page added in one is served with its class and its rule',
      async (_name, cell) => {
        const app = await bothRouters(cell)
        const server = await start(app, cell)
        add(app, ORDINARY)
        await untilOrdinaryServed(app, server)

        for (const page of WELL_KNOWN) {
          add(app, page)
          await untilServed(app, server, page)
        }

        add(app, DOT)
        if (cell.bundler === 'webpack') {
          await untilServed(app, server, DOT)
          return
        }
        await untilClass(app, server, DOT)
        editHomePage(app)
        await untilServed(app, server, DOT, () => editHomePage(app))

        if (cell.version === 'floor') return
        add(app, MORE)
        await untilClass(app, server, MORE)
        await server.stop()
        const again = await app.dev(cell.flags)
        await untilServed(app, again, MORE)
      },
    )

    it(`${TURBOPACK_NEWEST}: AC-nextjs-used-atoms-46: D-well-known-not-declared: with a copy of the package that does not name the folder, the page in it is served with its class and never its rule`, async () => {
      const app = await bothRouters(turbopackNewest)
      installPackageWith(app, NOT_DECLARING)
      const server = await start(app, turbopackNewest)
      add(app, ORDINARY)
      await untilOrdinaryServed(app, server)
      const [page] = WELL_KNOWN

      add(app, page)
      await untilClass(app, server, page)

      const end = Date.now() + WATCHED_MS
      while (Date.now() < end) {
        expect(await seenOf(server, page)).toMatchObject({ hasClass: true, isRuleSent: false })
        await pause(1000)
      }
    })
  },
)
