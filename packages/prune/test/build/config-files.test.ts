/**
 * The config files Next.js's bundlers do not both read, on real builds: the page holds the
 * component the bundler took, and the stylesheet the rule of its atom. And a config package that is
 * upgraded, or that names another file, under a running `next dev` and between two builds.
 */
import { mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'
import type { DevServer } from '../helpers/next-dev.ts'

import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells } from '../helpers/next-cells.ts'
import { noteNextCrash, RETRY_ON_NEXT_CRASH } from '../helpers/next-crash.ts'
import { createMonorepoApp } from '../helpers/next-monorepo.ts'
import { PACKAGE_ROOT } from '../helpers/next-process.ts'
import { until } from '../helpers/until.ts'

const TIMEOUT = 900_000

/**
 * How long a dev server has to serve a rule: the first page it compiles took up to 20 s here.
 */
const WITHIN = { deadlineMs: 60_000 }

const [TURBOPACK, WEBPACK] = cells(['newest']) as [Cell, Cell]

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

function tracked<App extends NextApp>(app: App): App {
  apps.push(app)
  return app
}

/**
 * Writes `files` relative to `dir`, creating directories.
 */
function writeIn(dir: string, files: Record<string, string>): void {
  for (const [name, text] of Object.entries(files)) {
    const target = path.join(dir, name)
    mkdirSync(path.dirname(target), { recursive: true })
    writeFileSync(target, text)
  }
}

/**
 * Waits until the page has the class of `atom` and its stylesheet the rule. Turbopack can send the
 * one up to a second before the other.
 */
async function untilServed(server: DevServer, atom: string): Promise<void> {
  const read = async (): Promise<{ readonly css: string; readonly page: string }> => {
    const { text } = await server.get('/')
    return { page: /id="t"[^>]*/.exec(text)?.[0] ?? text, css: await server.css('/') }
  }
  await until(
    async () => {
      const { page, css } = await read()
      return page.includes(`nave-${atom}`) && css.includes(`.nave-${atom}`)
    },
    `the page to use ${atom} and its stylesheet to hold it`,
    {
      ...WITHIN,
      explain: async () => {
        const { page, css } = await read()
        return `page: ${page}\ncss: ${css.match(/\.nave-[a-z]+/g)?.join(' ') ?? 'no atom'}`
      },
    },
  )
}

/**
 * A module exporting `look`, the class of one atom.
 */
const cardUsing = (atom: string): string =>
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
 * The text of a config whose `@/*` alias names `target`.
 */
const aliasTo = (target: string): string =>
  JSON.stringify({ compilerOptions: { paths: { '@/*': [target] } } })

const ATOMS = ['flex', 'grid', 'block']

/**
 * Which atoms a page's HTML and its CSS hold.
 */
interface Shown {
  readonly css: readonly string[]
  readonly page: readonly string[]
}

function shownIn(html: string, css: string): Shown {
  return {
    page: ATOMS.filter((atom) => html.includes(`class="nave-${atom}"`)),
    css: ATOMS.filter((atom) => css.includes(`.nave-${atom}`)),
  }
}

/**
 * Builds the app on the cell's bundler, expects exit 0, and reads what it ships.
 */
async function build(app: NextApp, cell: Cell): Promise<Shown> {
  const run = await app.next(['build', ...cell.flags])
  noteNextCrash(run.output)
  expect(run.code, run.output).toBe(0)
  return shownIn(
    readFileSync(path.join(app.dir, '.next/server/app/index.html'), 'utf8'),
    app.builtCss(),
  )
}

const UI = 'packages/ui'

/**
 * The monorepo whose workspace package imports `@/card`: the app's own card uses `flex`, the
 * package's `grid`.
 */
function appWithPackage(): NextApp {
  const app = tracked(createMonorepoApp())
  writeIn(app.top, {
    [`${UI}/index.js`]: "export { look } from '@/card'\n",
    [`${UI}/src/card.js`]: cardUsing('grid'),
  })
  app.write({ 'card.js': cardUsing('flex') })
  return app
}

/**
 * A config package installed the way pnpm installs one, in two versions, the link in the app's
 * `node_modules` leading to the first. Each version's alias names the directory it is given.
 */
interface ConfigPackage {
  readonly upgrade: () => void
}

function installConfigPackage(app: NextApp, first: string, second: string): ConfigPackage {
  const link = path.join(app.dir, 'node_modules/cfg')
  const storeOf = (version: string): string =>
    path.join(app.top, 'node_modules/.pnpm', `cfg@${version}`, 'node_modules/cfg')
  for (const [version, directory] of [
    ['1.0.0', first],
    ['2.0.0', second],
  ] as const) {
    writeIn(storeOf(version), {
      'package.json': JSON.stringify({ name: 'cfg', version }),
      'tsconfig.json': aliasTo(`../../../../../apps/web/${directory}/*`),
    })
  }
  symlinkSync(storeOf('1.0.0'), link, 'dir')
  return {
    upgrade: () => {
      rmSync(link)
      symlinkSync(storeOf('2.0.0'), link, 'dir')
    },
  }
}

/**
 * A TypeScript app whose `tsconfig.json` extends the package `cfg`, with a card in `a/` that uses
 * `flex` and one in `b/` that uses `grid`. Next.js installs the React types when a TypeScript app
 * cannot see them, so they are linked.
 */
function appExtendingPackage(): NextApp {
  const app = tracked(
    createNextApp(
      "import { withNave } from '@navecss/prune'\n\nexport default withNave({ typescript: { ignoreBuildErrors: true } })\n",
    ),
  )
  app.delete('jsconfig.json')
  app.delete('app/page.jsx')
  app.write({
    'tsconfig.json': JSON.stringify({ extends: 'cfg', include: ['app'] }),
    'app/page.tsx': pageImporting('@/card'),
    'a/card.js': cardUsing('flex'),
    'b/card.js': cardUsing('grid'),
  })
  mkdirSync(path.join(app.dir, 'node_modules/@types'), { recursive: true })
  symlinkSync(
    path.resolve(PACKAGE_ROOT, '../base-ui/node_modules/@types/react'),
    path.join(app.dir, 'node_modules/@types/react'),
    'dir',
  )
  return app
}

const FIRST: Shown = { page: ['flex'], css: ['flex'] }
const SECOND: Shown = { page: ['grid'], css: ['grid'] }

describe.skipIf(SKIP_REASON !== undefined)(
  `a config only one bundler reads${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  { retry: RETRY_ON_NEXT_CRASH },
  () => {
    it.each([
      ['turbopack', 'the config of the package', TURBOPACK, 'grid'],
      ['webpack', 'the config of the app', WEBPACK, 'flex'],
    ] as const)(
      '%s: a workspace package of a JavaScript app follows %s',
      async (_name, _config, cell, atom) => {
        const app = appWithPackage()
        writeIn(app.top, { [`${UI}/jsconfig.json`]: aliasTo('./src/*') })
        const { page, css } = await build(app, cell)
        expect(page).toEqual([atom])
        expect(css).toContain(atom)
      },
      TIMEOUT,
    )

    it(
      'turbopack: an app with no config follows the one above it',
      async () => {
        const app = appWithPackage()
        app.delete('jsconfig.json')
        writeIn(app.top, { 'jsconfig.json': aliasTo('./apps/web/*') })
        expect(await build(app, TURBOPACK)).toEqual(FIRST)
      },
      TIMEOUT,
    )

    it(
      'webpack: a jsconfig.json with keys without quotes and an extends that names no file is no problem',
      async () => {
        const app = tracked(createNextApp())
        app.write({
          'jsconfig.json':
            "{ extends: './gone.json', compilerOptions: { paths: { '@/*': ['./a/*'] } } }\n",
          'app/page.jsx': pageImporting('@/card'),
          'a/card.js': cardUsing('flex'),
        })
        expect(await build(app, WEBPACK)).toEqual(FIRST)
      },
      TIMEOUT,
    )

    it.each([
      ['turbopack', 'follows', TURBOPACK, 'grid'],
      ['webpack', 'does not follow', WEBPACK, 'block'],
    ] as const)(
      '%s: a jsconfig.json %s what it extends',
      async (_name, _follows, cell, atom) => {
        const app = tracked(createNextApp())
        app.write({
          'jsconfig.json': JSON.stringify({ extends: './base.json' }),
          'base.json': JSON.stringify({ compilerOptions: { paths: { kit: ['./src/kit'] } } }),
          'app/page.jsx': pageImporting('kit'),
          'src/kit.js': cardUsing('grid'),
          'node_modules/kit/index.js': cardUsing('block'),
        })
        const { page, css } = await build(app, cell)
        expect(page).toEqual([atom])
        expect(css).toContain(atom)
      },
      TIMEOUT,
    )
  },
)

describe.skipIf(SKIP_REASON !== undefined)(
  `a package the config extends${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  { retry: RETRY_ON_NEXT_CRASH },
  () => {
    it(
      'turbopack: next dev serves the rule the page needs once the package is upgraded',
      async () => {
        const app = appExtendingPackage()
        const { upgrade } = installConfigPackage(app, 'a', 'b')
        const server = await app.dev(TURBOPACK.flags)
        await untilServed(server, 'flex')

        upgrade()

        await expect(untilServed(server, 'grid')).resolves.toBeUndefined()
      },
      TIMEOUT,
    )

    it.each([
      [
        'its package.json names another file',
        { 'package.json': JSON.stringify({ name: 'cfg', main: './b.json' }) },
      ],
      ['the file it names is edited', { 'a.json': aliasTo('../../apps/web/b/*') }],
    ])(
      'turbopack: next dev serves the rule the page needs once %s in the workspace',
      async (_what, edit) => {
        const app = appExtendingPackage()
        const cfg = path.join(app.top, 'packages/cfg')
        writeIn(cfg, {
          'package.json': JSON.stringify({ name: 'cfg', main: './a.json' }),
          'a.json': aliasTo('../../apps/web/a/*'),
          'b.json': aliasTo('../../apps/web/b/*'),
        })
        symlinkSync(cfg, path.join(app.dir, 'node_modules/cfg'), 'dir')
        const server = await app.dev(TURBOPACK.flags)
        await untilServed(server, 'flex')

        writeIn(cfg, edit)

        await expect(untilServed(server, 'grid')).resolves.toBeUndefined()
      },
      TIMEOUT,
    )

    it.each([TURBOPACK, WEBPACK])(
      '$name: a build after an upgrade that keeps the aliases passes',
      async (cell) => {
        const app = appExtendingPackage()
        const { upgrade } = installConfigPackage(app, 'a', 'a')
        expect(await build(app, cell)).toEqual(FIRST)

        upgrade()

        expect(await build(app, cell)).toEqual(FIRST)
      },
      TIMEOUT,
    )

    it(
      'turbopack: a build after an upgrade that moves the aliases ships the new component and its rule',
      async () => {
        const app = appExtendingPackage()
        const { upgrade } = installConfigPackage(app, 'a', 'b')
        expect(await build(app, TURBOPACK)).toEqual(FIRST)

        upgrade()

        expect(await build(app, TURBOPACK)).toEqual(SECOND)
      },
      TIMEOUT,
    )
  },
)
