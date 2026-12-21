import type { Page } from 'playwright'

/**
 * AC-nextjs-used-atoms-05 on a real build and a real browser: a warm build and a running dev
 * server follow the code, and each declaration the plugin gives the bundler is what makes them.
 *
 * - Warm: a page gains a call, a new route is added, a new component is added and imported. Each
 *   build is green and ships its atom under a new CSS file name.
 * - Dev: the same edits reach the open document with no reload and no restart.
 * - Controls: a scratch copy of the plugin that returns no `dependency` message, and one that
 *   returns no `dir-dependency` message, each with the hook dropped, ship the old layer.
 */
import { readFileSync, rmSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { computed, HAS_CHROMIUM, withPage } from '../helpers/chromium.ts'
import { openPage } from '../helpers/dev-error-page.ts'
import {
  explainEdit,
  noteEarlierRouteNotBuilt,
  rememberRouteNotBuilt,
  RETRY_ON_DEV_ROW,
} from '../helpers/dev-update.ts'
import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import {
  builtPage,
  layerAtoms,
  pageCalling,
  scratchLogOf,
  scratchRuns,
  useScratchPlugin,
} from '../helpers/s3-used-atoms.ts'
import { until } from '../helpers/until.ts'

const TIMEOUT = 900_000

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) {
    await app.remove()
    rmSync(scratchLogOf(app), { force: true })
  }
  apps.length = 0
})

const NEW_ROUTE = [
  "import { cx } from '@navecss/core/cx'",
  '',
  'export default function New() {',
  '  return <p id="n" className={cx(\'block\')}>new</p>',
  '}',
  '',
].join('\n')

const EXTRA = [
  "import { cx } from '@navecss/core/cx'",
  '',
  'export function Extra() {',
  "  return <p className={cx('hidden')}>extra</p>",
  '}',
  '',
].join('\n')

const PAGE_WITH_EXTRA = [
  "import { cx } from '@navecss/core/cx'",
  "import { Extra } from '@/components/Extra'",
  '',
  'export default function Page() {',
  "  return <div id=\"t\" className={cx('flex', 'grid')}><Extra /></div>",
  '}',
  '',
].join('\n')

async function newApp(cell: Cell): Promise<NextApp> {
  const app = createNextApp(undefined, { nextRoot: await nextRootOf(cell) })
  apps.push(app)
  return app
}

/**
 * Builds the app, expecting it to be green.
 */
async function buildGreen(app: NextApp, cell: Cell): Promise<void> {
  const run = await app.next(['build', ...cell.flags])
  expect(run.code, run.output).toBe(0)
}

/**
 * What the page function below reads of the document.
 */
interface SheetsOfDocument {
  readonly document: {
    readonly styleSheets: Iterable<{ readonly cssRules: Iterable<{ readonly cssText: string }> }>
  }
}

/**
 * Whether the document's stylesheets hold a rule for the atom's class, in the browser. The class
 * name goes in as the function's argument, so no code is built from it.
 */
async function isRuleIn(page: Page, className: string): Promise<boolean> {
  return await page.evaluate((name) => {
    const { document } = globalThis as unknown as SheetsOfDocument
    const pattern = new RegExp(String.raw`\.${name}(?![\w-])`)
    return [...document.styleSheets].some((sheet) => {
      try {
        return [...sheet.cssRules].some((rule) => pattern.test(rule.cssText))
      } catch {
        return false
      }
    })
  }, className)
}

/**
 * What the page function below reads of the document: its address, whether it has loaded, and its
 * stylesheet links.
 */
interface LinksOfDocument {
  readonly document: {
    readonly querySelectorAll: (selector: string) => Iterable<{
      readonly getAttribute: (name: string) => string | null
      readonly sheet: { readonly cssRules: { readonly length: number } } | null
    }>
    readonly readyState: string
  }
  readonly location: { readonly href: string }
}

/**
 * What the open document looks like, as a sentence: where it is, and each stylesheet link with
 * the number of rules the browser applied from it.
 */
async function documentState(page: Page): Promise<string> {
  return await page.evaluate(() => {
    const { document, location } = globalThis as unknown as LinksOfDocument
    const links = [...document.querySelectorAll('link[rel="stylesheet"]')].map((link) => {
      const rules = link.sheet === null ? 'not applied' : `${link.sheet.cssRules.length} rules`
      return `${link.getAttribute('href')} (${rules})`
    })
    const held = links.length === 0 ? 'no stylesheet link' : links.join(', ')
    return `${location.href} is ${document.readyState}, with ${held}`
  })
}

const PROBE = '--nave-hmr-probe'

/**
 * Waits until an edit of the app's stylesheet reaches the open document, so the browser is known
 * to receive the stylesheet's updates before the row's own edit. Once the page has loaded, its
 * hot-reload client asks the server for the updates of the files the page links. Next.js 16.2.0
 * on Turbopack takes what the server holds when that request arrives as the browser's version and
 * drops the first result it computes (16.4.1 sends that result when it is an update). An edit that
 * lands before the request is then never sent: the server serves the new rule to a fresh request,
 * and the open document keeps the old stylesheet, however often the same text is written again.
 * Each write here gives a custom property a new value, so a write that came too early is followed
 * by one the browser receives.
 */
async function untilStylesheetUpdatesArrive(app: NextApp, page: Page): Promise<void> {
  const sheet = readFileSync(path.join(app.dir, 'app/globals.css'), 'utf8')
  let probe = 0
  const writeProbe = (): void => {
    probe += 1
    app.write({ 'app/globals.css': `${sheet}:root { ${PROBE}: ${probe}; }\n` })
  }
  writeProbe()
  await until(
    async () => {
      const value = await computed(page, 'html', PROBE)
      return value.trim() !== ''
    },
    `the ${PROBE} rule in the open document`,
    { nudge: writeProbe, explain: () => documentState(page) },
  )
}

/**
 * Writes the page with `cx('flex', 'grid')`.
 */
function writePageWithGrid(app: NextApp): void {
  app.write({ 'app/page.jsx': pageCalling("'flex', 'grid'") })
}

/**
 * Writes the route `/new`, which calls `cx('block')`.
 */
function writeNewRoute(app: NextApp): void {
  app.write({ 'app/new/page.jsx': NEW_ROUTE })
}

const CELLS = cells().map((cell) => [cell.name, cell] as const)
// Turbopack runs the stylesheet again on every build, so the control for directories has nothing
// to show there: it runs on webpack.
const NEWEST = cells(['newest'])
  .filter((cell) => cell.bundler === 'webpack')
  .map((cell) => [cell.name, cell] as const)

describe.skipIf(SKIP_REASON !== undefined || !HAS_CHROMIUM)(
  `a warm build and a running dev server follow the code${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  () => {
    it.each(CELLS)(
      '%s: AC-nextjs-used-atoms-05: each warm build ships its new atom under a new CSS file name',
      async (_name, cell) => {
        const app = await newApp(cell)
        await buildGreen(app, cell)
        let previous = builtPage(app, '/')
        expect(layerAtoms(previous.css)).toEqual(['flex'])

        // (a) the page gains `cx('grid')`.
        app.write({ 'app/page.jsx': pageCalling("'flex', 'grid'") })
        await buildGreen(app, cell)
        const a = builtPage(app, '/')
        expect(layerAtoms(a.css)).toContain('grid')
        expect(a.names, '(a) ships a new CSS file name').not.toEqual(previous.names)
        previous = a

        // (b) a new route calls `cx('block')`.
        app.write({ 'app/new/page.jsx': NEW_ROUTE })
        await buildGreen(app, cell)
        const b = builtPage(app, '/new')
        expect(layerAtoms(b.css)).toContain('block')
        expect(b.names, '(b) ships a new CSS file name').not.toEqual(previous.names)
        expect(builtPage(app, '/').names, 'both routes link the same file').toEqual(b.names)
        previous = b

        // (c) a new component calls `cx('hidden')`, and the page imports it.
        app.write({ 'components/Extra.jsx': EXTRA, 'app/page.jsx': PAGE_WITH_EXTRA })
        await buildGreen(app, cell)
        const c = builtPage(app, '/')
        expect(layerAtoms(c.css)).toContain('hidden')
        expect(layerAtoms(c.css)).toContain('block')
        expect(c.names, '(c) ships a new CSS file name').not.toEqual(previous.names)
      },
      TIMEOUT,
    )

    it.each(CELLS)(
      '%s: AC-nextjs-used-atoms-05: next dev gives the open document the new rules, with no reload and no restart',
      { retry: RETRY_ON_DEV_ROW, timeout: TIMEOUT },
      async (_name, cell) => {
        noteEarlierRouteNotBuilt()
        const app = await newApp(cell)
        const server = await app.dev(cell.flags)
        // The first request waits until the server answers and has compiled `/`.
        await server.css('/')
        // The browser uses `localhost`: the server refuses its hot-reload socket to `127.0.0.1`.
        const origin = server.origin.replace('127.0.0.1', 'localhost')
        await withPage(async (page) => {
          // A page that answers 500 has no stylesheet to wait for. When Next.js found one of its
          // manifests empty, the page is loaded again first; otherwise, or when every load did, the
          // attempt ends there with the server's output, and runs again once after the second.
          await openPage(page, `${origin}/`, server.output)
          // The document holds the page's rule once the browser has applied the stylesheet. Asked
          // at the instant `load` fires, the remote browser job found no `nave-flex` rule in 3 of
          // 9 recent runs, on the webpack cells only, and more than 30 runs on a laptop never did;
          // so the row waits for it, and says what the document held if it never comes. A run that
          // had to wait prints what the document held at `load` and whether the rule came to that
          // document or to a reloaded one: a green run cannot otherwise tell a stylesheet applied
          // late from one served without the rule and fixed by an update.
          const atLoad = (await isRuleIn(page, 'nave-flex')) ? '' : await documentState(page)
          await page.evaluate('window.__loaded = 1')
          await until(
            () => isRuleIn(page, 'nave-flex'),
            'the nave-flex rule in the open document',
            {
              explain: async () => `${await documentState(page)}\n${server.output().slice(-2000)}`,
            },
          )
          if (atLoad !== '') {
            const isSameDocument = await page.evaluate<boolean>('window.__loaded === 1')
            // eslint-disable-next-line no-console -- the one line a run whose rule came after load prints, read by whoever reads the CI log
            console.log(
              `the nave-flex rule came after load, to ${isSameDocument ? 'the same' : 'a reloaded'} document; at load: ${atLoad}`,
            )
          }
          // The mark is set on the document that has the page's rule: the edit below must not
          // reload this one.
          await page.evaluate('window.__mark = 1')
          expect(await isRuleIn(page, 'nave-grid')).toBe(false)
          await untilStylesheetUpdatesArrive(app, page)

          // (a) the page gains `cx('grid')`: the same document gets the rule.
          writePageWithGrid(app)
          await until(
            async () =>
              (await isRuleIn(page, 'nave-grid')) &&
              (await page.evaluate<boolean>(
                "document.querySelector('#t').className.includes('nave-grid')",
              )),
            'the nave-grid rule on #t in the open document',
            {
              nudge: () => writePageWithGrid(app),
              explain: () => explainEdit(() => documentState(page), server, '/', 'nave-grid'),
            },
          )
          expect(
            await page.evaluate<number>('window.__mark'),
            'the document was not reloaded',
          ).toBe(1)

          // (b) a new route is requested and has its rule. A route Next.js never builds answers 404
          // for the whole wait: the failure says so, and the row runs once more.
          writeNewRoute(app)
          try {
            await until(
              async () => {
                await page.goto(`${origin}/new`, { waitUntil: 'load' })
                return isRuleIn(page, 'nave-block')
              },
              'the nave-block rule on /new',
              {
                nudge: () => writeNewRoute(app),
                explain: () => explainEdit(() => documentState(page), server, '/new', 'nave-block'),
              },
            )
          } catch (error) {
            rememberRouteNotBuilt(error)
            throw error
          }
          expect(server.output(), 'the server was not restarted').not.toMatch(/restart/i)
        })
      },
    )

    it.each(CELLS)(
      '%s: AC-nextjs-used-atoms-05: control (dependency messages): without them a warm build keeps the previous layer',
      async (_name, cell) => {
        const app = await newApp(cell)
        useScratchPlugin(app, 'both')
        await buildGreen(app, cell)
        // The scratch copy removed messages the real plugin returned, so the fixture reaches the case.
        const cold = scratchRuns(app)
        expect(cold.length).toBeGreaterThan(0)
        expect(cold.at(-1)).toBeGreaterThan(0)
        const before = builtPage(app, '/')
        expect(layerAtoms(before.css)).toEqual(['flex'])

        app.write({ 'app/page.jsx': pageCalling("'flex', 'grid'") })
        await buildGreen(app, cell)
        const after = builtPage(app, '/')
        const isRanAgain = scratchRuns(app).length > cold.length
        const isStale = !layerAtoms(after.css).includes('grid')
        const isSameName = after.names.join(',') === before.names.join(',')
        // On Turbopack the stylesheet runs again on every build once the hand-off variable is set
        // (measured on 16.2.0 and on 16.4.1, with every message dropped), so there the control
        // cannot show a stale layer: the row asserts the re-run, so a Next.js that serves the
        // stylesheet from its cache again turns it red. Webpack serves the stylesheet from its
        // cache, and the control shows the stale layer there.
        expect(isStale, 'the layer is the previous one exactly when the plugin did not run').toBe(
          !isRanAgain,
        )
        expect(isSameName, 'the CSS file name is the previous one exactly when the layer is').toBe(
          isStale,
        )
        const isRerunCell = cell.bundler === 'turbopack'
        expect(
          isRanAgain,
          isRerunCell
            ? 'Turbopack ran the stylesheet again after the edit'
            : 'the stylesheet was served from the bundler cache, so the plugin did not run again',
        ).toBe(isRerunCell)
      },
      TIMEOUT,
    )

    it.each(NEWEST)(
      '%s: AC-nextjs-used-atoms-05: control (directories): without them a new route from a cold first build ships without its atom',
      async (_name, cell) => {
        const app = await newApp(cell)
        useScratchPlugin(app, 'dir-dependency')
        await buildGreen(app, cell)
        const cold = scratchRuns(app)
        expect(cold.length).toBeGreaterThan(0)
        expect(cold.at(-1)).toBeGreaterThan(0)
        const before = builtPage(app, '/')

        app.write({ 'app/new/page.jsx': NEW_ROUTE })
        await buildGreen(app, cell)
        const route = builtPage(app, '/new')
        expect(scratchRuns(app), 'the plugin did not run again').toHaveLength(cold.length)
        expect(layerAtoms(route.css), '/new is built and links the old layer').toEqual(['flex'])
        expect(route.names).toEqual(before.names)
      },
      TIMEOUT,
    )
  },
)
