/**
 * What the Next.js layer order rows share: a project with a valid record whose `.next` holds
 * stylesheets and route manifests in either bundler's key shape, and a runner that returns what the
 * check threw and printed. Not a test file and registers no tests.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import type { HookConfig } from '../../src/hook.ts'
import type { NaveOptions } from '../../src/options.ts'
import type { Printed } from './hook-run.ts'
import type { Project } from './project.ts'

import { checkBuild } from '../../src/hook.ts'
import { hookMetadata, writeBuildCss } from './build-output.ts'
import { checkedWarningsOf, linesOf, listen } from './hook-run.ts'
import { entryCssFiles, manifestText } from './layer-order-next-lists.ts'
import { compareValues } from './layer-order-parity.ts'
import { makeProject, pageCalling } from './plugin-fixtures.ts'
import { runAtomic } from './plugin-run.ts'

export type KeyShape = 'turbopack' | 'webpack'

export const SHAPES: readonly KeyShape[] = ['turbopack', 'webpack']

export const OPTIONS: NaveOptions = { keep: ['grid'] }

const NAVE_LAYERS =
  '@layer tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, overrides;'

export const LAYERS_FILE = 'static/chunks/layers.css'
export const OVERRIDES_FILE = 'static/chunks/overrides.css'
export const CONSUMER_FILE = 'static/chunks/consumer.css'
export const TOKENS_FILE = 'static/chunks/tokens.css'
export const PLAIN_FILE = 'static/chunks/plain.css'
export const FIRST_FILE = 'static/chunks/a1b2.css'
export const LATE_FILE = 'static/chunks/c3d4.css'
export const BOUNDARY_FILE = 'static/chunks/boundary.css'
export const FONTS_URL = 'https://fonts.example.com/inter.css'

/**
 * The stylesheets every build writes, relative to the build directory. A test deletes the ones it
 * means to be missing.
 */
const SHEETS: Readonly<Record<string, string>> = {
  [LAYERS_FILE]: `${NAVE_LAYERS}\n`,
  [OVERRIDES_FILE]: '@layer overrides {\n  .o {\n    color: red;\n  }\n}\n',
  [CONSUMER_FILE]: '@layer components.consumer {\n  .c {\n    color: red;\n  }\n}\n',
  [TOKENS_FILE]: '@layer tokens.defaults, tokens.presets;\n',
  [PLAIN_FILE]: '.plain {\n  color: blue;\n}\n',
  [FIRST_FILE]: '.first {\n  color: red;\n}\n',
  [LATE_FILE]: '.late {\n  color: blue;\n}\n',
  [BOUNDARY_FILE]: '.boundary {\n  color: blue;\n}\n',
}

/**
 * One App Router route of a build. `dir` is the page's directory below `app/`, route groups
 * included (`''` for the root page, `shop`, `(shop)/shop`); `entries` maps an entry, relative to
 * `app/` and without its extension (`layout`, `shop/layout`, `shop/page`, `shop/loading`), to the
 * stylesheets it lists on its own.
 */
export interface RouteSpec {
  readonly dir: string
  readonly entries: Readonly<Record<string, readonly string[]>>
}

/**
 * What a build is made of.
 */
export interface BuildSpec {
  /**
   * The App Router directory, project-relative; `app` when absent.
   */
  readonly appDirectory?: 'app' | 'src/app'
  /**
   * The project's path below the scratch directory, such as `apps/web`; the directory's own name
   * when absent. Turbopack's keys spell it out.
   */
  readonly directory?: string
  /**
   * What Next's built-in `global-error` lists, outside `app/`: nothing when absent.
   */
  readonly builtInFiles?: readonly string[]
  /**
   * Extra stylesheets written under the build directory, over the defaults.
   */
  readonly sheets?: Readonly<Record<string, string>>
  readonly routes: readonly RouteSpec[]
  readonly shape: KeyShape
  /**
   * The version of the `next` the project resolves; `false` installs none.
   */
  readonly version?: string | false
}

export const NEXT_VERSION = '16.2.0'

/**
 * A route at `dir` whose page lists `files` and whose layouts list nothing.
 */
export function routeListing(dir: string, files: readonly string[]): RouteSpec {
  return { dir, entries: { [dir === '' ? 'page' : `${dir}/page`]: files } }
}

/**
 * A route whose chain registers all seven of Nave's layers, in order.
 */
export function goodRoute(dir = 'ok'): RouteSpec {
  return routeListing(dir, [LAYERS_FILE, PLAIN_FILE])
}

/**
 * The route with one more entry, named relative to its page's directory (`loading`, `@modal/page`).
 */
export function withEntry(route: RouteSpec, name: string, files: readonly string[]): RouteSpec {
  const key = route.dir === '' ? name : `${route.dir}/${name}`
  return { ...route, entries: { ...route.entries, [key]: files } }
}

/**
 * Writes a file relative to the build directory.
 */
export function writeBuildFile(project: Project, file: string, text: string): void {
  const target = path.join(project.dir, '.next', file)
  mkdirSync(path.dirname(target), { recursive: true })
  writeFileSync(target, text)
}

/**
 * Deletes a stylesheet of the build.
 */
export function deleteSheet(project: Project, file: string): void {
  rmSync(path.join(project.dir, '.next', file), { force: true })
}

/**
 * Writes the route's manifest, replacing what the build wrote for it. The lists are the bundler's
 * unless `entryCSSFiles` is given.
 */
export function writeManifest(
  project: Project,
  build: BuildSpec,
  route: RouteSpec,
  entryCSSFiles?: unknown,
): void {
  const file = route.dir === '' ? '' : `${route.dir}/`
  writeBuildFile(
    project,
    `server/app/${file}page_client-reference-manifest.js`,
    manifestText(route, entryCSSFiles ?? entryCssFiles(project, build, route), build.shape),
  )
}

/**
 * A project the plugin has run over (it uses `flex` and keeps `grid`) with its honest atoms written
 * as the build's CSS, the stylesheets of `SHEETS` and the manifest of each route.
 */
export async function nextBuild(build: BuildSpec): Promise<Project> {
  const page = `${build.appDirectory ?? 'app'}/page.tsx`
  // The page loads Nave's CSS, so a build whose lists hold none of it is one that was not read.
  const source = `import '@navecss/core/layers'\n${pageCalling("'flex'")}`
  const project = makeProject({ [page]: source }, build.directory)
  const result = await runAtomic(project, [], { options: OPTIONS })
  writeBuildCss(project, result.css)
  writeBuilt(project, build)
  return project
}

/**
 * Writes what the build writes for its routes: the stylesheets of `SHEETS` with its own over them,
 * the manifest of each route, and the `next` the project resolves.
 */
export function writeBuilt(project: Project, build: BuildSpec): void {
  const sheets = Object.entries({ ...SHEETS, ...build.sheets })
  for (const [file, text] of sheets) writeBuildFile(project, file, text)
  for (const route of build.routes) writeManifest(project, build, route)
  const version = build.version ?? NEXT_VERSION
  if (version !== false) {
    project.install('next', { 'package.json': JSON.stringify({ name: 'next', version }) })
  }
}

/**
 * Runs `checkBuild` (the real one unless `run` is given) on the project and returns what it threw
 * and what it printed. In a file that registers for it, the build is compared under both values too.
 */
export async function runOrderCheck(
  project: Project,
  config: HookConfig = {},
  run?: (
    metadata: ReturnType<typeof hookMetadata>,
    options: NaveOptions,
    config: HookConfig,
  ) => Promise<void>,
): Promise<Printed> {
  const { errors, warnings } = listen()
  let error: Error | undefined
  try {
    await (run ?? checkBuild)(hookMetadata(project), OPTIONS, config)
  } catch (error_) {
    error = error_ as Error
  }
  const printed = {
    error,
    errors: linesOf(errors.mock.calls),
    warnings: (run === undefined ? checkedWarningsOf : linesOf)(warnings.mock.calls),
  }
  await compareValues({ config, options: OPTIONS, project })
  return printed
}

/**
 * The shared shape of a build that neither stops nor prints.
 */
export const SILENT: Printed = { error: undefined, errors: [], warnings: [] }

/**
 * The message that stops the build, once printed.
 */
export function stopMessage(printed: Printed): string {
  return printed.errors[0] ?? ''
}

/**
 * Whether the build was stopped for the order check: one message, and the build's one-line throw.
 */
export function isStopped(printed: Printed): boolean {
  return printed.error !== undefined && printed.errors.length > 0
}
