/**
 * AC-nextjs-used-atoms-45: an edit to where the project's config sends an import, on webpack, with
 * the cache of the build before it in place: the page holds the component the config names now, and
 * the stylesheet the rule of its atom. Webpack's saved cache does not know the config, so it kept
 * the component it had resolved before the edit, while the stylesheet followed the edit.
 */
import { mkdirSync, readFileSync, symlinkSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { noteNextCrash, RETRY_ON_NEXT_CRASH } from '../helpers/next-crash.ts'
import { PACKAGE_ROOT } from '../helpers/next-process.ts'

const TIMEOUT = 900_000

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

const WEBPACK_CELLS = cells()
  .filter((cell) => cell.bundler === 'webpack')
  .map((cell) => [cell.name, cell] as const)
const WEBPACK_NEWEST = cells(['newest']).find((cell) => cell.bundler === 'webpack')!

/**
 * A card component whose class is the one atom.
 */
const cardUsing = (atom: string): string =>
  `import { cx } from '@navecss/core/cx'\n\nexport const Card = () => <p className={cx('${atom}')}>card</p>\n`

/**
 * The card of the package `kit`, whose atom is `grid`. Webpack does not compile JSX in a package,
 * so it has none.
 */
const PACKAGE_CARD = [
  "import { cx } from '@navecss/core/cx'",
  "import { createElement } from 'react'",
  '',
  "export const Card = () => createElement('p', { className: cx('grid') }, 'card')",
  '',
].join('\n')

/**
 * A page showing the card `specifier` names.
 */
const pageImporting = (specifier: string): string =>
  `import { Card } from '${specifier}'\n\nexport default function Page() {\n  return <Card />\n}\n`

const configWith = (compilerOptions: object): string => JSON.stringify({ compilerOptions })

/**
 * A config that sends `@/*` to `target` and includes the app, for a file
 * `typescript.tsconfigPath` names.
 */
const namedConfig = (target: string): string =>
  JSON.stringify({ compilerOptions: { paths: { '@/*': [`./${target}/*`] } }, include: ['app'] })

/**
 * An app on the cell with a card in `a/` and another in `b/`, removed after the test.
 */
async function appWithTwoCards(cell: Cell, files: Record<string, string>): Promise<NextApp> {
  const app = createNextApp(undefined, { nextRoot: await nextRootOf(cell) })
  apps.push(app)
  app.write({ 'a/card.jsx': cardUsing('flex'), 'b/card.jsx': cardUsing('grid'), ...files })
  return app
}

/**
 * Makes the app one whose config is a `tsconfig.json`. Next.js installs the React types when a
 * TypeScript app cannot see them, so they are linked.
 */
function useTypeScript(app: NextApp, typescript = 'ignoreBuildErrors: true'): void {
  app.delete('jsconfig.json')
  app.delete('app/page.jsx')
  app.write({
    'next.config.mjs': `import { withNave } from '@navecss/prune'\n\nexport default withNave({ typescript: { ${typescript} } })\n`,
  })
  mkdirSync(path.join(app.dir, 'node_modules/@types'), { recursive: true })
  symlinkSync(
    path.resolve(PACKAGE_ROOT, '../base-ui/node_modules/@types/react'),
    path.join(app.dir, 'node_modules/@types/react'),
    'dir',
  )
}

/**
 * Which of the two cards' atoms the page's HTML and the built stylesheet hold.
 */
interface Shipped {
  readonly css: readonly string[]
  readonly page: readonly string[]
}

const CARD_A: Shipped = { page: ['flex'], css: ['flex'] }
const CARD_B: Shipped = { page: ['grid'], css: ['grid'] }

/**
 * Builds the app, expects exit 0, and reads what it ships.
 */
async function build(app: NextApp, cell: Cell): Promise<Shipped> {
  const run = await app.next(['build', ...cell.flags])
  noteNextCrash(run.output)
  expect(run.code, run.output).toBe(0)
  const html = readFileSync(path.join(app.dir, '.next/server/app/index.html'), 'utf8')
  const css = app.builtCss()
  const atoms = ['flex', 'grid']
  return {
    page: atoms.filter((atom) => html.includes(`class="nave-${atom}"`)),
    css: atoms.filter((atom) => css.includes(`.nave-${atom}`)),
  }
}

describe.skipIf(SKIP_REASON !== undefined)(
  `a config edited between two builds on webpack${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  () => {
    describe.each(WEBPACK_CELLS)('%s', { retry: RETRY_ON_NEXT_CRASH }, (_name, cell) => {
      it(
        'an edit to paths ships the component the alias names now, with its rule',
        async () => {
          const app = await appWithTwoCards(cell, {
            'jsconfig.json': configWith({ paths: { '@/*': ['./a/*'] } }),
            'app/page.jsx': pageImporting('@/card'),
          })
          expect(await build(app, cell)).toEqual(CARD_A)

          app.write({ 'jsconfig.json': configWith({ paths: { '@/*': ['./b/*'] } }) })
          expect(await build(app, cell)).toEqual(CARD_B)
        },
        TIMEOUT,
      )
    })

    it(
      'webpack, newest: an edit to baseUrl does too',
      async () => {
        const app = await appWithTwoCards(WEBPACK_NEWEST, {
          'jsconfig.json': configWith({ baseUrl: './a' }),
          'app/page.jsx': pageImporting('card'),
        })
        expect(await build(app, WEBPACK_NEWEST)).toEqual(CARD_A)

        app.write({ 'jsconfig.json': configWith({ baseUrl: './b' }) })
        expect(await build(app, WEBPACK_NEWEST)).toEqual(CARD_B)
      },
      TIMEOUT,
    )

    it(
      'webpack, newest: an edit to the paths of a config the tsconfig.json extends does too',
      async () => {
        const app = await appWithTwoCards(WEBPACK_NEWEST, {
          'tsconfig.json': JSON.stringify({ extends: './config/base.json', include: ['app'] }),
          'config/base.json': configWith({ paths: { '@/*': ['../a/*'] } }),
          'app/page.tsx': pageImporting('@/card'),
        })
        useTypeScript(app)
        expect(await build(app, WEBPACK_NEWEST)).toEqual(CARD_A)

        app.write({ 'config/base.json': configWith({ paths: { '@/*': ['../b/*'] } }) })
        expect(await build(app, WEBPACK_NEWEST)).toEqual(CARD_B)
      },
      TIMEOUT,
    )

    it(
      'webpack, newest: an edit to the paths of the config typescript.tsconfigPath names does too',
      async () => {
        const app = await appWithTwoCards(WEBPACK_NEWEST, {
          'tsconfig.build.json': namedConfig('a'),
          'app/page.tsx': pageImporting('@/card'),
        })
        useTypeScript(app, "ignoreBuildErrors: true, tsconfigPath: 'tsconfig.build.json'")
        expect(await build(app, WEBPACK_NEWEST)).toEqual(CARD_A)

        app.write({ 'tsconfig.build.json': namedConfig('b') })
        expect(await build(app, WEBPACK_NEWEST)).toEqual(CARD_B)
      },
      TIMEOUT,
    )

    it(
      'webpack, newest: a script added beside the config of a package, which moves where its paths start',
      async () => {
        // Next.js looks for the config with Node's lookup too. Once that finds the script, webpack
        // starts the paths from the app and not from the package.
        const app = await appWithTwoCards(WEBPACK_NEWEST, {
          'tsconfig.json': JSON.stringify({ extends: 'cfg/next', include: ['app'] }),
          'node_modules/cfg/package.json': JSON.stringify({ name: 'cfg' }),
          'node_modules/cfg/next.json': configWith({ paths: { '@/*': ['./b/*'] } }),
          'node_modules/cfg/b/card.js': PACKAGE_CARD.replace('grid', 'flex'),
          'app/page.tsx': pageImporting('@/card'),
        })
        useTypeScript(app)
        expect(await build(app, WEBPACK_NEWEST)).toEqual(CARD_A)

        app.write({ 'node_modules/cfg/next.js': 'module.exports = {}\n' })
        // Turbopack still starts them from the package, so the atom of its card stays.
        expect(await build(app, WEBPACK_NEWEST)).toEqual({ page: ['grid'], css: ['flex', 'grid'] })
      },
      TIMEOUT,
    )

    it(
      'webpack, newest: paths moved into a jsconfig.json from the config beside it that it extends',
      async () => {
        // Webpack reads only the `jsconfig.json`, so before the move the import goes to the package
        // `kit`, and after it to `a/`.
        const paths = { kit: ['./a/card'] }
        const app = await appWithTwoCards(WEBPACK_NEWEST, {
          'jsconfig.json': JSON.stringify({ extends: './jsconfig.base.json' }),
          'jsconfig.base.json': configWith({ paths }),
          'node_modules/kit/package.json': JSON.stringify({ name: 'kit', main: './card.js' }),
          'node_modules/kit/card.js': PACKAGE_CARD,
          'app/page.jsx': pageImporting('kit'),
        })
        const before = await build(app, WEBPACK_NEWEST)
        expect(before.page).toEqual(['grid'])

        app.write({
          'jsconfig.json': JSON.stringify({
            extends: './jsconfig.base.json',
            compilerOptions: { paths },
          }),
          'jsconfig.base.json': '{}',
        })
        expect(await build(app, WEBPACK_NEWEST)).toEqual({ page: ['flex'], css: ['flex'] })
      },
      TIMEOUT,
    )
  },
)
