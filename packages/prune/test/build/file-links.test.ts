/**
 * AC-nextjs-used-atoms-45 on real webpack builds and dev servers: a symbolic link to a file below
 * a directory the plugin declares makes webpack lose what it knew the stylesheet depends on, and
 * an edit still runs the plugin again and ships what the code uses.
 */
import {
  chmodSync,
  lutimesSync,
  readdirSync,
  readFileSync,
  renameSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import path from 'node:path'
import { gunzipSync } from 'node:zlib'
import { afterEach, describe, expect, it } from 'vitest'

import type { LinkedApp, LinkPlace } from '../helpers/file-links.ts'
import type { Run } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import {
  component,
  createLinkedApp,
  installPackageCopy,
  installPackageLeavingWebpackAlone,
  recordTime,
} from '../helpers/file-links.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells } from '../helpers/next-cells.ts'
import { noteNextCrash, RETRY_ON_NEXT_CRASH } from '../helpers/next-crash.ts'
import { until } from '../helpers/until.ts'

const TIMEOUT = 900_000

const apps: LinkedApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

const WEBPACK_CELLS = cells()
  .filter((cell) => cell.bundler === 'webpack')
  .map((cell) => [cell.name, cell] as const)
const WEBPACK_NEWEST = cells(['newest']).find((cell) => cell.bundler === 'webpack')!

const CONFIG = [
  "import { withNave } from '@navecss/prune'",
  '',
  "export default withNave({ transpilePackages: ['@acme/ui'] })",
  '',
].join('\n')

/**
 * The same config with webpack's cache written 0.3 seconds after a compile. By default a dev
 * server writes it only after a minute with nothing to do.
 */
const CONFIG_SAVING_AT_ONCE = [
  "import { withNave } from '@navecss/prune'",
  '',
  'export default withNave({',
  "  transpilePackages: ['@acme/ui'],",
  '  webpack: (config) => {',
  '    config.cache.idleTimeout = 300',
  '    config.cache.idleTimeoutForInitialStore = 300',
  '    config.cache.idleTimeoutAfterLargeChanges = 300',
  '    return config',
  '  },',
  '})',
  '',
].join('\n')

/**
 * A loader that is not the package's: it declares the directory of the file it is given and
 * returns the text of each Markdown file there, one of them read through a link.
 */
const NOTES_LOADER = [
  "const fs = require('node:fs')",
  "const path = require('node:path')",
  '',
  'module.exports = function () {',
  '  const directory = path.dirname(this.resourcePath)',
  '  this.addContextDependency(directory)',
  "  const notes = fs.readdirSync(directory).filter((name) => name.endsWith('.md'))",
  "  const texts = notes.map((name) => fs.readFileSync(path.join(directory, name), 'utf8').trim())",
  "  return `export default ${JSON.stringify(texts.join(' '))}`",
  '}',
  '',
].join('\n')

const CONFIG_WITH_NOTES_LOADER = [
  "import { withNave } from '@navecss/prune'",
  '',
  'export default withNave({',
  "  transpilePackages: ['@acme/ui'],",
  '  webpack: (config, { dir }) => {',
  '    const use = [`${dir}/notes-loader.cjs`]',
  String.raw`    config.module.rules.push({ test: /index\.notes$/, type: 'javascript/auto', use })`,
  '    return config',
  '  },',
  '})',
  '',
].join('\n')

const NOTES_PAGE = [
  "import { cx } from '@navecss/core/cx'",
  '',
  "import notes from '../notes/index.notes'",
  '',
  'export default function Page() {',
  "  return <div className={cx('flex')}>{notes}</div>",
  '}',
  '',
].join('\n')

const POSTCSS_CONFIG_ON_TWO_LINES =
  "export default {\n  plugins: { '@navecss/prune/postcss': {} },\n}\n"

/**
 * An app on the cell with a link to a file in each of `places`, removed after the test.
 */
async function linkedApp(
  cell: Cell,
  places: readonly LinkPlace[],
  config: string = CONFIG,
): Promise<LinkedApp> {
  const app = await createLinkedApp(cell, places, config)
  apps.push(app)
  return app
}

/**
 * Builds the app on the cell's bundler and notes Next.js 16.2.0's crash if the build printed it.
 */
async function build(app: LinkedApp, cell: Cell): Promise<Run> {
  const run = await app.next(['build', ...cell.flags])
  noteNextCrash(run.output)
  return run
}

/**
 * Makes `edit`, builds, and expects the build to exit 0 with the plugin run again and `atom`
 * shipped, which the CSS built before the edit did not hold.
 */
async function expectEditToShip(
  app: LinkedApp,
  cell: Cell,
  { atom, edit }: { readonly atom: string; readonly edit: () => void },
): Promise<void> {
  expect(app.builtCss(), `${atom} is not there before the edit`).not.toContain(atom)
  const written = recordTime(app)
  edit()
  const warm = await build(app, cell)
  expect(warm.code, warm.output).toBe(0)
  expect(recordTime(app), 'the plugin ran again and wrote the record').not.toBe(written)
  expect(app.builtCss()).toContain(atom)
}

/**
 * Dates every file the app was made of an hour back. Webpack does not trust a file written within
 * the last seconds, and builds what read it again whatever else it knows.
 */
function ageFiles(app: LinkedApp): void {
  const then = new Date(Date.now() - 3_600_000)
  const age = (directory: string): void => {
    const entries = readdirSync(directory, { withFileTypes: true })
    for (const entry of entries) {
      if (entry.name === 'node_modules' || entry.name === '.next') continue
      const at = path.join(directory, entry.name)
      if (entry.isDirectory()) age(at)
      lutimesSync(at, then, then)
    }
  }
  age(app.top)
}

/**
 * Whether the cache webpack saved for the browser's compile holds the app's stylesheet.
 */
function isStylesheetSaved(app: LinkedApp, atom: string): boolean {
  const saved = path.join(app.dir, '.next/dev/cache/webpack/client-development')
  return readdirSync(saved)
    .filter((name) => /^\d+\.pack\.gz$/u.test(name))
    .some((name) => gunzipSync(readFileSync(path.join(saved, name))).includes(atom))
}

describe.skipIf(SKIP_REASON !== undefined)(
  `a symbolic link to a file below a declared directory${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  () => {
    describe.each(WEBPACK_CELLS)('%s', { retry: RETRY_ON_NEXT_CRASH }, (_name, cell) => {
      it(
        'AC-nextjs-used-atoms-45: with links at the root, in app/ and in lib/, an edit to an imported module ships on the warm build',
        async () => {
          const app = await linkedApp(cell, ['root', 'app', 'lib'])
          const cold = await build(app, cell)
          expect(cold.code, cold.output).toBe(0)

          await expectEditToShip(app, cell, {
            atom: '.nave-grid',
            edit: () => app.write({ 'lib/box.jsx': component('Box', 'grid') }),
          })
        },
        TIMEOUT,
      )

      it(
        'AC-nextjs-used-atoms-45: with a link at the root alone, an edit to the PostCSS config runs the plugin again, and one to the page ships',
        async () => {
          const app = await linkedApp(cell, ['root'])
          const cold = await build(app, cell)
          expect(cold.code, cold.output).toBe(0)
          const written = recordTime(app)

          app.write({ 'postcss.config.mjs': POSTCSS_CONFIG_ON_TWO_LINES })
          const configured = await build(app, cell)
          expect(configured.code, configured.output).toBe(0)
          expect(recordTime(app), 'the plugin ran again and wrote the record').not.toBe(written)

          await expectEditToShip(app, cell, {
            atom: '.nave-grid',
            edit: () => app.write({ 'app/page.jsx': component('Page', 'grid') }),
          })
        },
        TIMEOUT,
      )

      it(
        'AC-nextjs-used-atoms-45: with a link in app/, a page added there ships its atom',
        async () => {
          const app = await linkedApp(cell, ['app'])
          const cold = await build(app, cell)
          expect(cold.code, cold.output).toBe(0)

          await expectEditToShip(app, cell, {
            atom: '.nave-grid',
            edit: () => app.write({ 'app/later/page.jsx': component('Later', 'grid') }),
          })
        },
        TIMEOUT,
      )

      it(
        'AC-nextjs-used-atoms-45: a page that is a link to a file outside the app ships an edit to that file',
        async () => {
          const app = await linkedApp(cell, ['page'])
          const cold = await build(app, cell)
          expect(cold.code, cold.output).toBe(0)

          await expectEditToShip(app, cell, {
            atom: '.nave-grid',
            edit: () => app.writeLinkedPage('grid'),
          })
        },
        TIMEOUT,
      )

      it(
        'AC-nextjs-used-atoms-45: next dev started again after an edit made while it was stopped serves the new atom',
        async () => {
          const app = await linkedApp(cell, ['root', 'app', 'lib'], CONFIG_SAVING_AT_ONCE)
          ageFiles(app)
          const first = await app.dev(cell.flags)
          await first.untilCss('/', '.nave-gap')
          await until(
            () => Promise.resolve(isStylesheetSaved(app, '.nave-gap')),
            'the stylesheet in the cache webpack saves',
          )
          await first.stop()

          app.write({ 'lib/box.jsx': component('Box', 'grid') })
          const second = await app.dev(cell.flags)

          await second.untilCss('/', '.nave-grid', { deadlineMs: 120_000 })
          expect(await second.css('/')).not.toContain('.nave-gap')
        },
        TIMEOUT,
      )

      it(
        'AC-nextjs-used-atoms-45: control, with no link a warm build right after the cold one does not run the plugin',
        async () => {
          const app = await linkedApp(cell, [])
          const cold = await build(app, cell)
          expect(cold.code, cold.output).toBe(0)
          const written = recordTime(app)

          const warm = await build(app, cell)

          expect(warm.code, warm.output).toBe(0)
          expect(recordTime(app)).toBe(written)
        },
        TIMEOUT,
      )
    })

    it(
      'webpack, newest: AC-nextjs-used-atoms-45: with a link in a linked workspace package, an edit to its code ships on the warm build',
      async () => {
        const app = await linkedApp(WEBPACK_NEWEST, ['package'])
        const cold = await build(app, WEBPACK_NEWEST)
        expect(cold.code, cold.output).toBe(0)

        await expectEditToShip(app, WEBPACK_NEWEST, {
          atom: '.nave-grid',
          edit: () => app.writePackage('grid'),
        })
      },
      TIMEOUT,
    )

    it(
      'webpack, newest: AC-nextjs-used-atoms-45: with a file in lib/ that cannot be read, an edit to a module beside it ships on the warm build',
      async () => {
        const app = await linkedApp(WEBPACK_NEWEST, [])
        app.write({ 'lib/private.txt': 'private\n' })
        chmodSync(path.join(app.dir, 'lib/private.txt'), 0o000)
        expect(
          () => readFileSync(path.join(app.dir, 'lib/private.txt')),
          'the file cannot be read, which a run as root can',
        ).toThrow()
        const cold = await build(app, WEBPACK_NEWEST)
        expect(cold.code, cold.output).toBe(0)

        await expectEditToShip(app, WEBPACK_NEWEST, {
          atom: '.nave-grid',
          edit: () => app.write({ 'lib/box.jsx': component('Box', 'grid') }),
        })
      },
      TIMEOUT,
    )

    it(
      'webpack, newest: AC-nextjs-used-atoms-45: with a next.config.ts, the first warm build after an upgrade of this package ships an edit',
      async () => {
        const app = await linkedApp(WEBPACK_NEWEST, ['root'])
        renameSync(path.join(app.dir, 'next.config.mjs'), path.join(app.dir, 'next.config.ts'))
        installPackageLeavingWebpackAlone(app, '0.8.0')
        const cold = await build(app, WEBPACK_NEWEST)
        expect(cold.code, cold.output).toBe(0)
        const written = recordTime(app)
        const unchanged = await build(app, WEBPACK_NEWEST)
        expect(unchanged.code, unchanged.output).toBe(0)
        expect(recordTime(app), 'the copy does not run the plugin again').toBe(written)

        installPackageCopy(app, '0.8.1')

        await expectEditToShip(app, WEBPACK_NEWEST, {
          atom: '.nave-grid',
          edit: () => app.write({ 'lib/box.jsx': component('Box', 'grid') }),
        })
      },
      TIMEOUT,
    )

    it(
      'webpack, newest: AC-nextjs-used-atoms-45: a loader that is not the package’s, which reads a file through a link, still sees an edit to that file',
      async () => {
        const app = await linkedApp(WEBPACK_NEWEST, [], CONFIG_WITH_NOTES_LOADER)
        const behindTheLink = path.join(app.top, 'shared/note.md')
        app.write({
          'notes-loader.cjs': NOTES_LOADER,
          'notes/index.notes': '',
          'app/page.jsx': NOTES_PAGE,
        })
        writeFileSync(behindTheLink, 'before-the-edit\n')
        symlinkSync('../../../shared/note.md', path.join(app.dir, 'notes/note.md'))
        const html = (): string =>
          readFileSync(path.join(app.dir, '.next/server/app/index.html'), 'utf8')
        const cold = await build(app, WEBPACK_NEWEST)
        expect(cold.code, cold.output).toBe(0)
        expect(html()).toContain('before-the-edit')

        writeFileSync(behindTheLink, 'after-the-edit\n')
        const warm = await build(app, WEBPACK_NEWEST)

        expect(warm.code, warm.output).toBe(0)
        expect(html()).toContain('after-the-edit')
      },
      TIMEOUT,
    )
  },
)
