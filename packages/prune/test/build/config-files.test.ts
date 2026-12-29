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
function appWithPackage(nextConfig?: string): NextApp {
  const app = tracked(createMonorepoApp())
  if (nextConfig !== undefined) app.write({ 'next.config.mjs': nextConfig })
  writeIn(app.top, {
    [`${UI}/index.js`]: "export { look } from '@/card'\n",
    [`${UI}/src/card.js`]: cardUsing('grid'),
  })
  app.write({ 'card.js': cardUsing('flex') })
  return app
}

/**
 * A config of the workspace package that sends `kit` to the package's own card.
 */
const KIT = JSON.stringify({ compilerOptions: { paths: { kit: ['./src/card'] } } })

/**
 * Configs of the workspace package that webpack, which opens none of them, would read differently,
 * and the atom of the file Turbopack takes for `kit`: `grid` for the package's own card, `block` for
 * the installed one.
 */
const PACKAGE_CONFIGS = [
  {
    config: 'extends a list, which Turbopack passes over',
    files: { 'tsconfig.json': JSON.stringify({ extends: ['./base.json'] }), 'base.json': KIT },
    atom: 'block',
  },
  {
    config: 'inherits paths beside its own, which Turbopack adds together',
    files: {
      'tsconfig.json': JSON.stringify({
        extends: './base.json',
        compilerOptions: { paths: { '@own/*': ['./own/*'] } },
      }),
      'base.json': KIT,
    },
    atom: 'grid',
  },
] as const

/**
 * The monorepo of `appWithPackage`, whose workspace package imports `kit`: the app's card by the
 * alias of the app, and another by the configs in `files` or in its `node_modules`.
 */
function appWithKit(files: Record<string, string>, nextConfig?: string): NextApp {
  const app = appWithPackage(nextConfig)
  linkReactTypes(app)
  writeIn(path.join(app.top, UI), {
    'index.js': "export { look } from 'kit'\n",
    'node_modules/kit/index.js': cardUsing('block'),
    ...files,
  })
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
 * A `next.config` whose `typescript` key is `typescript`.
 */
const configWith = (typescript: object): string =>
  `import { withNave } from '@navecss/prune'\n\nexport default withNave({ typescript: ${JSON.stringify(typescript)} })\n`

const NAMED = 'tsconfig.build.json'

/**
 * Links the React types into the app: Next.js installs them when an app that has a TypeScript
 * config cannot see them.
 */
function linkReactTypes(app: NextApp): void {
  mkdirSync(path.join(app.dir, 'node_modules/@types'), { recursive: true })
  symlinkSync(
    path.resolve(PACKAGE_ROOT, '../base-ui/node_modules/@types/react'),
    path.join(app.dir, 'node_modules/@types/react'),
    'dir',
  )
}

/**
 * A TypeScript app whose `tsconfig.json`, or the config `named` that `typescript.tsconfigPath`
 * gives in its place, extends the package `cfg`, with a card in `a/` that uses `flex` and one in
 * `b/` that uses `grid`.
 */
function appExtendingPackage(named?: string): NextApp {
  const app = tracked(
    createNextApp(configWith({ ignoreBuildErrors: true, ...(named && { tsconfigPath: named }) })),
  )
  app.delete('jsconfig.json')
  app.delete('app/page.jsx')
  app.write({
    [named ?? 'tsconfig.json']: JSON.stringify({ extends: 'cfg', include: ['app'] }),
    'app/page.tsx': pageImporting('@/card'),
    'a/card.js': cardUsing('flex'),
    'b/card.js': cardUsing('grid'),
  })
  linkReactTypes(app)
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

    it.each(
      PACKAGE_CONFIGS.flatMap((row) => [
        { ...row, bundler: 'turbopack', cell: TURBOPACK, taken: row.atom },
        { ...row, bundler: 'webpack', cell: WEBPACK, taken: 'flex' },
      ]),
    )(
      '$bundler: the CSS holds the atoms of the file each bundler takes, and no other, when the config of a workspace package $config',
      async ({ cell, files, atom, taken }) => {
        const app = appWithKit(files)
        app.write({
          'jsconfig.json': JSON.stringify({ compilerOptions: { paths: { kit: ['./card'] } } }),
        })
        const { page, css } = await build(app, cell)
        expect(page).toEqual([taken])
        expect(css).toEqual(['flex', atom])
      },
      TIMEOUT,
    )

    it.each([
      { cell: TURBOPACK, atom: 'block' },
      { cell: WEBPACK, atom: 'flex' },
    ])(
      '$cell.name: a workspace package follows the config next.config names as the bundler reads it',
      async ({ cell, atom }) => {
        const app = appWithKit(
          { 'tsconfig.json': KIT },
          configWith({ ignoreBuildErrors: true, tsconfigPath: NAMED }),
        )
        // A list, which webpack follows and Turbopack passes over.
        app.write({
          [NAMED]: JSON.stringify({
            extends: ['./base.json'],
            compilerOptions: { allowJs: true },
            include: ['app'],
          }),
          'base.json': JSON.stringify({ compilerOptions: { paths: { kit: ['./card'] } } }),
        })
        const { page, css } = await build(app, cell)
        expect(page).toEqual([atom])
        expect(css).toEqual(['flex', 'block'])
      },
      TIMEOUT,
    )

    it.each([TURBOPACK, WEBPACK])(
      '$name: a workspace package follows the config next.config names, and not its own',
      async (cell) => {
        const app = appWithPackage(configWith({ ignoreBuildErrors: true, tsconfigPath: NAMED }))
        writeIn(app.top, { [`${UI}/jsconfig.json`]: aliasTo('./src/*') })
        linkReactTypes(app)
        app.write({
          [NAMED]: JSON.stringify({
            extends: './base.json',
            compilerOptions: { allowJs: true },
            include: ['app'],
          }),
          'base.json': aliasTo('./*'),
        })
        expect(await build(app, cell)).toEqual(FIRST)
      },
      TIMEOUT,
    )

    it(
      'webpack: a workspace package follows the jsconfig.json when the config next.config names is not there',
      async () => {
        const app = appWithPackage(configWith({ tsconfigPath: NAMED }))
        writeIn(app.top, { [`${UI}/jsconfig.json`]: aliasTo('./src/*') })
        expect(await build(app, WEBPACK)).toEqual(FIRST)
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
      { cell: TURBOPACK, follows: 'follows', sets: 'sets no tsconfigPath', atom: 'grid' },
      { cell: WEBPACK, follows: 'does not follow', sets: 'sets no tsconfigPath', atom: 'block' },
      {
        cell: TURBOPACK,
        follows: 'follows',
        sets: 'names it',
        named: 'jsconfig.json',
        atom: 'grid',
      },
      { cell: WEBPACK, follows: 'follows', sets: 'names it', named: 'jsconfig.json', atom: 'grid' },
      {
        cell: WEBPACK,
        follows: 'does not follow',
        sets: 'names no file',
        named: NAMED,
        atom: 'block',
      },
    ])(
      '$cell.name: a jsconfig.json $follows what it extends when next.config $sets',
      async ({ cell, named, atom }) => {
        const app = tracked(
          createNextApp(
            configWith({ ignoreBuildErrors: true, ...(named && { tsconfigPath: named }) }),
          ),
        )
        linkReactTypes(app)
        app.write({
          'jsconfig.json': JSON.stringify({ extends: './base.json', include: ['app'] }),
          'base.json': JSON.stringify({ compilerOptions: { paths: { kit: ['./src/kit'] } } }),
          'app/page.jsx': pageImporting('kit'),
          'src/kit.js': cardUsing('grid'),
          'node_modules/kit/index.js': cardUsing('block'),
        })
        const { page, css } = await build(app, cell)
        expect(page).toEqual([atom])
        // Without a tsconfigPath the two bundlers differ, and the CSS holds the atoms of both.
        expect(css).toEqual(named === undefined ? ['grid', 'block'] : [atom])
      },
      TIMEOUT,
    )
  },
)

describe.skipIf(SKIP_REASON !== undefined)(
  `a package the config extends${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  { retry: RETRY_ON_NEXT_CRASH },
  () => {
    it.each([
      ['tsconfig.json', undefined],
      ['the config next.config names', NAMED],
    ])(
      'turbopack: next dev serves the rule the page needs once the package %s extends is upgraded',
      async (_which, named) => {
        const app = appExtendingPackage(named)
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

    // Turbopack looks for the package beside the file the link leads to, and webpack beside the link.
    it(
      'turbopack: next dev serves the rule the page needs once a package is edited that a config extends through a symbolic link',
      async () => {
        const app = appExtendingPackage()
        const cfg = path.join(app.top, 'packages/cfg')
        writeIn(cfg, {
          'package.json': JSON.stringify({ name: 'cfg', main: './a.json' }),
          'a.json': aliasTo('../../apps/web/a/*'),
          'b.json': aliasTo('../../apps/web/b/*'),
        })
        const shared = path.join(app.top, 'packages/shared')
        writeIn(shared, { 'next.json': JSON.stringify({ extends: 'cfg' }) })
        mkdirSync(path.join(shared, 'node_modules'))
        symlinkSync(cfg, path.join(shared, 'node_modules/cfg'), 'dir')
        app.write({ 'tsconfig.json': JSON.stringify({ extends: './base.json', include: ['app'] }) })
        symlinkSync(path.join(shared, 'next.json'), path.join(app.dir, 'base.json'))
        const server = await app.dev(TURBOPACK.flags)
        await untilServed(server, 'flex')

        writeIn(cfg, { 'package.json': JSON.stringify({ name: 'cfg', main: './b.json' }) })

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

    it.each([
      [TURBOPACK.name, 'tsconfig.json', TURBOPACK, undefined],
      [WEBPACK.name, 'tsconfig.json', WEBPACK, undefined],
      [TURBOPACK.name, 'the config next.config names', TURBOPACK, NAMED],
      [WEBPACK.name, 'the config next.config names', WEBPACK, NAMED],
    ])(
      '%s: a build after an upgrade that moves the aliases of %s ships the new component and its rule',
      async (_name, _which, cell, named) => {
        const app = appExtendingPackage(named)
        const { upgrade } = installConfigPackage(app, 'a', 'b')
        expect(await build(app, cell)).toEqual(FIRST)

        upgrade()

        expect(await build(app, cell)).toEqual(SECOND)
      },
      TIMEOUT,
    )
  },
)
