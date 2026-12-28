/**
 * AC-layer-order-guard-17: the Pages Router is not read by the layer order check, and a mixed app
 * is read where it can be. The Pages Router fixture is the recipe's shape: `_app` imports the
 * component stylesheets first and `_document` carries the inline statement, which holds in a
 * browser.
 */
import { describe, expect, it } from 'vitest'

import type { NextApp, Run } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { checkLayerOrder } from '../../src/layer-order.ts'
import { HAS_CHROMIUM } from '../helpers/chromium.ts'
import { displayAt, verdictOrThrow } from '../helpers/layer-order-next-apps-browser.ts'
import {
  checkLines,
  CORE_POSTCSS,
  hasCheckOutput,
  PLAIN_CONFIG,
  PROBE_CSS,
  SETUP_CSS,
  STATEMENT,
  writeFixture,
} from '../helpers/layer-order-next-apps.ts'
import { CX } from '../helpers/layer-order-probes.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { endedBy, isStopBuild } from '../helpers/next-stop.ts'
import { createUnorderedApp } from '../helpers/unordered-app.ts'

const TIMEOUT = 900_000
const SKIP = SKIP_REASON ?? (HAS_CHROMIUM ? undefined : 'Chromium is not installed')
const suffix = SKIP === undefined ? '' : ` (skipped: ${SKIP})`

const PROBES =
  '<div id="probe-o" className={cx(\'hidden\')} /><div id="probe-c" className={cx(\'hidden\')} />'

/**
 * The files of the Pages Router route `route`: `_app` imports the probe stylesheet first and
 * Nave's after, `_document` holds the inline statement.
 */
function pagesFiles(route: string): Record<string, string> {
  return {
    'pages/_document.jsx': [
      "import { Head, Html, Main, NextScript } from 'next/document'",
      '',
      'export default function Document() {',
      '  return (',
      '    <Html lang="en">',
      `      <Head><style>{${JSON.stringify(STATEMENT)}}</style></Head>`,
      '      <body><Main /><NextScript /></body>',
      '    </Html>',
      '  )',
      '}',
      '',
    ].join('\n'),
    'pages/_app.jsx': [
      "import '../styles/probes.css'",
      "import '../styles/nave.css'",
      '',
      'export default function App({ Component, pageProps }) {',
      '  return <Component {...pageProps} />',
      '}',
      '',
    ].join('\n'),
    [`pages${route === '/' ? '/index' : route}.jsx`]: `${CX}\n\nexport default function Page() {\n  return <main>${PROBES}</main>\n}\n`,
    'styles/probes.css': PROBE_CSS,
    'styles/nave.css': SETUP_CSS,
  }
}

/**
 * An App Router route `bad` and a Pages Router route `/legacy` in one app.
 */
function prepareMixed(app: NextApp): void {
  writeFixture(app, 'bad')
  app.write(pagesFiles('/legacy'))
}

/**
 * Builds the app the files describe on the cell with `config`, and serves it.
 */
async function build(
  cell: Cell,
  config: string | undefined,
  prepare: (app: NextApp) => void,
): Promise<Run & { app: NextApp }> {
  const app = createUnorderedApp(config, { nextRoot: await nextRootOf(cell) })
  prepare(app)
  const run = await app.next(['build', ...cell.flags])
  return { ...run, app }
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-guard-17: the Pages Router is not read, a mixed app is read where it can be${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-guard-17: ${cell.name}: a mixed app fails on its App Router route only, and the Pages Router route holds in the browser`,
        async () => {
          const guarded = await build(cell, undefined, prepareMixed)
          try {
            expect(isStopBuild(guarded, cell), `${endedBy(guarded)}\n${guarded.output}`).toBe(true)
            const lines = checkLines(guarded.output)
            expect(lines, guarded.output).toHaveLength(1)
            expect(lines[0]).toContain('the layers on route / are out of')
            // Never named, in an error or a warning. (Next.js's own route table names it, which
            // is not the check's output.)
            expect(lines.join('\n')).not.toContain('legacy')
            expect(guarded.output.split('\n').filter((line) => line.includes('withNave'))).toEqual(
              lines,
            )
          } finally {
            await guarded.app.remove()
          }

          // The browser's verdicts, on a build that the check does not stop.
          const oracle = await build(cell, PLAIN_CONFIG, (app) => {
            prepareMixed(app)
            app.write({ 'postcss.config.mjs': CORE_POSTCSS })
          })
          try {
            expect(oracle.code, oracle.output).toBe(0)
            const server = await oracle.app.start()
            // The server binds its port a moment after it starts: the first request waits for it.
            await server.get('/')
            try {
              const pages = verdictOrThrow(
                await displayAt(server.origin, 'bad', '/legacy'),
                `the Pages Router route on ${cell.name}`,
              )
              const app = verdictOrThrow(
                await displayAt(server.origin, 'bad', '/'),
                `the App Router route on ${cell.name}`,
              )
              // The control: a guard that read the Pages Router's CSS would false-red this.
              expect(pages).toBe('holds')
              expect(app).toBe('inverted')
            } finally {
              await server.stop()
            }
            const check = checkLayerOrder(oracle.app.dir, '.next')
            expect(check.stops).toHaveLength(1)
            expect(check.stops[0]).toContain('route /')
            expect(`${check.stops.join('\n')}${check.warnings.join('\n')}`).not.toContain('legacy')
          } finally {
            await oracle.app.remove()
          }
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-guard-17: ${cell.name}: a Pages Router-only app with the same _app order passes with nothing printed, and holds in the browser`,
        async () => {
          const only = await build(cell, undefined, (app) => {
            app.delete('app')
            app.write(pagesFiles('/'))
          })
          try {
            expect(only.code, only.output).toBe(0)
            expect(hasCheckOutput(only.output), only.output).toBe(false)
            expect(checkLines(only.output)).toEqual([])
            const server = await only.app.start()
            // The server binds its port a moment after it starts: the first request waits for it.
            await server.get('/')
            try {
              const verdict = verdictOrThrow(
                await displayAt(server.origin, 'bad', '/'),
                `the Pages Router-only app on ${cell.name}`,
              )
              expect(verdict).toBe('holds')
            } finally {
              await server.stop()
            }
          } finally {
            await only.app.remove()
          }
        },
        TIMEOUT,
      )
    }
  },
)
