/**
 * AC-layer-order-statement-12: Tailwind CSS 4 set up as core's README says. Nave's PostCSS plugin is
 * listed ahead of Tailwind's, and the root layout imports Tailwind's stylesheet first, which opens
 * with the order of Tailwind's layers and Nave's together. The order it asks for holds, and both
 * libraries' classes apply. Every order is read from the browser's own object model.
 */
import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'

import { computed, HAS_CHROMIUM, withPage } from '../helpers/chromium.ts'
import { isInNaveOrder, layersOf, sheetsOf } from '../helpers/layer-order-cssom.ts'
import { CX } from '../helpers/layer-order-probes.ts'
import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { type Cell, cells } from '../helpers/next-cells.ts'
import { configOf } from '../helpers/order-remover.ts'
import { linkTailwind } from '../helpers/tailwind.ts'

const TIMEOUT = 900_000
const CELLS = cells(['newest'])
const SKIP = SKIP_REASON ?? (HAS_CHROMIUM ? undefined : 'Chromium is not installed')

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

/**
 * The order line of core's README, "Plugin order".
 */
const ORDER_LINE =
  '@layer theme, base, tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, utilities, overrides;'

const FILES: Readonly<Record<string, string>> = {
  'postcss.config.mjs': configOf(['@navecss/prune/postcss', '@tailwindcss/postcss']),
  'app/tailwind.css': `${ORDER_LINE}\n@import 'tailwindcss';\n`,
  'app/own.css': '@layer overrides {\n  #own {\n    text-decoration-line: none;\n  }\n}\n',
  'app/card.module.css': '@layer components.consumer {\n  .root {\n    @nave flex;\n  }\n}\n',
  'app/page.jsx': [
    CX,
    "import styles from './card.module.css'",
    '',
    'export default function Page() {',
    '  return (',
    '    <main>',
    '      <p id="atom" className={cx(\'grid\')} />',
    '      <p id="utility" className="underline" />',
    '      <p id="own" className="underline" />',
    '      <p id="module" className={styles.root} />',
    '    </main>',
    '  )',
    '}',
    '',
  ].join('\n'),
}

/**
 * What the page of the app shows, built with the cell's bundler and with the root layout importing
 * `first` in this order.
 */
async function shown(
  cell: Cell,
  imports: readonly string[],
): Promise<{ isHeld: boolean; layers: string[]; styles: Record<string, string> }> {
  const app = createNextApp()
  apps.push(app)
  await linkTailwind(app)
  app.write({
    ...FILES,
    'app/layout.jsx': [
      ...imports.map((file) => `import '${file}'`),
      '',
      'export default function RootLayout({ children }) {',
      '  return (',
      '    <html lang="en">',
      '      <body>{children}</body>',
      '    </html>',
      '  )',
      '}',
      '',
    ].join('\n'),
  })
  const run = await app.next(['build', ...cell.flags])
  expect(run.code, run.output).toBe(0)
  const server = await app.start()
  await server.get('/')
  return withPage(async (page) => {
    await page.goto(server.origin)
    const sheets = await sheetsOf(page)
    const styles = {
      atom: await computed(page, '#atom', 'display'),
      module: await computed(page, '#module', 'display'),
      overridden: await computed(page, '#own', 'text-decoration-line'),
      utility: await computed(page, '#utility', 'text-decoration-line'),
    }
    return { isHeld: isInNaveOrder(sheets), layers: layersOf(sheets), styles }
  })
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-statement-12: Tailwind CSS 4 as the README sets it up${SKIP === undefined ? '' : ` (skipped: ${SKIP})`}`,
  () => {
    for (const cell of CELLS) {
      it(
        `AC-layer-order-statement-12: ${cell.name}: with Tailwind’s stylesheet first, Nave’s order holds, overrides comes last, and both libraries’ classes apply`,
        async () => {
          const { isHeld, layers, styles } = await shown(cell, [
            './tailwind.css',
            './globals.css',
            './own.css',
          ])

          expect(isHeld, layers.join(' ')).toBe(true)
          for (const name of ['theme', 'base', 'utilities']) {
            expect(layers).toContain(name)
            expect(layers.indexOf(name), name).toBeLessThan(layers.indexOf('overrides'))
          }
          expect(styles).toEqual({
            atom: 'grid',
            module: 'flex',
            overridden: 'none',
            utility: 'underline',
          })
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-statement-12: ${cell.name}: control: with Nave’s layers imported first, utilities comes after overrides`,
        async () => {
          const { layers } = await shown(cell, ['./globals.css', './tailwind.css', './own.css'])

          expect(layers).toContain('utilities')
          expect(layers.indexOf('utilities')).toBeGreaterThan(layers.indexOf('overrides'))
        },
        TIMEOUT,
      )
    }
  },
)
