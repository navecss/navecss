/**
 * The real mixed app whose Nave CSS only the Pages Router loads, what its App Router adds in each
 * row, and the layer order check run again over the build it left. Not a test file and registers no
 * tests.
 */
import path from 'node:path'

import type { HookConfig } from '../../src/hook.ts'
import type { UncheckedLayerOrder } from '../../src/layer-order.ts'
import type { Recorded } from './layer-order-record.ts'
import type { NextApp } from './next-app.ts'
import type { Cell } from './next-cells.ts'
import type { Project } from './project.ts'
import type { Edits } from './source-variant.ts'

import { checkBuild } from '../../src/hook.ts'
import { readManifestFile, writeManifestFile } from './layer-order-manifest-files.ts'
import { manifestPaths } from './layer-order-next-apps-readers.ts'
import { LAYER_ORDER } from './layer-order-parity.ts'
import { recording } from './layer-order-record.ts'
import { createNextApp } from './next-app.ts'
import { nextRootOf } from './next-cells.ts'
import { configOf } from './order-remover.ts'
import { ATOMIC_SHEET, runSheets } from './plugin-run.ts'
import { loadSourceVariant } from './source-variant.ts'
import { linkTailwind } from './tailwind.ts'

/**
 * What the App Router of the mixed app adds.
 */
export interface AddedRow {
  readonly files: Readonly<Record<string, string>>
  readonly name: string
  readonly prepare?: (app: NextApp) => void
}

const ROOT_LAYOUT =
  'export default function RootLayout({ children }) {\n  return (\n    <html lang="en">\n      <body>{children}</body>\n    </html>\n  )\n}\n'

/**
 * A root layout after its import lines.
 */
export const layoutWith = (...imports: readonly string[]): string =>
  [imports.join('\n'), ROOT_LAYOUT].join('\n\n')

/**
 * A page that shows `body`, after its import lines.
 */
const pageWith = (body: string, ...imports: readonly string[]): string =>
  `${imports.join('\n')}\n\nexport default function Page() {\n  return <main>${body}</main>\n}\n`

const APP_COMPONENT =
  'export default function App({ Component, pageProps }) {\n  return <Component {...pageProps} />\n}\n'

/**
 * `pages/_app`, with and without its import of core.
 */
export const PAGES_APP = {
  'with core': `import '@navecss/core'\n\n${APP_COMPONENT}`,
  'without core': APP_COMPONENT,
}

const MIXED: Readonly<Record<string, string>> = {
  'pages/_app.jsx': PAGES_APP['with core'],
  'pages/legacy.jsx':
    "import { cx } from '@navecss/core/cx'\n\nexport default function Page() {\n  return <main className={cx('flex')} />\n}\n",
  'app/layout.jsx': layoutWith(),
  'app/page.jsx': pageWith('app'),
}

export const OWN_CSS = '.own {\n  color: red;\n}\n'
const OWN_LAYOUT = layoutWith("import './own.css'")

/**
 * A page that uses the class `a` of a CSS Module holding `declaration`.
 */
const modulePage = (declaration: string): Record<string, string> => ({
  'app/page.jsx': pageWith('<p className={css.a}>app</p>', "import css from './page.module.css'"),
  'app/page.module.css': `.a {\n  ${declaration}\n}\n`,
})

const PICTURE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" /></svg>\n'

/**
 * The App Routers that load none of Nave's CSS, by row.
 */
export const QUIET_APPS: Readonly<Record<'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g', AddedRow>> = {
  a: { name: 'nothing', files: {} },
  b: {
    name: 'a stylesheet of its own and a CSS Module',
    files: {
      'app/layout.jsx': OWN_LAYOUT,
      'app/own.css': OWN_CSS,
      ...modulePage('color: blue;'),
    },
  },
  c: { name: 'a CSS Module that uses @nave', files: modulePage('@nave flex;') },
  d: {
    name: 'a package whose script imports a stylesheet of its own',
    files: {
      'node_modules/ui/package.json':
        '{ "name": "ui", "version": "1.0.0", "type": "module", "main": "index.js" }\n',
      'node_modules/ui/index.js': "import './ui.css'\n\nexport const label = 'ui'\n",
      'node_modules/ui/ui.css': '.ui {\n  color: red;\n}\n',
      'app/page.jsx': pageWith('{label}', "import { label } from 'ui'"),
    },
  },
  e: {
    name: 'Tailwind CSS 4',
    files: {
      'app/layout.jsx': OWN_LAYOUT,
      'app/own.css': "@import 'tailwindcss';\n",
      'postcss.config.mjs': configOf(['@navecss/prune/postcss', '@tailwindcss/postcss']),
    },
    prepare: linkTailwind,
  },
  f: {
    name: 'an image and a JSON file',
    files: {
      'app/data.json': '{ "label": "data" }\n',
      'app/picture.svg': PICTURE,
      'app/page.jsx': pageWith(
        '{data.label}{picture.width}',
        "import data from './data.json'",
        "import picture from './picture.svg'",
      ),
    },
  },
  g: {
    name: 'a stylesheet of its own in @layer components',
    files: {
      'app/layout.jsx': OWN_LAYOUT,
      'app/own.css': '@layer components {\n  .own {\n    color: red;\n  }\n}\n',
    },
  },
}

/**
 * The App Routers for which the message stays, by row.
 */
export const UNSETTLED_APPS: Readonly<Record<'a' | 'b' | 'c' | 'd', AddedRow>> = {
  a: {
    name: 'a Sass file of its own',
    files: {
      'app/layout.jsx': layoutWith("import './own.scss'"),
      'app/own.scss': '$ink: red;\n.own {\n  color: $ink;\n}\n',
    },
    prepare: (app) => app.linkBesideNext('sass'),
  },
  b: {
    name: 'a font from another site',
    files: {
      'app/layout.jsx': OWN_LAYOUT,
      'app/own.css': `@import url('https://fonts.example.com/a.css');\n${OWN_CSS}`,
    },
  },
  c: {
    name: 'core, only through next/dynamic',
    files: {
      'app/page.jsx':
        "'use client'\n\nimport dynamic from 'next/dynamic'\n\nconst Late = dynamic(() => import('./late'))\n\nexport default function Page() {\n  return <Late />\n}\n",
      'app/late.jsx':
        "import '@navecss/core'\n\nexport default function Late() {\n  return <p>late</p>\n}\n",
    },
  },
  d: {
    name: 'a stylesheet imported into a layer of Nave',
    files: {
      'app/layout.jsx': OWN_LAYOUT,
      'app/own.css': "@import './x.css' layer(overrides);\n",
      'app/x.css': '.x {\n  color: red;\n}\n',
    },
  },
}

/**
 * The mixed app with a row's files, on the cell's Next.js.
 */
export async function mixedApp(cell: Cell, row: AddedRow): Promise<NextApp> {
  const app = createNextApp(undefined, { nextRoot: await nextRootOf(cell) })
  app.delete('app/globals.css')
  app.write({ ...MIXED, ...row.files })
  row.prepare?.(app)
  return app
}

/**
 * The layer order texts the check prints when it runs again over the build of the app, and whether
 * it stops it. The config is the one `withNave({})` hands it, with a value of the option.
 */
export async function recheck(
  app: NextApp,
  value: UncheckedLayerOrder,
  run: typeof checkBuild = checkBuild,
): Promise<{ readonly isStopped: boolean; readonly texts: readonly string[] }> {
  const config: HookConfig = {
    transpilePackages: ['@navecss/core'],
    uncheckedLayerOrder: value,
  }
  const metadata = { distDir: path.join(app.dir, '.next'), projectDir: app.dir }
  const { calls, outcome }: Recorded = await recording(() => run(metadata, {}, config))
  return {
    isStopped: outcome.kind === 'threw',
    texts: calls.map(({ text }) => text).filter((text) => LAYER_ORDER.test(text)),
  }
}

/**
 * Writes the record of the app again as the plugin does over core's `atomic.css`, or as a scratch
 * copy of the source with an edit does. `removeSourceVariants()` deletes the copies.
 */
export async function rerecord(app: NextApp, edits?: Edits): Promise<void> {
  const variant = edits === undefined ? undefined : await loadSourceVariant(edits)
  await runSheets({ dir: app.dir } as Project, [ATOMIC_SHEET], {
    options: {},
    ...(variant !== undefined && { plugin: variant.prunePlugin }),
  })
}

/**
 * Empties the stylesheet lists of every route, as a release of Next.js that moved them would.
 */
export function emptyLists(app: NextApp): void {
  for (const file of manifestPaths(app)) {
    const emptied = Object.entries(readManifestFile(file)).map(([page, manifest]) => [
      page,
      { ...manifest, entryCSSFiles: {} },
    ])
    writeManifestFile(file, Object.fromEntries(emptied) as Record<string, unknown>)
  }
}
