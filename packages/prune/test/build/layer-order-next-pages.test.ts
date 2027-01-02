/**
 * The real half of AC-layer-order-guard-28's Pages Router control: an app whose Pages Router loads
 * Nave's CSS and whose App Router routes use none of it prints nothing. With a Sass file in the root
 * layout, which prune does not read, the build warns once, in the text that says this is expected,
 * lists no route, and does not fail.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { nextUnreadableVersion } from '../../src/layer-order-texts.ts'
import { WARNS_LINE } from '../helpers/layer-order-line.ts'
import { SETUP_CSS, WITH_NAVE } from '../helpers/layer-order-next-apps.ts'
import { CX } from '../helpers/layer-order-probes.ts'
import { both, buildSplit, orderLines } from '../helpers/layer-order-strict-next.ts'
import { isBesideNext, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { skipReason } from '../helpers/preconditions.ts'
import { createUnorderedApp } from '../helpers/unordered-app.ts'

const TIMEOUT = 900_000
const SKIP =
  SKIP_REASON ?? skipReason(isBesideNext('sass') ? undefined : 'sass is not installed beside next')
const suffix = SKIP === undefined ? '' : ` (skipped: ${SKIP})`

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

/**
 * The Sass file of the root layout, in the app that warns.
 */
const SASS_FILES: Record<string, string> = {
  'app/own.scss': '$ink: red;\n.own {\n  color: $ink;\n}\n',
  'app/layout.jsx': `import './own.scss'\n\n${FILES['app/layout.jsx']}`,
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-guard-28: only the Pages Router loads Nave's CSS${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-guard-28: ${cell.name}: the build passes and the check prints nothing`,
        async () => {
          const app = createUnorderedApp(WITH_NAVE, { nextRoot: await nextRootOf(cell) })
          try {
            app.delete('app/globals.css')
            app.write(FILES)
            const run = await buildSplit(app, cell)

            expect(run.code, both(run)).toBe(0)
            expect(orderLines(`${run.stdout}\n${run.stderr}`), both(run)).toEqual([])
          } finally {
            await app.remove()
          }
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-guard-28: ${cell.name}: control: with a Sass file in the root layout the build passes with one warning that says this is expected, naming no route`,
        async () => {
          const nextRoot = await nextRootOf(cell)
          const { version } = JSON.parse(
            readFileSync(path.join(nextRoot, 'package.json'), 'utf8'),
          ) as { version: string }
          const app = createUnorderedApp(WITH_NAVE, { nextRoot })
          try {
            app.delete('app/globals.css')
            app.linkBesideNext('sass')
            app.write({ ...FILES, ...SASS_FILES })
            const run = await app.next(['build', ...cell.flags])

            expect(run.code, run.output).toBe(0)
            const lines = run.output.split('\n').filter((line) => line.includes('withNave():'))
            expect(lines.slice(1), run.output).toEqual([WARNS_LINE])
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
