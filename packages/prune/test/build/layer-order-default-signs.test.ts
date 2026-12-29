/**
 * What the layer order check says when it reads nothing from a page, on real `next build` runs of the
 * four cells: a build limited by `--debug-build-paths` to the Pages Router wrote no page's manifest,
 * which the check names with that flag as the likely cause, and no real build's stylesheet lists have
 * a shape the check does not read, in `app` and in `src/app`, until the keys of a page's file are
 * rewritten.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'

import type { NextApp } from '../helpers/next-app.ts'
import type { Bundler, Cell } from '../helpers/next-cells.ts'

import { readManifestFiles } from '../../src/layer-order-manifests.ts'
import { nextNoManifestStop } from '../../src/layer-order-stops.ts'
import { nextNoManifest } from '../../src/layer-order-texts.ts'
import { readManifestFile, writeManifestFile } from '../helpers/layer-order-manifest-files.ts'
import { CX } from '../helpers/layer-order-probes.ts'
import {
  both,
  buildSplit,
  configOf,
  linesHolding,
  runSplit,
  type Shape,
  type Split,
  stopCount,
  textLines,
  versionOf,
} from '../helpers/layer-order-strict-next.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { link } from '../helpers/symlinks.ts'
import { createUnorderedApp } from '../helpers/unordered-app.ts'
import { loadStrictVariant, removeStrictVariants } from '../layer-order-strict-synth-variant.ts'

const TIMEOUT = 900_000
const suffix = SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`

const SETUP_CSS = "@import url('@navecss/core/layers');\n@import url('@navecss/core');\n"
const PLAIN_PAGE = 'export default function Page() {\n  return <main />\n}\n'
const NAVE_PAGE = `${CX}\n\nexport default function Page() {\n  return <main className={cx('flex')} />\n}\n`

afterAll(removeStrictVariants)

/**
 * The manifest files of the project's own pages under the build directory, which Next.js names
 * `page_client-reference-manifest.js`; its own routes' directories start with `_`.
 */
function pageManifests(app: NextApp, distDir = '.next'): string[] {
  const server = path.join(app.dir, distDir, 'server/app')
  if (!existsSync(server)) return []
  return readdirSync(server, { recursive: true, encoding: 'utf8' })
    .filter((file) => path.basename(file) === 'page_client-reference-manifest.js')
    .filter((file) => !file.startsWith('_'))
    .map((file) => path.join(server, file))
    .toSorted((a, b) => a.localeCompare(b))
}

const linesOf = (run: Split): string[] => textLines(`${run.stdout}\n${run.stderr}`)

/**
 * The cells whose Next.js has no `--debug-build-paths`, by name. None: 16.2.0 and the newest both
 * take it, and a cell that starts to refuse it fails its row until it is named here.
 */
const REFUSING: ReadonlySet<string> = new Set()

/**
 * An app of both routers, each loading Nave's CSS.
 */
function writeBothRouters(app: NextApp): void {
  app.write({
    'pages/_app.jsx':
      "import '../app/globals.css'\n\nexport default function App({ Component, pageProps }) {\n  return <Component {...pageProps} />\n}\n",
    'pages/legacy.jsx': NAVE_PAGE,
  })
}

/**
 * Builds that app with the option in a shape and `args` added, and hands the run and the app to
 * `read` before the app is removed.
 */
async function builtWith(
  input: { readonly args: readonly string[]; readonly cell: Cell; readonly shape: Shape },
  read: (run: Split, app: NextApp) => void,
): Promise<void> {
  const { args, cell, shape } = input
  const app = createUnorderedApp(configOf(shape), { nextRoot: await nextRootOf(cell) })
  try {
    writeBothRouters(app)
    read(await runSplit(app, ['build', ...cell.flags, ...args]), app)
  } finally {
    await app.remove()
  }
}

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-default-15: a build limited to the Pages Router by --debug-build-paths is named with the flag as its cause${suffix}`,
  () => {
    for (const cell of cells()) {
      it.each(['default', 'opt-in'] as const)(
        `AC-layer-order-default-15: ${cell.name}: --debug-build-paths "pages/**", %s: no page's manifest is written, and the build says so once`,
        async (shape) => {
          const args = ['--debug-build-paths', 'pages/**']
          await builtWith({ args, cell, shape }, (run, app) => {
            const isRefused = /unknown option/iu.test(run.stderr)
            expect(isRefused, both(run)).toBe(REFUSING.has(cell.name))
            if (isRefused) return
            const version = versionOf(app)
            const text = shape === 'default' ? nextNoManifest(version) : nextNoManifestStop(version)

            expect(pageManifests(app)).toEqual([])
            expect(run.code === 0, both(run)).toBe(shape === 'default')
            expect(linesOf(run), both(run)).toHaveLength(1)
            expect(linesHolding(run.stderr, text), both(run)).toBe(1)
            expect(stopCount(run.stderr), both(run)).toBe(shape === 'default' ? undefined : 1)
          })
        },
        TIMEOUT,
      )

      it.each(['default', 'opt-in'] as const)(
        `AC-layer-order-default-15: ${cell.name}: control, the same app without the flag, %s: exits 0 and prints nothing from the check`,
        async (shape) => {
          await builtWith({ args: [], cell, shape }, (run, app) => {
            expect(run.code, both(run)).toBe(0)
            expect(pageManifests(app)).toHaveLength(1)
            expect(linesOf(run), both(run)).toEqual([])
          })
        },
        TIMEOUT,
      )
    }
  },
)

const ROOT_LAYOUT =
  'export default function RootLayout({ children }) {\n  return (\n    <html lang="en">\n      <body>{children}</body>\n    </html>\n  )\n}\n'

/**
 * Two root layouts in route groups, `(main)` with Nave's CSS and `(bare)` with none, and a
 * `global-error` over both, whose own stylesheet is listed for `/bare` too.
 */
const GROUPS: Readonly<Record<string, string>> = {
  '(main)/globals.css': SETUP_CSS,
  '(main)/layout.jsx': `import './globals.css'\n\n${ROOT_LAYOUT}`,
  '(main)/page.jsx': NAVE_PAGE,
  '(bare)/layout.jsx': ROOT_LAYOUT,
  '(bare)/bare/page.jsx': PLAIN_PAGE,
  'global-error.css': '.failed {\n  color: red;\n}\n',
  'global-error.jsx':
    '\'use client\'\n\nimport \'./global-error.css\'\n\nexport default function GlobalError() {\n  return (\n    <html lang="en">\n      <body className="failed">failed</body>\n    </html>\n  )\n}\n',
}

/**
 * The same without the `global-error`, so no entry of `/bare` has CSS. Turbopack then writes its
 * manifest with the empty lists of Next.js's own entries and no key of the project's, and webpack
 * still lists the stylesheet of the other root layout.
 */
const NO_GLOBAL_ERROR: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(GROUPS).filter(([file]) => !file.startsWith('global-error.')),
)

/**
 * `/panel`, whose only page is in a slot.
 */
const SLOT_ONLY: Readonly<Record<string, string>> = {
  '(main)/panel/layout.jsx':
    'export default function Layout({ children, side }) {\n  return <>{children}{side}</>\n}\n',
  '(main)/panel/default.jsx': 'export default function Default() {\n  return <p>default</p>\n}\n',
  '(main)/panel/@side/page.jsx': PLAIN_PAGE,
}

const EDGE: Readonly<Record<string, string>> = {
  '(main)/edge/page.jsx': `export const runtime = 'edge'\n\n${PLAIN_PAGE}`,
}

const LINKED_KINDS = { layout: 'LinkedLayout', page: 'LinkedPage', template: 'LinkedTemplate' }

/**
 * A file's place in the project, from its place in the App Router directory.
 */
function inDirectory(appDirectory: string, file: string): string {
  return path.posix.join(appDirectory, file)
}

/**
 * A page, a layout and a template, each a link to a file in `directory` that brings a stylesheet
 * and each on a route of its own. The page's stylesheet is the only one of its route.
 */
function linkedEntries(directory: string): {
  readonly files: Readonly<Record<string, string>>
  readonly links: Readonly<Record<string, string>>
} {
  const kinds = Object.entries(LINKED_KINDS)
  const real = kinds.flatMap(([kind, name]) => [
    [`${directory}/${kind}.css`, `.${kind} {\n  color: red;\n}\n`],
    [
      `${directory}/${kind}-file.jsx`,
      [
        `import './${kind}.css'`,
        '',
        `export default function ${name}({ children }) {`,
        '  return <div>{children}</div>',
        '}',
        '',
      ].join('\n'),
    ],
  ])
  return {
    files: {
      ...NO_GLOBAL_ERROR,
      ...(Object.fromEntries(real) as Record<string, string>),
      '(bare)/with-layout/page.jsx': PLAIN_PAGE,
      '(bare)/with-template/page.jsx': PLAIN_PAGE,
    },
    links: Object.fromEntries(
      kinds.map(([kind]) => [`(bare)/with-${kind}/${kind}.jsx`, `${directory}/${kind}-file.jsx`]),
    ),
  }
}

const NO_CSS: Readonly<Record<string, string>> = {
  'layout.jsx': ROOT_LAYOUT,
  'page.jsx': PLAIN_PAGE,
}

/**
 * The builds, each with the files of its App Router directory, how many pages it has and the bundlers
 * that list no stylesheet for one of them. Each app is `apps/web` below the directory Turbopack takes
 * as its root, as in a monorepo.
 */
const REAL_BUILDS: Readonly<
  Record<
    string,
    {
      readonly config?: string
      readonly distDir?: string
      readonly files: Readonly<Record<string, string>>
      /**
       * What each symbolic link leads to, both relative to the App Router directory as `files` are.
       */
      readonly links?: Readonly<Record<string, string>>
      readonly pages: number
      readonly unlistedBy?: readonly Bundler[]
    }
  >
> = {
  'a route group, a page with no CSS under a global-error with some, an edge page and a page only in a slot':
    {
      files: { ...GROUPS, ...SLOT_ONLY, ...EDGE },
      pages: 4,
    },
  'no CSS at all': { files: NO_CSS, pages: 1, unlistedBy: ['turbopack', 'webpack'] },
  "output: 'export', and a route with no CSS in any entry": {
    config: "{ output: 'export' }",
    files: NO_GLOBAL_ERROR,
    pages: 2,
    unlistedBy: ['turbopack'],
  },
  "output: 'standalone', a custom distDir and cacheComponents": {
    config: "{ output: 'standalone', distDir: 'built', cacheComponents: true }",
    distDir: 'built',
    files: { ...GROUPS, ...SLOT_ONLY },
    pages: 3,
  },
  'a page, a layout and a template that are each a link to a file outside the App Router directory':
    { ...linkedEntries('../linked'), pages: 5, unlistedBy: ['turbopack'] },
  'a page, a layout and a template that are each a link to a file in the App Router directory': {
    ...linkedEntries('_linked'),
    pages: 5,
    unlistedBy: ['turbopack'],
  },
}

/**
 * What is wrong with the lists of a page's manifest file, by the three shapes the check does not
 * read: not an object, a value that is not a list, and files listed under no key that spells the
 * App Router directory or a file one of the project's links leads to. `targets` are those files.
 */
function shapeProblems(
  file: string,
  appDirectory: string,
  targets: readonly string[] = [],
): string[] {
  const places = [`${appDirectory}/`, ...targets.map((target) => target.replace(/\.\w+$/u, ''))]
  return Object.entries(readManifestFile(file)).flatMap(([page, { entryCSSFiles: lists }]) => {
    if (typeof lists !== 'object' || lists === null || Array.isArray(lists)) {
      return [`${page}: entryCSSFiles is ${JSON.stringify(lists)}`]
    }
    const loose = Object.entries(lists).filter(([, list]) => !Array.isArray(list))
    if (loose.length > 0) return loose.map(([key]) => `${page}: ${key} has no list`)
    const isListing = Object.values(lists).some((list) => (list as unknown[]).length > 0)
    const isInApp = Object.keys(lists).some((key) =>
      places.some((place) => key.includes(`/apps/web/${place}`)),
    )
    return isListing && !isInApp
      ? [`${page}: no key in ${appDirectory}: ${Object.keys(lists).join(', ')}`]
      : []
  })
}

/**
 * Whether a page's manifest file lists a stylesheet under any key.
 */
const isListing = (file: string): boolean =>
  Object.values(readManifestFile(file)).some(({ entryCSSFiles: lists = {} }) =>
    Object.values(lists).some((list) => (list as unknown[]).length > 0),
  )

/**
 * The files the check reads no route from once a page's manifest file has every key of the project
 * rewritten to be relative to it, which neither bundler does. The file is put back.
 */
function unreadOnceRewritten(app: NextApp, distDir: string, file: string): readonly string[] {
  const original = readFileSync(file)
  const rewritten = Object.entries(readManifestFile(file)).map(([page, { entryCSSFiles = {} }]) => {
    const lists = Object.entries(entryCSSFiles).map(([key, list]) => [
      key.replace(/^.*\/apps\/web\//u, ''),
      list,
    ])
    return [page, { entryCSSFiles: Object.fromEntries(lists) as unknown }]
  })
  writeManifestFile(file, Object.fromEntries(rewritten) as Record<string, unknown>)
  try {
    return readManifestFiles(app.dir, distDir).unread
  } finally {
    writeFileSync(file, original)
  }
}

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-default-19: no real build is called unreadable${suffix}`,
  () => {
    for (const cell of cells()) {
      describe.each(['app', 'src/app'])(`${cell.name}, %s`, (appDirectory) => {
        it.each(Object.entries(REAL_BUILDS))(
          `AC-layer-order-default-19: %s: every page's manifest passes the three shape tests and none is named`,
          async (
            _name,
            { config, distDir = '.next', files, links = {}, pages, unlistedBy = [] },
          ) => {
            const app = createUnorderedApp(configOf('default', config), {
              nextRoot: await nextRootOf(cell),
            })
            try {
              app.delete('app')
              app.write(
                Object.fromEntries(
                  Object.entries(files).map(([file, text]) => [
                    inDirectory(appDirectory, file),
                    text,
                  ]),
                ),
              )
              for (const [place, target] of Object.entries(links)) {
                link(app.dir, inDirectory(appDirectory, place), inDirectory(appDirectory, target))
              }
              const run = await buildSplit(app, cell)
              expect(run.code, both(run)).toBe(0)
              expect(linesOf(run), both(run)).toEqual([])

              const manifests = pageManifests(app, distDir)
              expect(manifests).toHaveLength(pages)
              const targets = Object.values(links).map((target) =>
                inDirectory(appDirectory, target),
              )
              const problems = manifests.flatMap((file) =>
                shapeProblems(file, appDirectory, targets),
              )
              expect(problems).toEqual([])
              expect(readManifestFiles(app.dir, distDir).unread).toEqual([])

              const isUnlisted = unlistedBy.includes(cell.bundler)
              const listing = manifests.filter((file) => isListing(file))
              expect(listing).toHaveLength(isUnlisted ? pages - 1 : pages)

              // Control: each file that lists a stylesheet is named once its keys are rewritten.
              for (const file of listing) {
                expect(unreadOnceRewritten(app, distDir, file)).toEqual([
                  path.relative(path.join(app.dir, distDir), file),
                ])
              }

              // Control: a reader that takes a list of nothing for a shape it does not read.
              if (!isUnlisted) return
              const { checkLayerOrder } = await loadStrictVariant({
                'layer-order-manifest-lists': [
                  ['return isListing && listed.size === 0 ?', 'return !isListing ?'],
                ],
              })
              expect(checkLayerOrder(app.dir, distDir).warnings).toEqual([
                expect.stringContaining('page_client-reference-manifest.js'),
              ])
            } finally {
              await app.remove()
            }
          },
          TIMEOUT,
        )
      })
    }
  },
)
