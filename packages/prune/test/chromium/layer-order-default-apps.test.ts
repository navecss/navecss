/**
 * The apps the rule for a stylesheet outside the layouts and page was settled on, on real
 * `next build` runs read in Chromium: AC-layer-order-default-24 (files above the root layout, a
 * layout that registers only a parent's name, a failure file beside an inversion) and
 * AC-layer-order-default-04 (a stylesheet a root `template` shares with a nested page). Each app is
 * built under the default, and the check is read on that build under both values.
 */
import { describe, expect, it } from 'vitest'

import type { Order } from '../helpers/layer-order-placed-served.ts'

import { nextOtherEntryStop } from '../../src/layer-order-stops.ts'
import { nextOtherEntry } from '../../src/layer-order-texts.ts'
import { HAS_CHROMIUM } from '../helpers/chromium.ts'
import {
  entryFiles,
  invertedRoutes,
  LAYERS_IMPORT,
  nestedLayout,
  pageIn,
  rootLayout,
  sheetImport,
  withGuarded,
} from '../helpers/layer-order-placed-apps.ts'
import { plainReading, servedReading } from '../helpers/layer-order-placed-served.ts'
import { both, orderLines, textLines } from '../helpers/layer-order-strict-next.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells } from '../helpers/next-cells.ts'

const TIMEOUT = 900_000
const SKIP = SKIP_REASON ?? (HAS_CHROMIUM ? undefined : 'Chromium is not installed')
const suffix = SKIP === undefined ? '' : ` (skipped: ${SKIP})`

const CONSUMER_SHEET = '@layer components.consumer {\n  .own {\n    color: red;\n  }\n}\n'

type Files = Record<string, string>

/**
 * A root layout in the directory `at` that imports `imports`, given as files of the app, and its
 * page.
 */
function rootAt(at: string, imports: readonly string[]): Files {
  return {
    [`${at}/layout.jsx`]: rootLayout(imports.map((file) => sheetImport(at, file))),
    [`${at}/page.jsx`]: pageIn(at),
  }
}

/**
 * A file at the app's root that imports `app/setup.css`: a `template`, or a boundary, which
 * replaces the document when it is `global-error`.
 */
function rootFile(name: 'error' | 'global-error' | 'template', sheet = 'app/setup.css'): Files {
  const body = {
    error: '<p>error</p>',
    'global-error': '<html lang="en"><body><p>error</p></body></html>',
    template: '<div>{children}</div>',
  }[name]
  return {
    [`app/${name}.jsx`]: [
      ...(name === 'template' ? [] : ["'use client'"]),
      sheetImport('app', sheet),
      '',
      `export default function Root(${name === 'template' ? '{ children }' : ''}) {`,
      `  return ${body}`,
      '}',
      '',
    ].join('\n'),
  }
}

const SHOP = rootAt('app/(shop)', ['app/setup.css'])
const OPENED = { 'app/own.css': `${LAYERS_IMPORT}${CONSUMER_SHEET}` }
const NOT_OPENED = { 'app/own.css': CONSUMER_SHEET }

const NESTED: Files = {
  ...rootAt('app/(shop)', []),
  'app/own.css': CONSUMER_SHEET,
  'app/(shop)/n/layout.jsx': nestedLayout(
    ['app/own.css', 'app/setup.css'].map((file) => sheetImport('app/(shop)/n', file)),
  ),
  'app/(shop)/n/page.jsx': pageIn('app/(shop)/n'),
}

const TEMPLATE_ENTRY = {
  directory: 'app',
  kind: 'template (server)',
  style: 'plain',
  layer: 'components.consumer',
} as const

/**
 * A page that imports the root template's own stylesheet, below a layout that brings Nave's.
 */
function sharedApp(rootImports: readonly string[]): Files {
  return {
    ...entryFiles(TEMPLATE_ENTRY),
    'app/layout.jsx': rootLayout(rootImports.map((file) => sheetImport('app', file))),
    'app/page.jsx': pageIn('app'),
    'app/n/layout.jsx': nestedLayout([sheetImport('app/n', 'app/setup.css')]),
    'app/n/page.jsx': pageIn('app/n', [sheetImport('app/n', 'app/template.css')]),
  }
}

interface Row {
  readonly name: string
  readonly files: Files
  /**
   * What the check says: nothing, the routes it stops on, or what it lists under the entry's reason.
   */
  readonly says:
    'nothing' | { readonly listed: readonly string[] } | { readonly stops: readonly string[] }
  /**
   * What Chromium reads, by the address of each route.
   */
  readonly orders: Readonly<Record<string, Order>>
}

const APPS: readonly Row[] = [
  {
    name: 'i: app/error imports the stylesheet the root layout below it opens with',
    files: { ...SHOP, ...rootFile('error') },
    says: 'nothing',
    orders: { '/': 'holds' },
  },
  {
    name: 'i: app/global-error imports it',
    files: { ...SHOP, ...rootFile('global-error') },
    says: 'nothing',
    orders: { '/': 'holds' },
  },
  {
    name: 'ii: app/error has its own stylesheet, opened with the layers',
    files: { ...SHOP, ...OPENED, ...rootFile('error', 'app/own.css') },
    says: 'nothing',
    orders: { '/': 'holds' },
  },
  {
    name: 'ii: app/template has its own stylesheet, opened with the layers',
    files: { ...SHOP, ...OPENED, ...rootFile('template', 'app/own.css') },
    says: 'nothing',
    orders: { '/': 'holds' },
  },
  {
    name: 'iii: app/error has that stylesheet, not opened (listed though it holds: a residual)',
    files: { ...SHOP, ...NOT_OPENED, ...rootFile('error', 'app/own.css') },
    says: { listed: ['/ (app/error)'] },
    orders: { '/': 'holds' },
  },
  {
    name: 'iii: app/template has that stylesheet, not opened',
    files: { ...SHOP, ...NOT_OPENED, ...rootFile('template', 'app/own.css') },
    says: { listed: ['/ (app/template)'] },
    orders: { '/': 'inverted' },
  },
  {
    name: 'iv: app/template brings Nave’s stylesheet above a root layout with none and an inverted nested one',
    files: { ...NESTED, ...rootFile('template') },
    says: { listed: ['/n (app/template)'] },
    orders: { '/n': 'holds' },
  },
  {
    name: 'iv, control: the same app without the template',
    files: NESTED,
    says: { stops: ['/n'] },
    orders: { '/n': 'inverted' },
  },
  {
    name: 'v: app/layout registers only @layer components, and app/template brings Nave’s stylesheet',
    files: {
      ...rootAt('app', ['app/bare.css']),
      'app/bare.css': '@layer components {\n  .bare {\n    color: red;\n  }\n}\n',
      ...rootFile('template'),
    },
    says: { listed: ['/ (app/template)'] },
    orders: { '/': 'inverted' },
  },
  {
    name: 'vi: app/[lang]/layout is inverted, and app/global-error imports the stylesheet it imports',
    files: {
      ...rootAt('app/[lang]', ['app/own.css', 'app/setup.css']),
      ...NOT_OPENED,
      ...rootFile('global-error'),
    },
    says: { stops: ['/[lang]'] },
    orders: { '/en': 'inverted' },
  },
  {
    name: 'vi: app/(shop)/layout is inverted, and app/error imports the stylesheet it imports',
    files: {
      ...rootAt('app/(shop)', ['app/own.css', 'app/setup.css']),
      ...NOT_OPENED,
      ...rootFile('error'),
    },
    says: { stops: ['/'] },
    orders: { '/': 'inverted' },
  },
  {
    name: 'vii: app/layout and a Server Component app/template import the same stylesheet',
    files: { ...rootAt('app', ['app/setup.css']), ...rootFile('template') },
    says: 'nothing',
    orders: { '/': 'holds' },
  },
]

const SHARED: readonly Row[] = [
  {
    name: '(i) the root layout brings no Nave stylesheet: the template’s stylesheet stays the template’s, though /n’s page imports it too',
    files: sharedApp([]),
    says: { listed: ['/n (app/template)', '/ (app/template)'] },
    orders: { '/n': 'inverted' },
  },
  {
    name: '(ii) the root layout imports Nave’s stylesheet and then the shared one',
    files: sharedApp(['app/setup.css', 'app/template.css']),
    says: 'nothing',
    orders: { '/n': 'holds' },
  },
]

/**
 * What the build printed, and what the check says of it under each value, against the row.
 */
async function expectRow(cell: ReturnType<typeof cells>[number], row: Row): Promise<void> {
  const { files, orders, says } = row
  const routes = Object.keys(orders)
  const isStopped = says !== 'nothing' && 'stops' in says
  await withGuarded(cell, files, 'absent', async ({ run, said }, app) => {
    if (says === 'nothing') {
      expect(run.code, both(run)).toBe(0)
      expect([...orderLines(run.stdout), ...orderLines(run.stderr)], both(run)).toEqual([])
      expect(said.error).toEqual({ stops: [], warnings: [] })
    } else if ('stops' in says) {
      expect(run.code, both(run)).not.toBe(0)
      expect(invertedRoutes(run.stderr), both(run)).toEqual(says.stops)
      expect(textLines(run.stderr), both(run)).toHaveLength(says.stops.length)
      expect(said.error).toEqual(said.warn)
      expect(invertedRoutes(said.error.stops.join('\n'))).toEqual(says.stops)
    } else {
      expect(run.code, both(run)).toBe(0)
      const lines = textLines(run.stderr).filter((line) => !line.includes("holds Nave's atoms"))
      expect(lines, both(run)).toHaveLength(1)
      expect(lines[0]).toContain(nextOtherEntry(says.listed))
      expect(said.error.stops).toContain(nextOtherEntryStop(says.listed))
    }
    if (isStopped) return
    const served = await servedReading(app, routes)
    expect(served.orders).toEqual(orders)
  })
  if (!isStopped) return
  const served = await plainReading(cell, files, routes)
  expect(served.orders).toEqual(orders)
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-default-24: the apps the rule was settled on${suffix}`,
  () => {
    for (const cell of cells()) {
      for (const row of APPS) {
        it(
          `AC-layer-order-default-24: ${cell.name}: ${row.name}`,
          async () => {
            expect.hasAssertions()
            await expectRow(cell, row)
          },
          TIMEOUT,
        )
      }
    }
  },
)

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-default-04: a stylesheet a root template shares with a nested page${suffix}`,
  () => {
    for (const cell of cells()) {
      for (const row of SHARED) {
        it(
          `AC-layer-order-default-04: ${cell.name}: ${row.name}`,
          async () => {
            expect.hasAssertions()
            await expectRow(cell, row)
          },
          TIMEOUT,
        )
      }
    }
  },
)
