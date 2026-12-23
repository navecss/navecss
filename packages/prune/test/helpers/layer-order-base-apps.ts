/**
 * The real apps that judging a stylesheet outside a route's layouts and page changes nothing for,
 * and what a `next build` of each prints about the layer order: the list the committed records in
 * `fixtures/layer-order-base.json` are of, beside the synthetic builds of
 * `layer-order-base-builds.ts`. Not a test file and registers no tests. It reaches no browser.
 */
import type { ExternalFixture } from './layer-order-next-apps-external.ts'
import type { Fixture } from './layer-order-next-apps.ts'
import type { Split } from './layer-order-strict-next.ts'
import type { NextApp } from './next-app.ts'
import type { Cell } from './next-cells.ts'

import { externalFiles } from './layer-order-next-apps-external.ts'
import { writeFixture } from './layer-order-next-apps.ts'
import { writeSomeLayers } from './layer-order-strict-apps.ts'
import { both, buildSplit, configOf, INLINE_CSS, orderLines } from './layer-order-strict-next.ts'
import { writeMixed, writePagesOnly } from './layer-order-strict-pages-apps.ts'
import { isStopBuild } from './next-stop.ts'

/**
 * One app: its files, and the config `withNave()` wraps when it is not empty.
 */
export interface BaseApp {
  readonly inner?: string
  readonly write: (app: NextApp, externalUrl: string) => void
}

/**
 * The app in order with a root `error`, `loading` and `not-found` that import no stylesheet.
 */
function writeBareBoundaries(app: NextApp): void {
  writeFixture(app, 'good')
  app.write({
    'app/error.jsx':
      "'use client'\n\nexport default function Failed() {\n  return <p>error</p>\n}\n",
    'app/loading.jsx': 'export default function Loading() {\n  return <p>loading</p>\n}\n',
    'app/not-found.jsx': 'export default function Missing() {\n  return <p>missing</p>\n}\n',
  })
}

const fixtureApp = (fixture: Fixture): [string, BaseApp] => [
  fixture,
  { write: (app) => writeFixture(app, fixture) },
]

const externalApp = (fixture: ExternalFixture): BaseApp => ({
  write: (app, url) => app.write(externalFiles(fixture, url)),
})

export const BASE_APPS: Readonly<Record<string, BaseApp>> = {
  ...Object.fromEntries(
    (
      [
        'good',
        'jsfirst',
        'tokensfirst',
        'coreonly',
        'pagecss',
        'nested',
        'other',
        'bad',
        'group',
      ] as const
    ).map((fixture) => fixtureApp(fixture)),
  ),
  'boundaries with no CSS': { write: writeBareBoundaries },
  'bad under experimental.inlineCss': {
    inner: INLINE_CSS,
    write: (app) => writeFixture(app, 'bad'),
  },
  'the Pages Router loads Nave’s CSS and the App Router none': { write: writeMixed },
  'the Pages Router alone': { write: writePagesOnly },
  'an external stylesheet ahead of the layers': externalApp('import-first'),
  'a route that registers some layers': { write: (app) => writeSomeLayers(app) },
}

/**
 * What a build printed about the layer order, line by line on each stream, and its exit status.
 */
export interface AppRecord {
  readonly exit: number
  readonly stderr: readonly string[]
  readonly stdout: readonly string[]
}

/**
 * The layer order lines of a stream, with the names the bundler gave the stylesheets and the port
 * of the external one left out.
 */
function portableLines(stream: string): string[] {
  return orderLines(stream).map((line) =>
    line
      .replaceAll(/static\/[\w./~-]+\.css/gu, '<sheet>')
      .replaceAll(/http:\/\/127\.0\.0\.1:\d+/gu, '<external>'),
  )
}

/**
 * The record of a build, which passed or was stopped by Nave. On the cell where a stopped build can end by a signal, that end counts as
 * the exit status 1 it stands for.
 */
function appRecordOf(run: Split, cell: Cell): AppRecord {
  const output = `${run.stdout}\n${run.stderr}`
  const isStopped = isStopBuild({ code: run.code, output, signal: run.signal }, cell)
  // A build that failed for another reason says nothing about the layer order.
  if (!isStopped && run.code !== 0) throw new Error(both(run))
  const exit = isStopped ? 1 : 0
  return { exit, stderr: portableLines(run.stderr), stdout: portableLines(run.stdout) }
}

/**
 * Where a record's build runs: the cell, the option's value, the address of the external
 * stylesheet, and what makes an empty Next.js app with a config, so the script that records the
 * base can build with the base's own.
 */
export interface AppBuild {
  readonly cell: Cell
  readonly create: (config: string) => NextApp
  readonly externalUrl: string
  readonly value: 'default' | 'opt-in'
}

/**
 * Builds the app and returns its record.
 */
export async function recordOfApp(app: BaseApp, build: AppBuild): Promise<AppRecord> {
  const { cell, create, externalUrl, value } = build
  const made = create(configOf(value === 'default' ? 'absent' : value, app.inner))
  try {
    app.write(made, externalUrl)
    return appRecordOf(await buildSplit(made, cell), cell)
  } finally {
    await made.remove()
  }
}
