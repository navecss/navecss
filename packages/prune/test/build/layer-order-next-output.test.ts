/**
 * The layer order check of `withNave()` reads a finished build and adds nothing to it, on real
 * `next build` runs on the cells of `next-cells.ts`: every fixture the check passes builds to the
 * same browser files and the same HTML with the check and with a copy of this package whose check
 * does nothing, and no browser file holds a text only the check has. The control is a copy whose
 * check writes the order statement into the stylesheets, which the same comparison sees.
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
import { CORE_ROOT, createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { PACKAGE_ROOT } from '../helpers/next-process.ts'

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

const CHECK_IMPORT = 'import { checkLayerOrder, nextVersion } from "./layer-order.js";'

/**
 * What stands in for the check in a copy of this package, given the project and build directories:
 * `none` does nothing, `injecting` writes the order statement at the top of every stylesheet.
 */
const STAND_INS = {
  none: 'const checkLayerOrder = () => ({ stops: [], warnings: [] });',
  injecting: [
    'import { readdirSync, readFileSync, writeFileSync } from "node:fs";',
    'const checkLayerOrder = (dir, distDir) => {',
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
 * Links the app's `@navecss/prune` to a copy of this built package whose check is `standIn`. The
 * copy is inside the app's scratch directory, below this package, so its dependencies resolve and
 * it goes when the app does.
 */
function replaceCheck(app: NextApp, standIn: StandIn): void {
  const copy = path.join(app.top, `prune-${standIn}`)
  mkdirSync(copy)
  for (const name of ['package.json', 'cjs', 'dist'])
    cpSync(path.join(PACKAGE_ROOT, name), path.join(copy, name), { recursive: true })
  const hook = path.join(copy, 'dist/hook.js')
  const parts = readFileSync(hook, 'utf8').split(CHECK_IMPORT)
  if (parts.length !== 2) throw new Error('dist/hook.js no longer imports the check as expected')
  const replacement = `import { nextVersion } from "./layer-order.js";\n${STAND_INS[standIn]}`
  writeFileSync(hook, parts.join(replacement))
  app.delete('node_modules/@navecss/prune')
  symlinkSync(copy, path.join(app.dir, 'node_modules/@navecss/prune'), 'dir')
}

/**
 * What a build wrote for a browser, by file: everything under `static`, and the prerendered pages
 * (their HTML and the payload a client navigation loads).
 */
type Output = ReadonlyMap<string, string>

function outputOf(app: NextApp): Output {
  const root = path.join(app.dir, '.next')
  const filesIn = (directory: string): string[] =>
    readdirSync(path.join(root, directory), { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)))
  const pages = filesIn('server/app').filter((file) => /\.(?:html|rsc)$/u.test(file))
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
 * Builds a fixture with the check, then with a stand-in for it.
 */
async function buildsOf(
  cell: Cell,
  fixture: Fixture,
  standIn: StandIn,
): Promise<{ readonly real: Output; readonly replaced: Output }> {
  const app = createNextApp(CONFIG, { nextRoot: await nextRootOf(cell) })
  try {
    writeFixture(app, fixture)
    const real = await build(app, cell)
    replaceCheck(app, standIn)
    return { real, replaced: await build(app, cell) }
  } finally {
    await app.remove()
  }
}

describe('AC-layer-order-guard-26: the texts the rows below look for', () => {
  it.each(Object.entries(CHECK_TEXTS))(
    'AC-layer-order-guard-26: guard: %j is in the built package it comes from',
    (text, root) => {
      const dist = path.join(root, 'dist')
      const built = readdirSync(dist, { recursive: true, encoding: 'utf8' })
        .filter((file) => file.endsWith('.js'))
        .map((file) => readFileSync(path.join(dist, file), 'utf8'))

      expect(built.some((content) => content.includes(text))).toBe(true)
    },
  )
})

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-guard-26: the check adds nothing to what next build writes for a browser${suffix}`,
  () => {
    for (const cell of cells()) {
      it.each(PASSING)(
        `AC-layer-order-guard-26: ${cell.name}: %s: every stylesheet, script and page is byte-identical to a build without the check, and none holds a text of the check`,
        async (fixture) => {
          const { real, replaced } = await buildsOf(cell, fixture, 'none')

          expect(real.keys().toArray()).toContain('server/app/index.html')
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
    }
  },
)
