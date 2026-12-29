/**
 * Files whose extension neither of Next.js's bundlers tries (`.cjs`, `.mts` and `.cts`), on real
 * builds. Where an import written without an extension could be such a file or a later choice (the
 * second target of an alias, a package beside `baseUrl`, a directory beside the file), both bundlers
 * pass over the file and take the later choice, whose atoms the stylesheet has to hold. An app can
 * add one of these extensions to its own list, and then the file is the one bundled.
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
  { bundler: 'Turbopack', flags: [] },
  { bundler: 'webpack', flags: ['--webpack'] },
] as const

/**
 * A module that exports a class holding one atom. It has no JSX, so a package can hold it.
 */
const classOf = (atom: string): string =>
  `import { cx } from '@navecss/core/cx'\n\nexport const name = cx('${atom}')\n`

const OWN = "export const name = 'own'\n"
const OWN_COMMON_JS = "exports.name = 'own'\n"

/**
 * The atom of the file both bundlers take for each import, with the file they pass over beside it.
 */
const CHOICES = [
  { specifier: 'exact', taken: 'lib/exact.js', atom: 'grid', passedOver: 'gen/exact.cjs' },
  { specifier: '@/one', taken: 'lib/one.js', atom: 'flex', passedOver: 'gen/one.cjs' },
  { specifier: '@/two', taken: 'lib/two.js', atom: 'block', passedOver: 'gen/two.mts' },
  { specifier: '@/three', taken: 'lib/three.js', atom: 'absolute', passedOver: 'gen/three.cts' },
  {
    specifier: 'kit',
    taken: 'node_modules/kit/index.js',
    atom: 'relative',
    passedOver: 'src/kit.mts',
  },
  {
    specifier: '../ui/card',
    taken: 'ui/card/index.js',
    atom: 'truncate',
    passedOver: 'ui/card.cjs',
  },
] as const

const TSCONFIG = JSON.stringify({
  compilerOptions: {
    baseUrl: './src',
    paths: { exact: ['../gen/exact', '../lib/exact'], '@/*': ['../gen/*', '../lib/*'] },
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
  app.write({ 'tsconfig.json': TSCONFIG, ...files })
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
  return {
    html: atoms.filter((atom) => html.includes(`class="nave-${atom}"`)),
    css: atoms.filter((atom) => css.includes(`.nave-${atom}`)),
  }
}

describe.skipIf(SKIP_REASON !== undefined)(
  `a file neither bundler tries, ahead of the one both take${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  () => {
    it.each(BUNDLERS)(
      'AC-nextjs-used-atoms-04: $bundler: the build ships the atoms of the file it takes',
      async ({ flags }) => {
        const atoms = CHOICES.map(({ atom }) => atom)
        const app = appWith('', {
          ...Object.fromEntries(CHOICES.map(({ taken, atom }) => [taken, classOf(atom)])),
          ...Object.fromEntries(
            CHOICES.map(({ passedOver }) => [
              passedOver,
              passedOver.endsWith('.cjs') ? OWN_COMMON_JS : OWN,
            ]),
          ),
          'node_modules/kit/package.json': JSON.stringify({ name: 'kit', main: './index.js' }),
          'app/page.tsx': pageOf(CHOICES.map(({ specifier }) => specifier)),
        })

        const { html, css } = await built(app, flags, atoms)
        expect(html).toEqual(atoms)
        expect(css).toEqual(atoms)
      },
      TIMEOUT,
    )

    it.each(BUNDLERS)(
      'AC-nextjs-used-atoms-04: $bundler: an app whose own list has the extension gets the atoms of that file',
      async ({ flags }) => {
        const extensions = "['.cjs', '.mts', '.ts', '.tsx', '.js', '.jsx', '.mjs', '.json']"
        const app = appWith(
          `turbopack: { resolveExtensions: ${extensions} }, webpack: (config) => { config.resolve.extensions = ${extensions}; return config }`,
          {
            'gen/one.cjs': "exports.name = require('./inner.js').name\n",
            'gen/inner.js': classOf('grid'),
            'lib/one.js': classOf('flex'),
            'gen/two.mts': classOf('block'),
            'lib/two.js': classOf('absolute'),
            'app/page.tsx': pageOf(['@/one', '@/two']),
          },
        )

        const { html, css } = await built(app, flags, ['grid', 'block'])
        expect(html).toEqual(['grid', 'block'])
        expect(css).toEqual(['grid', 'block'])
      },
      TIMEOUT,
    )
  },
)
