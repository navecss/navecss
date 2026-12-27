/**
 * The real half of AC-layer-order-guard-28's Pages Router control: an app whose Pages Router loads
 * Nave's CSS and whose App Router routes use none of it. No App Router route registers all seven
 * while the build's CSS holds Nave's atoms, so the build warns once, in the text that says this is
 * expected, lists no route, and does not fail.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { nextUnreadableVersion } from '../../src/layer-order-texts.ts'
import { SETUP_CSS, WITH_NAVE } from '../helpers/layer-order-next-apps.ts'
import { CX } from '../helpers/layer-order-probes.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { createUnorderedApp } from '../helpers/unordered-app.ts'

const TIMEOUT = 900_000
const suffix = SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`

const PAGES_ONLY =
  "If only your Pages Router loads Nave's CSS, and no App Router route does, this is expected and there is nothing to report."

/**
 * The files of the app: a Pages Router that imports Nave's stylesheets and a page that calls
 * `cx('flex')`, and an App Router with a root layout, a page and `/about`, none of them with CSS.
 */
const FILES: Record<string, string> = {
  'pages/_app.jsx': [
    "import '../styles/nave.css'",
    '',
    'export default function App({ Component, pageProps }) {',
    '  return <Component {...pageProps} />',
    '}',
    '',
  ].join('\n'),
  'pages/legacy.jsx': `${CX}\n\nexport default function Page() {\n  return <main className={cx('flex')} />\n}\n`,
  'styles/nave.css': SETUP_CSS,
  'app/layout.jsx':
    'export default function RootLayout({ children }) {\n  return (\n    <html lang="en">\n      <body>{children}</body>\n    </html>\n  )\n}\n',
  'app/page.jsx': 'export default function Page() {\n  return <main />\n}\n',
  'app/about/page.jsx': 'export default function Page() {\n  return <main />\n}\n',
}

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-guard-28: only the Pages Router loads Nave's CSS${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-guard-28: ${cell.name}: the build passes with one warning that says this is expected, naming no route`,
        async () => {
          const nextRoot = await nextRootOf(cell)
          const { version } = JSON.parse(
            readFileSync(path.join(nextRoot, 'package.json'), 'utf8'),
          ) as { version: string }
          const app = createUnorderedApp(WITH_NAVE, { nextRoot })
          try {
            app.delete('app/globals.css')
            app.write(FILES)
            const run = await app.next(['build', ...cell.flags])

            expect(run.code, run.output).toBe(0)
            const lines = run.output.split('\n').filter((line) => line.includes('withNave():'))
            expect(lines, run.output).toHaveLength(1)
            expect(lines[0]).toContain(PAGES_ONLY)
            expect(lines[0]).toContain(nextUnreadableVersion(version))
            expect(lines[0]).not.toMatch(/App Router routes?: /u)
            expect(lines[0]).not.toContain('/about')
          } finally {
            await app.remove()
          }
        },
        TIMEOUT,
      )
    }
  },
)
