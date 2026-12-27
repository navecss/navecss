/**
 * The config options that steer an import in TypeScript and not in Next.js, on a real build: with
 * `customConditions` and `moduleSuffixes` set, both bundlers take the file they take without them,
 * and the stylesheet holds the atoms of that file and not of the other.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'

import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'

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
