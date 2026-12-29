/**
 * Imports that could be one of two files, on real builds: two files that differ in their extension,
 * two `paths` entries that match, a file and a directory under `baseUrl`, a name Node also has, and
 * an import in a package `transpilePackages` names. Each bundler bundles its own file, and the
 * stylesheet holds the atoms of both.
 */
import { mkdirSync, readdirSync, readFileSync, symlinkSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'

import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { PACKAGE_ROOT } from '../helpers/next-process.ts'

const TIMEOUT = 900_000

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

const BUNDLERS = [
  { bundler: 'turbopack', flags: [] },
  { bundler: 'webpack', flags: ['--webpack'] },
] as const

/**
 * A module that exports a class holding one atom. It has no JSX, so a package can hold it.
 */
const classOf = (atom: string): string =>
  `import { cx } from '@navecss/core/cx'\n\nexport const name = cx('${atom}')\n`

/**
 * One import, and the file each bundler takes for it with the atom of that file.
 */
interface Choice {
  readonly specifier: string
  readonly turbopack: readonly [file: string, atom: string]
  readonly webpack: readonly [file: string, atom: string]
}

const CHOICES: readonly Choice[] = [
  { specifier: '@/a', turbopack: ['lib/a.ts', 'flex'], webpack: ['lib/a.js', 'grid'] },
  { specifier: '@/b', turbopack: ['lib/b.jsx', 'block'], webpack: ['lib/b.js', 'inlineFlex'] },
  { specifier: '@/c', turbopack: ['lib/c.tsx', 'hidden'], webpack: ['lib/c.mjs', 'absolute'] },
  {
    specifier: '../lib/d',
    turbopack: ['lib/d/index.ts', 'relative'],
    webpack: ['lib/d/index.mjs', 'itemsCenter'],
  },
  { specifier: '@ui', turbopack: ['star/ui.js', 'flexCol'], webpack: ['exact/ui.js', 'flexWrap'] },
  {
    specifier: '@/e/idx',
    turbopack: ['ends/e.js', 'truncate'],
    webpack: ['lib/e/idx.js', 'textLeft'],
  },
  {
    specifier: 'kit',
    turbopack: ['star/kit.js', 'textCenter'],
    webpack: ['node_modules/kit/index.js', 'textRight'],
  },
  {
    specifier: 'k',
    turbopack: ['src/k/index.js', 'rounded'],
    webpack: ['src/k.js', 'roundedFull'],
  },
  // Both take the file the `exports` of a directory under `baseUrl` names.
  {
    specifier: 'y',
    turbopack: ['src/y/exp.js', 'inlineBlock'],
    webpack: ['src/y/exp.js', 'inlineBlock'],
  },
]

const TSCONFIG = JSON.stringify({
  compilerOptions: {
    baseUrl: './src',
    paths: {
      '@/*': ['../lib/*'],
      '@/*/idx': ['../ends/*'],
      '@ui': ['../exact/ui'],
      '@ui*': ['../star/ui*'],
      'kit*': ['../star/kit*'],
    },
  },
})

/**
 * A page that shows the class each of `specifiers` exports.
 */
function pageOf(specifiers: readonly string[]): string {
  return [
    ...specifiers.map((specifier, at) => `import { name as name${at} } from '${specifier}'`),
    '',
    'export default function Page() {',
    '  return (',
    '    <main>',
    ...specifiers.map((_, at) => `      <p className={name${at}} />`),
    '    </main>',
    '  )',
    '}',
    '',
  ].join('\n')
}

function appWith(options: string, files: Record<string, string>): NextApp {
  const app = createNextApp(
    `import { withNave } from '@navecss/prune'\n\nexport default withNave({ typescript: { ignoreBuildErrors: true }, ${options} })\n`,
  )
  apps.push(app)
  app.delete('jsconfig.json')
  app.delete('app/page.jsx')
  app.write(files)
  // Next.js installs the React types when a TypeScript app cannot see them.
  mkdirSync(path.join(app.dir, 'node_modules/@types'), { recursive: true })
  symlinkSync(
    path.resolve(PACKAGE_ROOT, '../base-ui/node_modules/@types/react'),
    path.join(app.dir, 'node_modules/@types/react'),
    'dir',
  )
  return app
}

/**
 * The class of an atom, as `cx()` writes it.
 */
const className = (atom: string): string =>
  `nave-${atom.replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`)}`

/**
 * Builds the app, and gives the atoms among `atoms` that its page carries and its stylesheet holds.
 */
async function built(
  app: NextApp,
  flags: readonly string[],
  atoms: readonly string[],
): Promise<{ css: string[]; html: string[] }> {
  const run = await app.next(['build', ...flags])
  expect(run.code, run.output).toBe(0)
  const html = readFileSync(path.join(app.dir, '.next/server/app/index.html'), 'utf8')
  const css = app.builtCss()
  const isRule = (atom: string): boolean =>
    new RegExp(String.raw`\.${className(atom)}(?![\w-])`, 'u').test(css)
  return {
    html: atoms.filter((atom) => html.includes(`class="${className(atom)}"`)),
    css: atoms.filter((atom) => isRule(atom)),
  }
}

/**
 * Every script the build wrote for the browser, concatenated.
 */
function browserScripts(app: NextApp): string {
  const root = path.join(app.dir, '.next/static')
  return readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.js'))
    .map((file) => readFileSync(path.join(root, file), 'utf8'))
    .join('\n')
}

describe.skipIf(SKIP_REASON !== undefined)(
  `an import that could be one of two files${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  () => {
    it.each(BUNDLERS)(
      'AC-nextjs-used-atoms-04: $bundler: the build ships the atoms of the file each bundler takes',
      async ({ bundler, flags }) => {
        const atoms = [
          ...new Set(CHOICES.flatMap(({ turbopack, webpack }) => [turbopack[1], webpack[1]])),
        ]
        const app = appWith('', {
          'tsconfig.json': TSCONFIG,
          ...Object.fromEntries(
            CHOICES.flatMap(({ turbopack, webpack }) =>
              [turbopack, webpack].map(([file, atom]) => [file, classOf(atom)]),
            ),
          ),
          'node_modules/kit/package.json': JSON.stringify({ name: 'kit', main: './index.js' }),
          'src/y/package.json': JSON.stringify({ name: 'y', exports: './exp.js' }),
          'app/page.tsx': pageOf(CHOICES.map(({ specifier }) => specifier)),
        })

        const { html, css } = await built(app, flags, atoms)
        expect(html).toEqual(CHOICES.map((choice) => choice[bundler][1]))
        expect(css).toEqual(atoms)
      },
      TIMEOUT,
    )

    // On the server webpack leaves the name to Node, and in the browser both take the project's
    // file, so the class is on the element once the page is hydrated.
    it.each(BUNDLERS)(
      'AC-nextjs-used-atoms-04: $bundler: a client component gets the atoms of the files its config sends names Node also has to',
      async ({ flags }) => {
        const app = appWith('', {
          'tsconfig.json': JSON.stringify({
            compilerOptions: { baseUrl: './src', paths: { events: ['../lib/events'] } },
          }),
          'lib/events.js': `${classOf('grid')}export const mark = 'own-events'\n`,
          'src/path.js': `${classOf('flex')}export const mark = 'own-path'\n`,
          'src/util.js': classOf('block'),
          'src/util/index.js': classOf('hidden'),
          'src/querystring/package.json': JSON.stringify({ exports: './own.js' }),
          'src/querystring/own.js': classOf('relative'),
          'app/page.tsx': [
            "'use client'",
            '',
            "import * as events from 'events'",
            "import * as path from 'path'",
            "import * as querystring from 'querystring'",
            "import * as util from 'util'",
            '',
            'export default function Page() {',
            '  return (',
            '    <main className={events.name} title={events.mark}>',
            '      <p className={path.name} title={path.mark} />',
            '      <p className={util.name} />',
            '      <p className={querystring.name} />',
            '    </main>',
            '  )',
            '}',
            '',
          ].join('\n'),
        })

        const atoms = ['grid', 'flex', 'block', 'hidden', 'relative']
        const { css } = await built(app, flags, atoms)
        const scripts = browserScripts(app)
        expect(scripts).toContain('own-events')
        expect(scripts).toContain('own-path')
        expect(css).toEqual(atoms)
      },
      TIMEOUT,
    )

    it.each(
      BUNDLERS.flatMap((bundler) =>
        [
          {
            whose: 'the app',
            configs: {
              'tsconfig.json': { compilerOptions: { paths: { '@x/*': ['./own/*'] } } },
            },
          },
          {
            whose: 'the package',
            configs: {
              'jsconfig.json': {},
              'node_modules/ui/tsconfig.json': {
                compilerOptions: { paths: { '@x/*': ['../../own/*'] } },
              },
            },
          },
        ].map((config) => ({ ...bundler, ...config })),
      ),
    )(
      'AC-nextjs-used-atoms-04: $bundler: a package transpilePackages names gets the atoms of the file an alias of $whose sends its import to',
      async ({ bundler, flags, configs }) => {
        const app = appWith("transpilePackages: ['ui']", {
          ...Object.fromEntries(
            Object.entries(configs).map(([file, config]) => [file, JSON.stringify(config)]),
          ),
          'node_modules/ui/package.json': JSON.stringify({ name: 'ui', main: './index.js' }),
          'node_modules/ui/index.js': "export { name } from '@x/card'\n",
          'node_modules/@x/card/package.json': JSON.stringify({ name: '@x/card' }),
          'node_modules/@x/card/index.js': classOf('block'),
          'own/card.js': classOf('grid'),
          [`app/page.${'tsconfig.json' in configs ? 'tsx' : 'jsx'}`]: pageOf(['ui']),
        })

        const { html, css } = await built(app, flags, ['grid', 'block'])
        expect(html).toEqual([bundler === 'turbopack' ? 'grid' : 'block'])
        expect(css).toEqual(['grid', 'block'])
      },
      TIMEOUT,
    )
  },
)
