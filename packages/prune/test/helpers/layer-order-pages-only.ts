/**
 * The mixed app whose Nave CSS only the Pages Router loads, as the plugin reads it and as a build
 * where no App Router route lists a stylesheet, and what the layer order check prints for it. Not a
 * test file and registers no tests.
 */
import type { checkBuild } from '../../src/hook.ts'
import type { UncheckedLayerOrder } from '../../src/layer-order.ts'
import type { prunePlugin } from '../../src/postcss.ts'
import type { InputRow } from './layer-order-pages-only-rows.ts'
import type { Sheet } from './plugin-run.ts'
import type { Project } from './project.ts'

import { nextUnreadableVersionStop } from '../../src/layer-order-stops.ts'
import { nextUnreadableVersion } from '../../src/layer-order-texts.ts'
import { writeBuildCss } from './build-output.ts'
import {
  NEXT_VERSION,
  OPTIONS,
  routeListing,
  runOrderCheck,
  writeBuilt,
} from './layer-order-next.ts'
import { LAYER_ORDER } from './layer-order-parity.ts'
import { makeProject } from './plugin-fixtures.ts'
import { ATOMIC_SHEET, runSheets } from './plugin-run.ts'
import { link } from './symlinks.ts'

export const LAYOUT =
  'export default function RootLayout({ children }: { children: unknown }) {\n  return (\n    <html lang="en">\n      <body>{children}</body>\n    </html>\n  )\n}\n'
const PAGE = 'export default function Page() {\n  return <main />\n}\n'

/**
 * The mixed app: `pages/_app` imports core, one page of the Pages Router calls `cx('flex')`, and the
 * App Router has a root layout and a page with no CSS.
 */
export const MIXED_FILES: Readonly<Record<string, string>> = {
  'app/layout.tsx': LAYOUT,
  'app/page.tsx': PAGE,
  'pages/_app.tsx':
    "import '@navecss/core'\n\nexport default function App({ Component, pageProps }) {\n  return <Component {...pageProps} />\n}\n",
  'pages/legacy.tsx':
    "import { cx } from '@navecss/core/cx'\n\nexport default function Page() {\n  return <main className={cx('flex')} />\n}\n",
}

/**
 * Which router loads the input.
 */
export type Loader = 'app' | 'both' | 'pages'

/**
 * The files of the mixed app with the input loaded by a router, or by both.
 */
function filesWith(row: InputRow | undefined, loader: Loader): Record<string, string> {
  if (row === undefined) return { ...MIXED_FILES }
  const { files, into = 'app/layout.tsx', line } = row
  const importers = [
    ...(loader === 'pages' ? [] : [into]),
    ...(loader === 'app' ? [] : ['pages/legacy.tsx']),
  ]
  return {
    ...MIXED_FILES,
    ...files,
    ...Object.fromEntries(
      importers.map((file) => [file, `${line}\n${MIXED_FILES[file] ?? 'export {}\n'}`]),
    ),
  }
}

/**
 * The mixed app with an input, run through the plugin and written as a build where no App Router
 * route lists a stylesheet and the CSS holds atoms.
 */
export async function mixedBuild(
  row?: InputRow,
  loader: Loader = 'app',
  plugin?: typeof prunePlugin,
): Promise<Project> {
  const project = makeProject(filesWith(row, loader))
  const packages = Object.entries(row?.packages ?? {})
  for (const [name, files] of packages) project.install(name, files)
  await buildOver(project, row?.sheet ?? ATOMIC_SHEET, plugin)
  return project
}

/**
 * Runs the plugin over the project and writes it as a build where no App Router route lists a
 * stylesheet.
 */
async function buildOver(
  project: Project,
  sheet: Sheet,
  plugin: typeof prunePlugin | undefined,
): Promise<void> {
  const [result] = await runSheets(project, [sheet], {
    options: OPTIONS,
    ...(plugin !== undefined && { plugin }),
  })
  writeBuildCss(project, result!.css)
  writeBuilt(project, { routes: [routeListing('', [])], shape: 'turbopack' })
}

/**
 * The mixed app whose root layout is a symbolic link to `shared/layout.tsx`, which imports a
 * stylesheet beside it that registers a layer of Nave's.
 */
export async function linkedLayoutBuild(plugin?: typeof prunePlugin): Promise<Project> {
  const { 'app/layout.tsx': layout, ...files } = MIXED_FILES
  const project = makeProject({
    ...files,
    'shared/layout.tsx': `import './own.css'\n${layout}`,
    'shared/own.css': '@layer atomic {}\n',
  })
  link(project.dir, 'app/layout.tsx', 'shared/layout.tsx')
  await buildOver(project, ATOMIC_SHEET, plugin)
  return project
}

/**
 * The layer order texts the check prints for a build, by what each is: the message, its stop, or
 * the text itself.
 */
export async function saidOf(
  project: Project,
  value: UncheckedLayerOrder,
  run?: typeof checkBuild,
): Promise<string[]> {
  const { errors, warnings } = await runOrderCheck(project, { uncheckedLayerOrder: value }, run)
  const names: Record<string, string> = {
    [nextUnreadableVersion(NEXT_VERSION)]: 'the message',
    [nextUnreadableVersionStop(NEXT_VERSION)]: 'its stop',
  }
  return [...errors, ...warnings]
    .filter((text) => LAYER_ORDER.test(text))
    .map((text) => names[text] ?? text)
}

/**
 * What the check says of a build under both values: the message and its stop, once each, or nothing.
 */
export async function bothOf(project: Project, run?: typeof checkBuild): Promise<string[][]> {
  return [await saidOf(project, 'warn', run), await saidOf(project, 'error', run)]
}

export const PRINTS = [['the message'], ['its stop']]
export const SILENT_UNDER_BOTH: string[][] = [[], []]
