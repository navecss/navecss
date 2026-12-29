/**
 * The places Turbopack and webpack read one config differently, on real builds: a bare import that
 * is under `baseUrl` and in `node_modules`, `paths` set by a config and by the one it extends,
 * `paths` in one config with `baseUrl` in another, an extended config that is a symbolic link, a
 * list of extended configs, an option set to `null` over an inherited one, a `paths` target and an
 * import that start with a slash, and `extends` in a `jsconfig.json`.
 * Each bundler bundles its own file, and the stylesheet holds the atoms of both.
 */
import { mkdirSync, readFileSync, symlinkSync } from 'node:fs'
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

const pathsOf = (paths: Record<string, string[]>, more: object = {}): object => ({
  compilerOptions: { paths, ...more },
})

interface Row {
  readonly difference: string
  readonly specifier: string
  readonly configs: Readonly<Record<string, object | string>>
  /**
   * The file each bundler takes for `specifier`.
   */
  readonly files: { readonly turbopack: string; readonly webpack: string }
  /**
   * A symbolic link to make, and what it links to.
   */
  readonly link?: { readonly at: string; readonly to: string }
}

const SHADOWED: Row = {
  difference: 'a bare import under baseUrl and in node_modules',
  specifier: 'kit',
  configs: { 'tsconfig.json': { compilerOptions: { baseUrl: './src' } } },
  files: { turbopack: 'src/kit.js', webpack: 'node_modules/kit/index.js' },
}

const ROWS: readonly Row[] = [
  SHADOWED,
  {
    difference: 'a paths key of the extended config, beside paths in the project config',
    specifier: 'kit',
    configs: {
      'tsconfig.json': { extends: './cfg/base.json', ...pathsOf({ '@own/*': ['./own/*'] }) },
      'cfg/base.json': pathsOf({ kit: ['./kit'] }),
    },
    files: { turbopack: 'cfg/kit.js', webpack: 'node_modules/kit/index.js' },
  },
  {
    difference: 'inherited paths, with baseUrl in the project config',
    specifier: '@/kit',
    configs: {
      'tsconfig.json': { extends: './cfg/base.json', compilerOptions: { baseUrl: './src' } },
      'cfg/base.json': pathsOf({ '@/*': ['./*'] }),
    },
    files: { turbopack: 'cfg/kit.js', webpack: 'src/kit.js' },
  },
  {
    difference: 'paths of an extended config that is a symbolic link',
    specifier: '@/kit',
    configs: {
      'tsconfig.json': { extends: './base.json' },
      'shared/next.json': pathsOf({ '@/*': ['./*'] }),
    },
    files: { turbopack: 'shared/kit.js', webpack: 'kit.js' },
    link: { at: 'base.json', to: 'shared/next.json' },
  },
  {
    difference: 'what an extended config that is a symbolic link extends',
    specifier: '@/kit',
    configs: {
      'tsconfig.json': { extends: './base.json' },
      'shared/next.json': { extends: './more.json' },
      'more.json': pathsOf({ '@/*': ['./here/*'] }),
      'shared/more.json': pathsOf({ '@/*': ['./there/*'] }),
    },
    files: { turbopack: 'shared/there/kit.js', webpack: 'here/kit.js' },
    link: { at: 'base.json', to: 'shared/next.json' },
  },
  {
    difference: 'a list of configs in extends',
    specifier: 'kit',
    configs: {
      'tsconfig.json': { extends: ['./base.json'] },
      'base.json': pathsOf({ kit: ['./own/kit'] }),
    },
    files: { turbopack: 'node_modules/kit/index.js', webpack: 'own/kit.js' },
  },
  {
    difference: 'paths set to null over inherited ones',
    specifier: 'kit',
    configs: {
      'tsconfig.json': '{ "extends": "./base.json", "compilerOptions": { "paths": null } }',
      'base.json': pathsOf({ kit: ['./own/kit'] }),
    },
    files: { turbopack: 'own/kit.js', webpack: 'node_modules/kit/index.js' },
  },
  {
    difference: 'baseUrl set to null over an inherited one',
    specifier: 'look',
    configs: {
      'tsconfig.json': '{ "extends": "./base.json", "compilerOptions": { "baseUrl": null } }',
      'base.json': { compilerOptions: { baseUrl: './own' } },
    },
    files: { turbopack: 'own/look.js', webpack: 'look.js' },
  },
  {
    difference: 'inherited paths to a target that starts with a slash, with baseUrl in the project',
    specifier: 'kit',
    configs: {
      'tsconfig.json': { extends: './cfg/base.json', compilerOptions: { baseUrl: './src' } },
      'cfg/base.json': pathsOf({ kit: ['/own/kit'] }),
    },
    files: { turbopack: 'cfg/own/kit.js', webpack: 'src/own/kit.js' },
  },
  {
    difference: 'an alias for an import that starts with a slash',
    specifier: '/ui/kit',
    configs: { 'tsconfig.json': pathsOf({ '/ui/*': ['./own/*'] }) },
    files: { turbopack: 'own/kit.js', webpack: 'ui/kit.js' },
  },
  {
    difference: 'extends in a jsconfig.json',
    specifier: 'kit',
    configs: {
      'jsconfig.json': { extends: './base.json' },
      'base.json': pathsOf({ kit: ['./own/kit'] }),
    },
    files: { turbopack: 'own/kit.js', webpack: 'node_modules/kit/index.js' },
  },
]

/**
 * An app with the configs of `row`, whose page shows the class of the module `row.specifier` names:
 * `grid` from the file Turbopack takes, and `block` from the one webpack takes.
 */
function appFor(row: Row): NextApp {
  const app = createNextApp(
    "import { withNave } from '@navecss/prune'\n\nexport default withNave({ typescript: { ignoreBuildErrors: true } })\n",
  )
  apps.push(app)
  const isTypeScript = Object.keys(row.configs).includes('tsconfig.json')
  app.delete('jsconfig.json')
  app.delete('app/page.jsx')
  app.write({
    ...Object.fromEntries(
      Object.entries(row.configs).map(([name, config]) => [
        name,
        typeof config === 'string' ? config : JSON.stringify(config),
      ]),
    ),
    'node_modules/kit/package.json': JSON.stringify({ name: 'kit', main: './index.js' }),
    [row.files.turbopack]: classOf('grid'),
    [row.files.webpack]: classOf('block'),
    [`app/page.${isTypeScript ? 'tsx' : 'jsx'}`]: [
      `import { name } from '${row.specifier}'`,
      '',
      'export default function Page() {',
      '  return <main className={name} />',
      '}',
      '',
    ].join('\n'),
  })
  if (row.link !== undefined) symlinkSync(row.link.to, path.join(app.dir, row.link.at))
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
 * The atoms of the two that `text` holds a class for.
 */
const atomsOf = (text: string): string[] =>
  ['block', 'grid'].filter((atom) => text.includes(`nave-${atom}`))

describe.skipIf(SKIP_REASON !== undefined)(
  `a config the two bundlers read differently${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  () => {
    it.each(
      ROWS.flatMap((row) => BUNDLERS.map((bundler) => ({ ...bundler, row, name: row.difference }))),
    )(
      'AC-nextjs-used-atoms-04: $bundler: $name: the build exits 0 and ships the atoms of both files',
      async ({ bundler, flags, row }) => {
        const app = appFor(row)

        const run = await app.next(['build', ...flags])
        expect(run.code, run.output).toBe(0)
        const html = readFileSync(path.join(app.dir, '.next/server/app/index.html'), 'utf8')
        expect(atomsOf(html)).toEqual([bundler === 'turbopack' ? 'grid' : 'block'])
        expect(atomsOf(app.builtCss())).toEqual(['block', 'grid'])
      },
      TIMEOUT,
    )

    // The bundlers share one record, and webpack takes the stylesheet of an earlier build from its
    // cache: the last build here is checked against what the Turbopack one read.
    it(
      'AC-nextjs-used-atoms-04: a webpack build after a Turbopack one passes on the stylesheet it cached',
      async () => {
        const app = appFor(SHADOWED)
        for (const flags of [['--webpack'], [], ['--webpack']]) {
          const run = await app.next(['build', ...flags])
          expect(run.code, run.output).toBe(0)
          expect(atomsOf(app.builtCss())).toEqual(['block', 'grid'])
        }
      },
      TIMEOUT,
    )
  },
)
