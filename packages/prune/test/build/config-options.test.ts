/**
 * The config options that steer an import in TypeScript and not in Next.js, on a real build: with
 * `customConditions` and `moduleSuffixes` set, both bundlers take the file they take without them,
 * and the stylesheet holds the atoms of that file and not of the other. Then the aliases the
 * plugin applies itself: a declaration file as the only target, a package `extends` the two
 * bundlers take to different files, a target that ends in a slash, and an absolute alias, which
 * only Turbopack applies.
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

/**
 * A module that exports a component, `name`, holding one atom.
 */
const componentWith = (name: string, atom: string): string =>
  `import { cx } from '@navecss/core/cx'\n\nexport const ${name} = () => <p className={cx('${atom}')}>${name}</p>\n`

const FILES = {
  'jsconfig.json': JSON.stringify({
    compilerOptions: { customConditions: ['my-source'], moduleSuffixes: ['.ios', ''] },
  }),
  'package.json': JSON.stringify({
    name: 'web',
    private: true,
    imports: { '#box': { 'my-source': './box/source.jsx', default: './box/built.jsx' } },
  }),
  'box/source.jsx': componentWith('Box', 'grid'),
  'box/built.jsx': componentWith('Box', 'flex'),
  'ui/Card.ios.jsx': componentWith('Card', 'hidden'),
  'ui/Card.jsx': componentWith('Card', 'block'),
  'app/page.jsx':
    "import { Box } from '#box'\nimport { Card } from '../ui/Card'\n\nexport default function Page() {\n  return (\n    <main>\n      <Box />\n      <Card />\n    </main>\n  )\n}\n",
}

describe.skipIf(SKIP_REASON !== undefined)(
  `config options Next.js does not read${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  () => {
    it.each([
      ['Turbopack', []],
      ['webpack', ['--webpack']],
    ])(
      'AC-nextjs-used-atoms-04: %s: the build exits 0 and ships the atoms of the files it bundled',
      async (_bundler, flags) => {
        const app = createNextApp()
        apps.push(app)
        app.write(FILES)

        const run = await app.next(['build', ...flags])
        expect(run.code, run.output).toBe(0)
        const css = app.builtCss()
        expect(css).toContain('.nave-flex')
        expect(css).toContain('.nave-block')
        expect(css).not.toContain('.nave-grid')
        expect(css).not.toContain('.nave-hidden')

        const html = readFileSync(path.join(app.dir, '.next/server/app/index.html'), 'utf8')
        expect(html).toContain('class="nave-flex"')
        expect(html).toContain('class="nave-block"')
      },
      TIMEOUT,
    )
  },
)

/**
 * The config of the package the app extends, with `@pick/*` sent to the directory `pick`.
 */
const packageConfig = (pick: string): string =>
  JSON.stringify({
    compilerOptions: {
      paths: {
        '@pick/*': [`../../${pick}/*`],
        '/lib/*': ['../../lib/*'],
        'models/*': ['../../types/*.d.ts'],
        '@dir/*': ['../../dir/*/'],
      },
    },
  })

/**
 * A page importing a type through a declaration alias and, on Turbopack, a component through an
 * absolute one.
 */
function aliasedPage(isAbsoluteAliasApplied: boolean): string {
  const card = isAbsoluteAliasApplied ? "import { Card } from '/lib/card'\n" : ''
  return [
    "import { Pick } from '@pick/pick'",
    "import { User } from 'models/user'",
    "import { Panel } from '@dir/panel'",
    card,
    'export default function Page() {',
    "  const user: User = { name: 'a' }",
    '  return (',
    '    <main title={user.name}>',
    '      <Pick />',
    '      <Panel />',
    isAbsoluteAliasApplied ? '      <Card />' : '',
    '    </main>',
    '  )',
    '}',
    '',
  ].join('\n')
}

/**
 * An app whose TypeScript config extends a package that gives Turbopack `a.json`, through `main`,
 * and webpack its `tsconfig.json`.
 */
function writeAliasedApp(app: NextApp, isAbsoluteAliasApplied: boolean): void {
  app.delete('jsconfig.json')
  app.delete('app/page.jsx')
  app.write({
    'tsconfig.json': JSON.stringify({ extends: 'cfg', include: ['app'] }),
    'next.config.mjs':
      "import { withNave } from '@navecss/prune'\n\nexport default withNave({ typescript: { ignoreBuildErrors: true } })\n",
    'node_modules/cfg/package.json': JSON.stringify({ name: 'cfg', main: './a.json' }),
    'node_modules/cfg/a.json': packageConfig('a'),
    'node_modules/cfg/tsconfig.json': packageConfig('b'),
    'a/pick.jsx': componentWith('Pick', 'grid'),
    'b/pick.jsx': componentWith('Pick', 'block'),
    'lib/card.jsx': componentWith('Card', 'hidden'),
    'dir/panel.jsx': componentWith('Panel', 'relative'),
    'dir/panel/index.jsx': componentWith('Panel', 'flex'),
    'types/user.d.ts': 'export interface User {\n  name: string\n}\n',
    'app/page.tsx': aliasedPage(isAbsoluteAliasApplied),
  })
  // Next.js installs the React types when a TypeScript app cannot see them.
  mkdirSync(path.join(app.dir, 'node_modules/@types'), { recursive: true })
  symlinkSync(
    path.resolve(PACKAGE_ROOT, '../base-ui/node_modules/@types/react'),
    path.join(app.dir, 'node_modules/@types/react'),
    'dir',
  )
}

describe.skipIf(SKIP_REASON !== undefined)(
  `aliases the plugin applies itself${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  () => {
    it.each([
      { bundler: 'Turbopack', flags: [], bundled: 'grid', isAbsoluteAliasApplied: true },
      { bundler: 'webpack', flags: ['--webpack'], bundled: 'block', isAbsoluteAliasApplied: false },
    ])(
      'AC-nextjs-used-atoms-04: $bundler: the build exits 0 and ships the atoms behind each alias',
      async ({ flags, bundled, isAbsoluteAliasApplied }) => {
        const app = createNextApp()
        apps.push(app)
        writeAliasedApp(app, isAbsoluteAliasApplied)

        const run = await app.next(['build', ...flags])
        expect(run.code, run.output).toBe(0)
        const html = readFileSync(path.join(app.dir, '.next/server/app/index.html'), 'utf8')
        expect(html).toContain(`class="nave-${bundled}"`)
        // Both files of the package are read, so the atoms of both are kept.
        const kept = ['grid', 'block', ...(isAbsoluteAliasApplied ? ['hidden'] : [])]
        const css = app.builtCss()
        expect(kept.filter((atom) => !css.includes(`.nave-${atom}`))).toEqual([])
        // A target that ends in a slash names the directory, not the file beside it.
        expect(html).toContain('class="nave-flex"')
        expect(css).toContain('.nave-flex')
        expect(css).not.toContain('.nave-relative')
      },
      TIMEOUT,
    )
  },
)
