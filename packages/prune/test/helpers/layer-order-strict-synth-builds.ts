/* eslint-disable unicorn/no-unreadable-for-of-expression -- table-driven and mutant checks that read better whole */
/**
 * The synthetic builds the opt-in's rows doctor beyond the whole-reading table: manifest files the
 * check cannot read or takes no route from, copies with no manifest of the project's own, apps with
 * no record from the PostCSS plugin, and a build whose lists read as empty. Not a test file and
 * registers no tests.
 */
import { chmodSync, existsSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import path from 'node:path'

import type { NaveOptions } from '../../src/options.ts'
import type { BuildSpec, KeyShape, RouteSpec } from './layer-order-next.ts'
import type { Sheet } from './plugin-run.ts'
import type { Project } from './project.ts'

import { writeBuildCss } from './build-output.ts'
import {
  CONSUMER_FILE,
  LAYERS_FILE,
  nextBuild,
  OPTIONS,
  OVERRIDES_FILE,
  PLAIN_FILE,
  routeListing,
  writeBuildFile,
  writeManifest,
} from './layer-order-next.ts'
import { GOOD_FIRST_TEXT } from './layer-order-strict-synth.ts'
import { makeProject } from './plugin-fixtures.ts'
import { runAtomic } from './plugin-run.ts'

export const MANIFEST = 'page_client-reference-manifest.js'
export const NEXT_VERSION = '16.2.0'
export const PLAIN_CSS = '.plain {\n  color: blue;\n}\n'

/**
 * The text of a manifest file the reader cannot parse.
 */
export const UNPARSABLE = 'not a script (\n'

/**
 * Plants an unparsable manifest file for the route at `dir`.
 */
export function refuseManifest(project: Project, dir: string): void {
  writeBuildFile(project, `server/app/${dir}/${MANIFEST}`, UNPARSABLE)
}

/**
 * Makes the manifest file of the route at `dir` one the process may not open; the function that
 * puts it back is returned.
 */
export function lockManifest(project: Project, dir: string): () => void {
  const file = path.join(project.dir, '.next/server/app', dir, MANIFEST)
  chmodSync(file, 0o000)
  return () => chmodSync(file, 0o644)
}

/**
 * Renames the key of the route at `dir` from `/<dir>/page` to `/<dir>/pages`, so the file reads as
 * data and holds no page.
 */
export function renameKey(project: Project, dir: string): void {
  const file = path.join(project.dir, '.next/server/app', dir, MANIFEST)
  const text = readFileSync(file, 'utf8')
  const changed = text.replace(`"/${dir}/page"`, () => `"/${dir}/pages"`)
  if (changed === text) throw new Error(`the manifest of ${dir} holds no key /${dir}/page`)
  writeBuildFile(project, `server/app/${dir}/${MANIFEST}`, changed)
}

/**
 * Plants a route handler's manifest file: it reads as data, holds a key that is not a page's and
 * its name does not start with `page_`.
 */
export function plantRouteHandlerManifest(project: Project): void {
  writeBuildFile(
    project,
    'server/app/api/route_client-reference-manifest.js',
    'globalThis.__RSC_MANIFEST=(globalThis.__RSC_MANIFEST||{});globalThis.__RSC_MANIFEST["/api/route"]={"entryCSSFiles":{}};',
  )
}

/**
 * The route handler's manifest file of the builds above, relative to the build directory.
 */
export const HANDLER_MANIFEST = 'server/app/api/route_client-reference-manifest.js'

/**
 * Plants an unparsable manifest file for a route handler.
 */
export function refuseRouteHandlerManifest(project: Project): void {
  writeBuildFile(project, HANDLER_MANIFEST, UNPARSABLE)
}

/**
 * The files of an app whose Pages Router uses an atom and whose App Router holds one route handler
 * and no page. The handler imports Nave's stylesheet, as an App Router that loads none has nothing
 * to check.
 */
export const HANDLER_APP_FILES: Readonly<Record<string, string>> = {
  'pages/index.tsx':
    "import { cx } from '@navecss/core/cx'\n\nexport default function Page() {\n  return <div className={cx('flex')} />\n}\n",
  'app/api/route.ts': "import '@navecss/core/layers'\n\nexport const GET = 1\n",
}

/**
 * That app as built: a record from the PostCSS plugin, atoms in the CSS, the handler's manifest
 * file and no page's.
 */
export async function handlerApp(shape: KeyShape): Promise<Project> {
  const project = await builtOf({ files: { ...HANDLER_APP_FILES }, routes: [], shape })
  plantRouteHandlerManifest(project)
  return project
}

/**
 * Empties the lists of every route in the plan, as a drifted manifest does.
 */
export async function emptiedBuild(
  shape: KeyShape,
  routes: readonly RouteSpec[],
  version: string | false = NEXT_VERSION,
): Promise<Project> {
  const plan: BuildSpec = { shape, routes, version }
  const project = await nextBuild(plan)
  for (const route of routes) writeManifest(project, plan, route, {})
  return project
}

/**
 * The manifest files of the build that are the project's own, relative to the build directory.
 */
export function ownManifests(project: Project): string[] {
  const app = path.join(project.dir, '.next/server/app')
  if (!existsSync(app)) return []
  return readdirSync(app, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('_client-reference-manifest.js'))
    .map((entry) => path.join(entry.parentPath, entry.name))
    .filter((file) => !path.relative(app, file).startsWith('_'))
}

/**
 * Deletes every manifest file of the project's own, leaving Next.js's own.
 */
export function deleteOwnManifests(project: Project): void {
  for (const file of ownManifests(project)) rmSync(file, { force: true })
}

/**
 * Renames every manifest file of the project's own to a suffix the check does not look for.
 */
export function renameOwnManifests(project: Project): void {
  for (const file of ownManifests(project)) renameSync(file, `${file}.moved`)
}

/**
 * Deletes every manifest file under `server/app`, Next.js's own included.
 */
export function deleteAllManifests(project: Project): void {
  const app = path.join(project.dir, '.next/server/app')
  for (const entry of readdirSync(app, { recursive: true, withFileTypes: true })) {
    if (entry.isFile() && entry.name.endsWith('_client-reference-manifest.js')) {
      rmSync(path.join(entry.parentPath, entry.name), { force: true })
    }
  }
}

/**
 * The three doctorings of a build that leave it no manifest file of the project's own, by name.
 */
export const NO_MANIFEST: readonly (readonly [string, (project: Project) => void])[] = [
  ['every manifest file deleted', deleteAllManifests],
  ['every own manifest file renamed to a suffix the check does not find', renameOwnManifests],
  ['every own manifest file deleted but Next.js’s own kept', deleteOwnManifests],
]

/**
 * Next.js's own routes, which every real build writes a manifest file for.
 */
export const BUILT_INS = (): RouteSpec[] => [
  routeListing('_not-found', [PLAIN_FILE]),
  routeListing('_global-error', []),
]

/**
 * A build with no record from the plugin and no atom in its CSS, whose project holds exactly
 * `files`: the manifests and stylesheets of `routes` are the build's own.
 */
export async function projectOf(
  files: Record<string, string>,
  shape: KeyShape,
  routes: readonly RouteSpec[],
): Promise<Project> {
  const project = await withoutRecord(shape, routes, PLAIN_CSS)
  rmSync(path.join(project.dir, 'app'), { force: true, recursive: true })
  project.write(files)
  return project
}

/**
 * The app with no record from the plugin: the build holds its manifests and sheets and the CSS
 * of `css`, and nothing the plugin wrote.
 */
export async function withoutRecord(
  shape: KeyShape,
  routes: readonly RouteSpec[],
  css: string,
): Promise<Project> {
  const project = await nextBuild({ shape, routes })
  rmSync(path.join(project.dir, '.next/cache'), { force: true, recursive: true })
  writeBuildCss(project, css)
  return project
}

/**
 * The stylesheets every synthetic build writes, as `nextBuild` writes them.
 */
const STANDARD_SHEETS: Readonly<Record<string, string>> = {
  [LAYERS_FILE]: GOOD_FIRST_TEXT,
  [OVERRIDES_FILE]: '@layer overrides {\n  .o {\n    color: red;\n  }\n}\n',
  [CONSUMER_FILE]: '@layer components.consumer {\n  .c {\n    color: red;\n  }\n}\n',
  [PLAIN_FILE]: PLAIN_CSS,
}

/**
 * A build whose plugin run is the one of `files` and `others`, as a real build is made: its CSS
 * is what the plugin left, the stylesheets the routes list are written and each route has its
 * manifest, and the project resolves Next.js 16.2.0.
 */
export async function builtOf(input: {
  /**
   * The project's path below the scratch directory, such as `apps/web`.
   */
  readonly directory?: string
  readonly files: Record<string, string>
  readonly options?: NaveOptions
  readonly others?: readonly Sheet[]
  readonly pageExtensions?: readonly string[]
  readonly phase?: string
  /**
   * What is changed in the project's files before the plugin runs.
   */
  readonly prepare?: (project: Project) => void
  readonly routes: readonly RouteSpec[]
  readonly shape: KeyShape
}): Promise<Project> {
  const { directory, files, options = OPTIONS, others = [], prepare, routes, shape } = input
  const { pageExtensions, phase } = input
  const project = makeProject(files, directory)
  prepare?.(project)
  const result = await runAtomic(project, others, {
    options,
    ...(pageExtensions !== undefined && { pageExtensions }),
    ...(phase !== undefined && { phase }),
  })
  writeBuildCss(project, result.css)
  for (const [file, text] of Object.entries(STANDARD_SHEETS)) writeBuildFile(project, file, text)
  const plan: BuildSpec = { shape, routes }
  for (const route of routes) writeManifest(project, plan, route)
  project.install('next', {
    'package.json': JSON.stringify({ name: 'next', version: NEXT_VERSION }),
  })
  return project
}
