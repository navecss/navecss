/**
 * The layer order check of `withNave()` reads a finished build and adds nothing to it, on real
 * `next build` runs on the cells of `next-cells.ts`: every fixture the check passes builds to the
 * same browser files and prerendered pages with the check and with a copy of this package in which
 * no part of the check runs, and no file compared holds a text only the check has. Two controls
 * show that the rows can see what they look for: a copy whose check writes the order statement into
 * the stylesheets, which the comparison reports, and a page that calls the reader, whose text the
 * search finds in a script.
 */
import {
  cpSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Fixture } from '../helpers/layer-order-next-apps.ts'
import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import {
  FIXTURES,
  INVERTED_FIXTURES,
  STATEMENT,
  writeFixture,
} from '../helpers/layer-order-next-apps.ts'
import { both, buildSplit, configOf, orderLines } from '../helpers/layer-order-strict-next.ts'
import { CORE_ROOT, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { PACKAGE_ROOT } from '../helpers/next-process.ts'
import { createUnorderedApp } from '../helpers/unordered-app.ts'

const TIMEOUT = 600_000
const suffix = SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`

/**
 * The fixtures a build with the check passes.
 */
const PASSING = FIXTURES.filter((fixture) => !INVERTED_FIXTURES.includes(fixture))

/**
 * Next.js names a directory of the build after a build id it draws at random, and writes the id
 * into the HTML, so two builds are comparable only under a fixed one.
 */
const CONFIG = configOf('absent', "{ generateBuildId: () => 'nave-output' }")

/**
 * Texts only the check holds, each with the built package it comes from: the outcome of the reader
 * for a page it cannot judge, and a part of the check's own messages. A string literal survives
 * minification, where a function's name does not.
 */
const CHECK_TEXTS: Readonly<Record<string, string>> = {
  'cannot-tell': CORE_ROOT,
  'the layer order was not checked': PACKAGE_ROOT,
}

/**
 * Where the built hook defines the whole check. It looks for the manifests Next.js wrote before
 * it reads any stylesheet, so standing in for `checkLayerOrder()` alone would leave that first
 * part running in both builds.
 */
const CHECK_START = 'function layerOrderOf(dir, distDir, config, isAppRouterWithoutNave = false) {'

/**
 * What stands in for the whole check in a copy of this package, given the project and build
 * directories: `none` does nothing, `injecting` writes the order statement at the top of every
 * stylesheet.
 */
const STAND_INS = {
  none: 'const standIn = () => ({ stops: [], warnings: [] });',
  injecting: [
    'import { readdirSync, readFileSync, writeFileSync } from "node:fs";',
    'const standIn = (dir, distDir) => {',
    '  const root = path.join(dir, distDir, "static");',
    '  for (const file of readdirSync(root, { recursive: true, encoding: "utf8" })) {',
    '    if (!file.endsWith(".css")) continue;',
    '    const sheet = path.join(root, file);',
    `    writeFileSync(sheet, ${JSON.stringify(STATEMENT)} + readFileSync(sheet, "utf8"));`,
    '  }',
    '  return { stops: [], warnings: [] };',
    '};',
  ].join('\n'),
} as const

type StandIn = keyof typeof STAND_INS

/**
 * Links the app's `@navecss/prune` to a copy of this built package in which `standIn` is the whole
 * check: the hook's `layerOrderOf()`, which every caller of the check goes through, returns what
 * `standIn` returns, and the function it replaces is renamed and never called. The copy is inside
 * the app's scratch directory, below this package, so its dependencies resolve and it goes when
 * the app does.
 */
function replaceCheck(app: NextApp, standIn: StandIn): void {
  const copy = path.join(app.top, `prune-${standIn}`)
  mkdirSync(copy)
  for (const name of ['package.json', 'cjs', 'dist'])
    cpSync(path.join(PACKAGE_ROOT, name), path.join(copy, name), { recursive: true })
  const hook = path.join(copy, 'dist/hook.js')
  const parts = readFileSync(hook, 'utf8').split(CHECK_START)
  if (parts.length !== 2) throw new Error('dist/hook.js no longer defines layerOrderOf as expected')
  const body =
    'function layerOrderOf(dir, distDir) {\n  return standIn(dir, distDir);\n}\n' +
    'function checkedLayerOrderOf(dir, distDir, config, isAppRouterWithoutNave = false) {'
  writeFileSync(hook, `${STAND_INS[standIn]}\n${parts.join(body)}`)
  app.delete('node_modules/@navecss/prune')
  symlinkSync(copy, path.join(app.dir, 'node_modules/@navecss/prune'), 'dir')
}

/**
 * What a build wrote for a browser, by file: everything under `static`, and the prerendered pages
 * of both server directories, `server/app` and `server/pages` (their HTML, the status and headers
 * served with them in `.meta`, and the payload a client navigation loads). Files under `public/`,
 * of which the fixtures have none, and header manifests such as `routes-manifest.json` are not
 * compared.
 */
type Output = ReadonlyMap<string, string>

function outputOf(app: NextApp): Output {
  const root = path.join(app.dir, '.next')
  const filesIn = (directory: string): string[] =>
    readdirSync(path.join(root, directory), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)))
  const pages = [...filesIn('server/app'), ...filesIn('server/pages')].filter((file) =>
    /\.(?:html|meta|rsc)$/u.test(file),
  )
  return new Map(
    [...filesIn('static'), ...pages].map((file) => [
      file,
      readFileSync(path.join(root, file), 'latin1'),
    ]),
  )
}

/**
 * The files that one build has and the other lacks, or that differ between the two.
 */
function differing(one: Output, other: Output): string[] {
  return [...new Set([...one.keys(), ...other.keys()])]
    .filter((file) => one.get(file) !== other.get(file))
    .toSorted((a, b) => a.localeCompare(b))
}

/**
 * The files of a build that hold `text`.
 */
function holding(output: Output, text: string): string[] {
  return [...output].filter(([, content]) => content.includes(text)).map(([file]) => file)
}

/**
 * Builds the app from an empty build directory, which must pass and print nothing about the layer
 * order, and returns what it wrote. Every build of a pair is of one app, because a bundler names
 * its files after paths too.
 */
async function build(app: NextApp, cell: Cell): Promise<Output> {
  rmSync(path.join(app.dir, '.next'), { force: true, recursive: true })
  const run = await buildSplit(app, cell)
  expect(run.code, both(run)).toBe(0)
  expect(orderLines(`${run.stdout}\n${run.stderr}`)).toEqual([])
  return outputOf(app)
}

/**
 * Writes a fixture into a new app, hands the app to `use`, and removes it.
 */
async function inApp<T>(
  cell: Cell,
  fixture: Fixture,
  use: (app: NextApp) => Promise<T>,
): Promise<T> {
  const app = createUnorderedApp(CONFIG, { nextRoot: await nextRootOf(cell) })
  try {
    writeFixture(app, fixture)
    return await use(app)
  } finally {
    await app.remove()
  }
}

/**
 * Builds a fixture with the check, then with a stand-in for it.
 */
function buildsOf(
  cell: Cell,
  fixture: Fixture,
  standIn: StandIn,
): Promise<{ readonly real: Output; readonly replaced: Output }> {
  return inApp(cell, fixture, async (app) => {
    const real = await build(app, cell)
    replaceCheck(app, standIn)
    return { real, replaced: await build(app, cell) }
  })
}

/**
 * A page whose client component calls the reader, so the reader's code is sent to the browser.
 */
const READER_PAGE = {
  'app/probe.jsx': [
    "'use client'",
    "import { replayLayerOrder } from '@navecss/core/collect'",
    '',
    'export function Probe() {',
    '  return <button onClick={() => console.log(replayLayerOrder([]))}>x</button>',
    '}',
    '',
  ].join('\n'),
  'app/page.jsx': [
    "import { Probe } from './probe.jsx'",
    '',
    'export default function Page() {',
    '  return <Probe />',
    '}',
    '',
  ].join('\n'),
}

describe('AC-layer-order-guard-08 and AC-layer-order-guard-26: the texts the rows below look for', () => {
  it.each(Object.entries(CHECK_TEXTS))(
    'AC-layer-order-guard-08 and AC-layer-order-guard-26: guard: %j is in the built package it comes from',
    (text, root) => {
      const dist = path.join(root, 'dist')
      // Core's `vite.js` holds `cannot-tell` for its own use, so it would keep this row green
      // after the reader, which the rows below are about, had lost the text.
      const built = readdirSync(dist, { recursive: true, encoding: 'utf8' })
        .filter((file) => file.endsWith('.js') && file !== 'vite.js')
        .map((file) => readFileSync(path.join(dist, file), 'utf8'))

      expect(built.some((content) => content.includes(text))).toBe(true)
    },
  )
})

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-guard-08 and AC-layer-order-guard-26: the check adds nothing to what next build writes for a browser${suffix}`,
  () => {
    for (const cell of cells()) {
      it.each(PASSING)(
        `AC-layer-order-guard-08 and AC-layer-order-guard-26: ${cell.name}: %s: every stylesheet, script and page is byte-identical to a build without the check, and none holds a text of the check`,
        async (fixture) => {
          const { real, replaced } = await buildsOf(cell, fixture, 'none')

          expect(real.keys().toArray()).toEqual(
            expect.arrayContaining([
              'server/app/index.html',
              'server/app/index.meta',
              'server/pages/404.html',
            ]),
          )
          expect(differing(real, replaced)).toEqual([])
          for (const text of Object.keys(CHECK_TEXTS)) expect(holding(real, text), text).toEqual([])
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-guard-26: ${cell.name}: control: a withNave() that writes the order statement into the stylesheets changes good's`,
        async () => {
          const { real, replaced } = await buildsOf(cell, 'good', 'injecting')
          const sheets = real
            .keys()
            .filter((file) => file.endsWith('.css'))
            .toArray()

          expect(sheets).not.toEqual([])
          expect(differing(real, replaced)).toEqual(sheets.toSorted((a, b) => a.localeCompare(b)))
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-guard-08: ${cell.name}: control: a page that calls replayLayerOrder has the reader's text in a script`,
        async () => {
          const output = await inApp(cell, 'good', (app) => {
            app.write(READER_PAGE)
            return build(app, cell)
          })
          const scripts = holding(output, 'cannot-tell').filter((file) => file.endsWith('.js'))

          expect(scripts).not.toEqual([])
        },
        TIMEOUT,
      )
    }
  },
)
