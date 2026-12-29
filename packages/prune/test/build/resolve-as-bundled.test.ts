/**
 * Imports both of Next.js's bundlers send to one file, on a real build: the config
 * `typescript.tsconfigPath` names in place of `tsconfig.json`, a `.js` file imported by its name
 * with a `.ts` file beside it, a `.tsx` file ahead of the `.ts` file of the same name, and an
 * absolute import, which starts from the project. The stylesheet has to hold a rule for each atom
 * the page carries, and the build has to pass.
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

const NEXT_CONFIG = [
  "import { withNave } from '@navecss/prune'",
  '',
  'export default withNave({',
  "  typescript: { ignoreBuildErrors: true, tsconfigPath: 'cfg/tsconfig.json' },",
  '})',
  '',
].join('\n')

/**
 * A module that exports `Part`, a component holding one atom.
 */
const partWith = (atom: string): string =>
  `import { cx } from '@navecss/core/cx'\n\nexport const Part = () => <p className={cx('${atom}')} />\n`

/**
 * The same with no JSX, for a `.ts` file.
 */
const plainPartWith = (atom: string): string =>
  `import { cx } from '@navecss/core/cx'\nimport { createElement } from 'react'\n\nexport const Part = () => createElement('p', { className: cx('${atom}') })\n`

/**
 * A config that sends `@/*` to `target`. It includes the modules, since Next.js refuses a config
 * whose `include` matches nothing.
 */
const configTo = (target: string): string =>
  JSON.stringify({
    compilerOptions: { allowJs: true, jsx: 'preserve', paths: { '@/*': [`${target}/*`] } },
    include: ['../ui/*', './ui/*'],
  })

const FILES = {
  'tsconfig.json': configTo('./decoy'),
  'cfg/tsconfig.json': configTo('../ui'),
  'decoy/named.jsx': partWith('hidden'),
  'ui/named.jsx': partWith('grid'),
  'ui/written.js': partWith('flex'),
  'ui/written.ts': plainPartWith('truncate'),
  'ui/first.tsx': partWith('block'),
  'ui/first.ts': plainPartWith('relative'),
  'top/card.jsx': partWith('absolute'),
  'app/page.jsx': [
    "import { Part as Named } from '@/named'",
    "import { Part as Written } from '@/written.js'",
    "import { Part as First } from '@/first'",
    "import { Part as Card } from '/top/card'",
    '',
    'export default function Page() {',
    '  return (',
    '    <main>',
    '      <Named />',
    '      <Written />',
    '      <First />',
    '      <Card />',
    '    </main>',
    '  )',
    '}',
    '',
  ].join('\n'),
}

/**
 * The atoms the page has to carry.
 */
const BUNDLED = ['grid', 'flex', 'block', 'absolute']

describe.skipIf(SKIP_REASON !== undefined)(
  `imports both bundlers send to one file${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  () => {
    it.each([
      ['Turbopack', []],
      ['webpack', ['--webpack']],
    ])(
      '%s: the build exits 0 and ships the atoms of the files it bundled',
      async (_bundler, flags) => {
        const app = createNextApp(NEXT_CONFIG)
        apps.push(app)
        app.delete('jsconfig.json')
        app.write(FILES)
        // Next.js installs the React types when a TypeScript app cannot see them.
        mkdirSync(path.join(app.dir, 'node_modules/@types'), { recursive: true })
        symlinkSync(
          path.resolve(PACKAGE_ROOT, '../base-ui/node_modules/@types/react'),
          path.join(app.dir, 'node_modules/@types/react'),
          'dir',
        )

        const run = await app.next(['build', ...flags])
        expect(run.code, run.output).toBe(0)
        const html = readFileSync(path.join(app.dir, '.next/server/app/index.html'), 'utf8')
        const css = app.builtCss()
        expect(BUNDLED.filter((atom) => !html.includes(`class="nave-${atom}"`))).toEqual([])
        expect(BUNDLED.filter((atom) => !css.includes(`.nave-${atom}`))).toEqual([])
        expect(html).not.toContain('nave-truncate')
        // The file behind the config no bundler read.
        expect(css).not.toContain('.nave-hidden')
        // The `.ts` file behind the `.tsx` one is read too, since a list of extensions of the app's
        // own can have a bundler take it, so its rule ships though no page carries it.
        expect(css).toContain('.nave-relative')
        expect(html).not.toContain('nave-relative')
      },
      TIMEOUT,
    )

    it(
      'Turbopack: an app whose resolveExtensions put .ts first gets the rule of the .ts file',
      async () => {
        const app = createNextApp(
          [
            "import { withNave } from '@navecss/prune'",
            '',
            'export default withNave({',
            "  turbopack: { resolveExtensions: ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.json'] },",
            '})',
            '',
          ].join('\n'),
        )
        apps.push(app)
        app.write({
          'ui/card.ts': plainPartWith('grid'),
          'ui/card.tsx': partWith('block'),
          'app/page.jsx': [
            "import { Part } from '../ui/card'",
            '',
            'export default function Page() {',
            '  return <Part />',
            '}',
            '',
          ].join('\n'),
        })

        const run = await app.next(['build'])
        expect(run.code, run.output).toBe(0)
        const html = readFileSync(path.join(app.dir, '.next/server/app/index.html'), 'utf8')
        expect(html).toContain('class="nave-grid"')
        expect(app.builtCss()).toContain('.nave-grid')
      },
      TIMEOUT,
    )
  },
)
