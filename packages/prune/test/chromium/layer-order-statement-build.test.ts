/**
 * AC-layer-order-statement-07: on a real `next build` of each bundler, the stylesheets Nave's
 * PostCSS plugins wrote the order statement into hold Nave's order when a page links them in the
 * reverse of the order Next.js does, and an app that imports a component ahead of Nave's CSS builds
 * and holds it. With the plugin that takes the statement out again listed after Nave's, both come
 * out as they did before the plugins wrote one: inverted, and stopped by the check.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { nextInversion } from '../../src/layer-order-texts.ts'
import { computed, HAS_CHROMIUM, withPage } from '../helpers/chromium.ts'
import { displayAt } from '../helpers/layer-order-next-apps-browser.ts'
import {
  checkLines,
  hasCheckOutput,
  linkedSheets,
  PLAIN_CONFIG,
  PROBE_CSS,
  writeFixture,
} from '../helpers/layer-order-next-apps.ts'
import { type Verdict, verdictOf } from '../helpers/layer-order-probes.ts'
import { MODULE_PAGE } from '../helpers/layer-order-statement-apps.ts'
import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells } from '../helpers/next-cells.ts'
import { configOf, installOrderRemover, removedConfig } from '../helpers/order-remover.ts'

const TIMEOUT = 900_000
const CELLS = cells(['newest'])
const SKIP = SKIP_REASON ?? (HAS_CHROMIUM ? undefined : 'Chromium is not installed')

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

/**
 * The app of `MODULE_PAGE` for the cell: prune's plugin and `withNave()` on Turbopack, core's
 * plugin alone on webpack.
 */
function moduleApp(cell: Cell, isRemoved: boolean): NextApp {
  const isTurbopack = cell.bundler === 'turbopack'
  const app = isTurbopack ? createNextApp() : createNextApp(PLAIN_CONFIG)
  apps.push(app)
  const name = isTurbopack ? '@navecss/prune' : '@navecss/core'
  if (isRemoved) installOrderRemover(app)
  app.write({
    ...MODULE_PAGE,
    'postcss.config.mjs': isRemoved ? removedConfig(name) : configOf([`${name}/postcss`]),
  })
  return app
}

/**
 * The stylesheets under the build directory, relative to it.
 */
const emittedSheets = (app: NextApp): string[] =>
  readdirSync(path.join(app.dir, '.next/static'), { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.css'))
    .map((file) => `static/${file}`)

/**
 * What the probes compute on a static page that links the build's stylesheets in this order. The
 * module registers `components.consumer` and not `overrides`, so out of order only the first of the
 * two layers comes before Nave's atoms.
 */
async function staticVerdict(app: NextApp, sheets: readonly string[]): Promise<Verdict> {
  const links = sheets.map((file) => `<link rel="stylesheet" href=".next/${file}">`).join('')
  const probes = ['o', 'c'].map((id) => `<p id="probe-${id}" class="nave-hidden"></p>`).join('')
  // Each probe is shown in a rule of its layer, which the page's own stylesheets have placed.
  app.write({
    'static.html': `<!doctype html><head>${links}<style>${PROBE_CSS}</style></head><body>${probes}</body>`,
  })
  return withPage(async (page) => {
    await page.goto(pathToFileURL(path.join(app.dir, 'static.html')).href)
    const overrides = await computed(page, '#probe-o', 'display')
    const consumer = await computed(page, '#probe-c', 'display')
    return overrides === 'block' && consumer === 'block' ? 'holds' : 'inverted'
  })
}

/**
 * Builds the app, and returns its stylesheets in the order the served page links them.
 */
async function builtSheets(app: NextApp, cell: Cell): Promise<{ css: string; file: string }[]> {
  const run = await app.next(['build', ...cell.flags])
  if (run.code !== 0) throw new Error(`the build failed:\n${run.output}`)
  const server = await app.start()
  const { text } = await server.get('/')
  const linked = linkedSheets(text)
  await server.stop()
  expect(new Set(emittedSheets(app))).toEqual(new Set(linked))
  return linked.map((file) => ({
    file,
    css: readFileSync(path.join(app.dir, '.next', file), 'utf8'),
  }))
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-statement-07: the built stylesheets hold the order when linked in reverse${SKIP === undefined ? '' : ` (skipped: ${SKIP})`}`,
  () => {
    for (const cell of CELLS) {
      it.each([
        ['holds', 'the statement is in each', false],
        ['inverted', 'control: the statement is taken out', true],
      ] as const)(
        `AC-layer-order-statement-07: ${cell.name}: %s when linked in reverse (%s)`,
        async (verdict, _title, isRemoved) => {
          const app = moduleApp(cell, isRemoved)
          const sheets = await builtSheets(app, cell)
          const own = sheets.filter(
            ({ css }) => /display:\s*flex/.test(css) && !css.includes('.nave-'),
          )
          const files = sheets.map(({ file }) => file)

          // The premise: the module's rule is in a stylesheet of its own.
          expect(sheets.length).toBeGreaterThanOrEqual(2)
          expect(own).toHaveLength(1)
          expect(await staticVerdict(app, files)).toBe('holds')
          expect(await staticVerdict(app, files.toReversed())).toBe(verdict)
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-statement-07: ${cell.name}: an app that imports a component ahead of Nave’s CSS builds with nothing printed from the check, and computes HOLDS`,
        async () => {
          const app = createNextApp()
          apps.push(app)
          writeFixture(app, 'bad')
          const run = await app.next(['build', ...cell.flags])

          expect(run.code, run.output).toBe(0)
          expect(hasCheckOutput(run.output), run.output).toBe(false)
          const server = await app.start()
          await server.get('/')
          expect(verdictOf(await displayAt(server.origin, 'bad'))).toBe('holds')
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-statement-07: ${cell.name}: control: with the statement taken out, the check stops that build`,
        async () => {
          const app = createNextApp()
          apps.push(app)
          installOrderRemover(app)
          writeFixture(app, 'bad')
          app.write({ 'postcss.config.mjs': removedConfig('@navecss/prune') })
          const run = await app.next(['build', ...cell.flags])

          expect(run.code, run.output).not.toBe(0)
          const printed = checkLines(run.output).join('\n')
          // The stop's whole text, for whichever of the build's stylesheets it names.
          const stops = emittedSheets(app).map((stylesheet) =>
            nextInversion({
              conditions: [],
              layer: 'overrides',
              layout: 'app/layout',
              route: '/',
              stylesheet,
            }),
          )
          expect(
            stops.filter((stop) => printed.includes(stop)),
            run.output,
          ).toHaveLength(1)
        },
        TIMEOUT,
      )
    }
  },
)
