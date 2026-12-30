/**
 * Configs whose `paths` lead somewhere else than they seem to say, on real builds: `${configDir}` in
 * them, a config package whose nearer copy keeps the config to itself, and one with a script beside
 * the config. The page holds the file each bundler takes, and the stylesheet its atom.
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

const packageOf = (name: string, atom: string): Record<string, string> => ({
  [`node_modules/${name}/package.json`]: JSON.stringify({ name, main: './index.js' }),
  [`node_modules/${name}/index.js`]: classOf(atom),
})

const pathsOf = (paths: Record<string, string[]>): string =>
  JSON.stringify({ compilerOptions: { paths } })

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

/**
 * An app that imports `specifiers`, and holds `files` and the `next.config` options `options`.
 */
function appWith(
  specifiers: readonly string[],
  files: Record<string, string>,
  options = '',
): NextApp {
  const app = createNextApp(
    `import { withNave } from '@navecss/prune'\n\nexport default withNave({ typescript: { ignoreBuildErrors: true }, ${options} })\n`,
  )
  apps.push(app)
  app.delete('jsconfig.json')
  app.delete('app/page.jsx')
  app.write({ ...files, 'app/page.tsx': pageOf(specifiers) })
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
 * Builds the app, and gives the atoms among `atoms` that its page carries, in order, and the ones
 * its stylesheet holds.
 */
async function built(
  app: NextApp,
  flags: readonly string[],
  atoms: readonly string[],
): Promise<{ css: string[]; page: string[] }> {
  const run = await app.next(['build', ...flags])
  expect(run.code, run.output).toBe(0)
  const html = readFileSync(path.join(app.dir, '.next/server/app/index.html'), 'utf8')
  const css = app.builtCss()
  return {
    page: html
      .matchAll(/<p class="nave-([a-z-]+)"/gu)
      .map(([, atom]) => atom ?? '')
      .toArray(),
    css: atoms.filter((atom) => new RegExp(String.raw`\.nave-${atom}(?![\w-])`, 'u').test(css)),
  }
}

describe.skipIf(SKIP_REASON !== undefined)(
  `a config whose paths lead elsewhere${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  () => {
    it.each(BUNDLERS)(
      'AC-nextjs-used-atoms-14: $bundler: a target written with ${configDir} is passed over for what comes next, or is what next.config aliases',
      async ({ flags }) => {
        const own = '${configDir}/own'
        const app = appWith(
          ['kit', '@/card', 'aliased'],
          {
            'tsconfig.json': pathsOf({
              kit: [`${own}/kit`],
              '@/*': [`${own}/*`, './other/*'],
              aliased: [`${own}/aliased`],
            }),
            'own/kit.js': classOf('hidden'),
            'own/card.js': classOf('absolute'),
            'own/aliased.js': classOf('grid'),
            'other/card.js': classOf('flex'),
            ...packageOf('kit', 'block'),
          },
          [
            "turbopack: { resolveAlias: { aliased: './own/aliased.js' } }",
            'webpack: (config, { dir }) => { config.resolve.alias.aliased = `${dir}/own/aliased.js`; return config }',
          ].join(', '),
        )

        const { page, css } = await built(app, flags, ['block', 'flex', 'grid'])
        expect(page).toEqual(['block', 'flex', 'grid'])
        expect(css).toEqual(['block', 'flex', 'grid'])
      },
      TIMEOUT,
    )

    it.each(
      BUNDLERS.flatMap((bundler) => [
        {
          ...bundler,
          what: 'a config package whose nearer copy has exports without the config',
          home: '../../node_modules/cfg',
          files: {
            'node_modules/cfg/package.json': JSON.stringify({
              name: 'cfg',
              exports: { '.': './index.json' },
            }),
            'node_modules/cfg/index.json': '{}',
          },
        },
        {
          ...bundler,
          what: 'a config package with a script beside the config',
          home: 'node_modules/cfg',
          files: { 'node_modules/cfg/next.js': 'module.exports = {}\n' },
        },
      ]),
    )(
      'AC-nextjs-used-atoms-14: $bundler: $what has its paths start from it on Turbopack and from the app on webpack',
      async ({ bundler, flags, home, files }) => {
        const app = appWith(['kit'], {
          'tsconfig.json': JSON.stringify({ extends: 'cfg/next' }),
          [`${home}/package.json`]: JSON.stringify({ name: 'cfg' }),
          [`${home}/next.json`]: pathsOf({ kit: ['./own'] }),
          [`${home}/own.js`]: classOf('grid'),
          'own.js': classOf('flex'),
          ...packageOf('kit', 'block'),
          ...files,
        })

        const { page, css } = await built(app, flags, ['flex', 'grid'])
        expect(page).toEqual([bundler === 'turbopack' ? 'grid' : 'flex'])
        expect(css).toEqual(['flex', 'grid'])
      },
      TIMEOUT,
    )

    it.each(BUNDLERS)(
      'AC-nextjs-used-atoms-14: $bundler: a config package of the workspace that names itself has its paths start from it on Turbopack and from the app on webpack',
      async ({ bundler, flags }) => {
        const home = '../../packages/cfg'
        const app = appWith(['kit'], {
          'tsconfig.json': JSON.stringify({ extends: 'cfg/next' }),
          [`${home}/package.json`]: JSON.stringify({ name: 'cfg', exports: { './*': './*.json' } }),
          [`${home}/next.json`]: JSON.stringify({ extends: 'cfg/base' }),
          [`${home}/base.json`]: pathsOf({ kit: ['./own'] }),
          [`${home}/own.js`]: classOf('grid'),
          'own.js': classOf('flex'),
          ...packageOf('kit', 'block'),
        })
        const cfg = path.join(app.top, 'packages/cfg')
        symlinkSync(cfg, path.join(app.dir, 'node_modules/cfg'), 'dir')

        const { page, css } = await built(app, flags, ['flex', 'grid'])
        expect(page).toEqual([bundler === 'turbopack' ? 'grid' : 'flex'])
        expect(css).toEqual(['flex', 'grid'])
      },
      TIMEOUT,
    )
  },
)
