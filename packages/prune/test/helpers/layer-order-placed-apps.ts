/**
 * The App Router apps the real-build rows of a stylesheet outside a route's layouts and page
 * build: the files of a template, a boundary or a slot that imports a stylesheet, a page that can
 * show each of them, the root layouts around them, and a build under `withNave()` with what it
 * printed. A template, a boundary or a slot is called an entry here. Not a test file and registers
 * no tests. It reaches no browser.
 */
import path from 'node:path'

import type { LayerOrderCheck } from '../../src/layer-order.ts'
import type { Shape, Split } from './layer-order-strict-next.ts'
import type { NextApp } from './next-app.ts'
import type { Cell } from './next-cells.ts'
import type { AppFiles } from './symlinks.ts'

import { checkLayerOrder } from '../../src/layer-order.ts'
import { PROBE_CSS, SETUP_CSS } from './layer-order-next-apps.ts'
import { CX } from './layer-order-probes.ts'
import { buildSplit, configOf } from './layer-order-strict-next.ts'
import { nextRootOf } from './next-cells.ts'
import { writeWithLinks } from './symlinks.ts'
import { createUnorderedApp } from './unordered-app.ts'

export type EntryKind =
  'error' | 'loading' | 'not-found' | 'slot' | 'template (client)' | 'template (server)'
export type Style = 'module' | 'plain'

export const ENTRY_KINDS: readonly EntryKind[] = [
  'template (server)',
  'template (client)',
  'error',
  'loading',
  'not-found',
  'slot',
]
export const STYLES: readonly Style[] = ['plain', 'module']

export const LAYERS_FIRST = "import '@navecss/core/layers'"
export const LAYERS_IMPORT = "@import url('@navecss/core/layers');\n"

/**
 * The colour an entry's class declares, which nothing else on a page has.
 */
export const DECLARED = 'rgb(1, 2, 3)'

/**
 * An entry that imports one stylesheet.
 */
export interface EntrySpec {
  /**
   * The directory of the segment it belongs to, such as `app/shop`.
   */
  readonly directory: string
  readonly kind: EntryKind
  readonly style: Style
  /**
   * The stylesheet's layer, or none for a plain rule.
   */
  readonly layer?: string
  /**
   * What the stylesheet opens with, such as an `@import`.
   */
  readonly opening?: string
  /**
   * For a slot: the files of it that import the stylesheet, by their paths below it. Its `page` when
   * omitted.
   */
  readonly slotFiles?: readonly string[]
}

const FILE_NAMES: Readonly<Record<Exclude<EntryKind, 'slot'>, string>> = {
  error: 'error',
  loading: 'loading',
  'not-found': 'not-found',
  'template (client)': 'template',
  'template (server)': 'template',
}

/**
 * The entries of `spec` as the check names them, one for each file of a slot.
 */
export function entryNames({ directory, kind, slotFiles = ['page'] }: EntrySpec): string[] {
  if (kind !== 'slot') return [`${directory}/${FILE_NAMES[kind]}`]
  return slotFiles.map((file) => `${directory}/@side/${file}`)
}

/**
 * The stylesheet of an entry: a class in its layer, after what the stylesheet opens with.
 */
function sheetOf({ layer, opening = '' }: EntrySpec, name: string): string {
  const rule = `.${name} {\n  color: ${DECLARED};\n}\n`
  return `${opening}${layer === undefined ? rule : `@layer ${layer} {\n${rule}}\n`}`
}

/**
 * The component of an entry: an element in the class `name` of the stylesheet `sheet` beside it.
 */
function componentOf({ kind, style }: EntrySpec, name: string, sheet: string): string {
  const isTemplate = kind.startsWith('template')
  const isClient = kind === 'error' || kind === 'template (client)'
  const shown = `<div id="entry" className=${style === 'module' ? '{styles.shown}' : `"${name}"`}>`
  return [
    ...(isClient ? ["'use client'"] : []),
    style === 'module' ? `import styles from './${sheet}'` : `import './${sheet}'`,
    '',
    `export default function Entry(${isTemplate ? '{ children }' : ''}) {`,
    `  return ${shown}${isTemplate ? '{children}' : 'shown'}</div>`,
    '}',
    '',
  ].join('\n')
}

/**
 * The files of an entry: the entry itself, showing an element with the id `entry` in a class of the
 * stylesheet it imports, and the stylesheet beside it.
 */
export function entryFiles(spec: EntrySpec): Record<string, string> {
  const { directory, kind, style } = spec
  // A plain stylesheet's class is global, so each has its own.
  const name = style === 'module' ? 'shown' : `shown-${directory.replaceAll(/\W+/gu, '-')}`
  const files: Record<string, string> = {}
  for (const entry of entryNames(spec)) {
    const base = path.posix.basename(entry)
    const sheet = style === 'module' ? `${base}.module.css` : `${base}.css`
    files[path.posix.join(path.posix.dirname(entry), sheet)] = sheetOf(spec, name)
    files[`${entry}.jsx`] = componentOf(spec, name, sheet)
  }
  if (kind === 'slot') {
    files[`${directory}/@side/default.jsx`] ??=
      'export default function Default() {\n  return null\n}\n'
  }
  return files
}

/**
 * The import of `target`, a file of the app, from a file in `directory`.
 */
function importFrom(directory: string, target: string): string {
  const relative = path.posix.relative(directory, target)
  return relative.startsWith('.') ? relative : `./${relative}`
}

/**
 * What every app holds: Nave's stylesheets, one stylesheet that registers `overrides` and
 * `components.consumer`, the probes, and the buttons that make the page fail, find nothing or wait.
 */
export const SHARED_FILES: Readonly<Record<string, string>> = {
  'app/setup.css': SETUP_CSS,
  'app/early.css': PROBE_CSS,
  'app/probes.jsx': `${CX}\n\nexport function Probes() {\n  return (\n    <header>\n      <div id="probe-o" className={cx('hidden')} />\n      <div id="probe-c" className={cx('hidden')} />\n    </header>\n  )\n}\n`,
  'app/trigger.jsx': [
    "'use client'",
    "import { notFound } from 'next/navigation'",
    "import { use, useState } from 'react'",
    '',
    'const never = new Promise(() => {})',
    '',
    'export function Trigger() {',
    '  const [shown, show] = useState()',
    "  if (shown === 'error') throw new Error('shown')",
    "  if (shown === 'not-found') notFound()",
    "  if (shown === 'loading') use(never)",
    "  return ['error', 'not-found', 'loading'].map((name) => (",
    '    <button key={name} id={`show-${name}`} onClick={() => show(name)}>',
    '      {name}',
    '    </button>',
    '  ))',
    '}',
    '',
  ].join('\n'),
}

/**
 * A page in `directory` that imports `imports` first and shows the probes and the buttons.
 */
export function pageIn(directory: string, imports: readonly string[] = []): string {
  return [
    ...imports,
    `import { Probes } from '${importFrom(directory, 'app/probes')}'`,
    `import { Trigger } from '${importFrom(directory, 'app/trigger')}'`,
    '',
    'export default function Page() {',
    '  return (',
    '    <main>',
    '      <Probes />',
    '      <Trigger />',
    '    </main>',
    '  )',
    '}',
    '',
  ].join('\n')
}

/**
 * The import of a stylesheet of the app from a file in `directory`.
 */
export function sheetImport(directory: string, target: string): string {
  return `import '${importFrom(directory, target)}'`
}

/**
 * What a page that brings Nave's CSS itself imports, Nave's layers first.
 */
export function naveImports(directory: string): string[] {
  return [LAYERS_FIRST, sheetImport(directory, 'app/setup.css')]
}

/**
 * A root layout with `imports`, which shows the slot `side` when it has one.
 */
export function rootLayout(imports: readonly string[] = [], hasSlot = false): string {
  return [
    ...imports,
    '',
    `export default function RootLayout({ children${hasSlot ? ', side' : ''} }) {`,
    '  return (',
    '    <html lang="en">',
    `      <body>${hasSlot ? '{side}{children}' : '{children}'}</body>`,
    '    </html>',
    '  )',
    '}',
    '',
  ].join('\n')
}

/**
 * A nested layout with `imports`, which shows the slot `side` when it has one.
 */
export function nestedLayout(imports: readonly string[] = [], hasSlot = false): string {
  return [
    ...imports,
    '',
    `export default function Layout({ children${hasSlot ? ', side' : ''} }) {`,
    `  return <section>${hasSlot ? '{side}{children}' : '{children}'}</section>`,
    '}',
    '',
  ].join('\n')
}

/**
 * Writes an app of `files` and what every app holds, and nothing of the layout and page an app
 * starts with but what `files` writes again.
 */
export function writeApp(app: NextApp, files: AppFiles): void {
  for (const file of ['app/layout.jsx', 'app/page.jsx', 'app/globals.css']) app.delete(file)
  writeWithLinks(app, { ...SHARED_FILES, ...files })
}

/**
 * A build under `withNave()`, and what the check says of the same build under each value of
 * `uncheckedLayerOrder`.
 */
export interface GuardedApp {
  readonly run: Split
  readonly said: { readonly error: LayerOrderCheck; readonly warn: LayerOrderCheck }
}

/**
 * Builds the app under `withNave()` with the option in the given shape, from an empty build
 * directory, runs `then` while the app is there, and removes it.
 */
export async function withGuarded<Result>(
  cell: Cell,
  files: AppFiles,
  shape: Shape,
  then: (built: GuardedApp, app: NextApp) => Promise<Result>,
): Promise<Result> {
  const app = createUnorderedApp(configOf(shape), { nextRoot: await nextRootOf(cell) })
  try {
    writeApp(app, files)
    const run = await buildSplit(app, cell)
    const said = {
      error: checkLayerOrder(app.dir, '.next', 'error'),
      warn: checkLayerOrder(app.dir, '.next', 'warn'),
    }
    return await then({ run, said }, app)
  } finally {
    await app.remove()
  }
}

/**
 * The routes the inversion texts of a build name, sorted.
 */
export function invertedRoutes(stream: string): string[] {
  return stream
    .matchAll(/the layers on route (\S+) are out of Nave's order/gu)
    .map((match) => match[1]!)
    .toArray()
    .toSorted((a, b) => a.localeCompare(b))
}

/**
 * The routes a text lists, as it lists them, each with what is beside it.
 */
export function listedIn(text: string): string[] {
  const list = /App Router routes?: (.*?)\. [A-Z]/u.exec(text)?.[1]
  return list === undefined ? [] : list.split(/, (?=\/)/u)
}
