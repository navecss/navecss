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
import { linesOf, listen } from './hook-run.ts'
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
 * The route's entries in chain order: the root layout, each nested layout, the page.
 */
function chainOf(route: RouteSpec): string[] {
  const segments = route.dir.split('/').filter(Boolean)
  const layouts = [
    'layout',
    ...segments.map((_, index) => `${segments.slice(0, index + 1).join('/')}/layout`),
  ]
  const page = route.dir === '' ? 'page' : `${route.dir}/page`
  return [...layouts, page]
}

/**
 * The files without repeats, in first-seen order.
 */
function unique(files: readonly string[]): string[] {
  return [...new Set(files)]
}

/**
 * The files as the manifest lists them.
 */
function listOf(files: readonly string[]): { inlined: false; path: string }[] {
  return files.map((file) => ({ path: file, inlined: false }))
}

/**
 * The key Next.js gives an entry in the bundler's shape.
 */
function keyOf(project: Project, shape: KeyShape, entry: string): string {
  return shape === 'webpack'
    ? path.join(project.dir, entry)
    : `[project]/${path.basename(project.dir)}/${entry}`
}

type Listed = Record<string, { inlined: false; path: string }[]>

/**
 * What webpack lists besides the built-in: the project directory, the route's own entries with
 * their own files, and, below `/`, the `/` page.
 */
function webpackLists(project: Project, build: BuildSpec, route: RouteSpec): Listed {
  const listed: Listed = { [`${project.dir}/`]: [] }
  for (const [entry, files] of Object.entries(route.entries)) {
    listed[keyOf(project, 'webpack', `app/${entry}`)] = listOf(files)
  }
  if (route.dir !== '') {
    const home = build.routes.find((other) => other.dir === '')
    listed[keyOf(project, 'webpack', 'app/page')] = listOf(home?.entries.page ?? [])
  }
  return listed
}

/**
 * The manifest of one route: the lists the bundler writes for it, as measured on a real build.
 * Turbopack lists only the route's own entries, each cumulative; webpack lists the route's own
 * entries, each with its own files, and, below `/`, the `/` page.
 */
function entryCssFiles(project: Project, build: BuildSpec, route: RouteSpec): Listed {
  const listed: Listed = {}
  const builtIn = keyOf(
    project,
    build.shape,
    'node_modules/next/dist/client/components/builtin/global-error',
  )
  listed[builtIn] = listOf(build.builtInFiles ?? [])
  if (build.shape === 'webpack') return { ...listed, ...webpackLists(project, build, route) }
  const chain = chainOf(route)
  const layouts = chain.filter((entry) => entry.endsWith('layout'))
  let seen: string[] = []
  for (const entry of chain) {
    seen = unique([...seen, ...(route.entries[entry] ?? [])])
    listed[keyOf(project, 'turbopack', `app/${entry}`)] = listOf(seen)
  }
  const above = unique(layouts.flatMap((entry) => route.entries[entry] ?? []))
  for (const [entry, files] of Object.entries(route.entries)) {
    if (chain.includes(entry)) continue
    listed[keyOf(project, 'turbopack', `app/${entry}`)] = listOf(unique([...above, ...files]))
  }
  return listed
}

/**
 * The text of one route's manifest file, as the bundler writes it.
 */
function manifestText(route: RouteSpec, entryCSSFiles: unknown, shape: KeyShape): string {
  const key = route.dir === '' ? '/page' : `/${route.dir}/page`
  const assign = [
    'globalThis.__RSC_MANIFEST = globalThis.__RSC_MANIFEST || {};',
    `globalThis.__RSC_MANIFEST[${JSON.stringify(key)}] = ${JSON.stringify({
      moduleLoading: { prefix: '/_next/' },
      clientModules: {},
      entryCSSFiles,
    })}`,
  ].join('\n')
  return shape === 'turbopack' ? `(() => {\nconst s = ["a"];\n${assign}\n})()\n` : `${assign}\n`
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
  const project = makeProject({ 'app/page.tsx': pageCalling("'flex'") })
  const result = await runAtomic(project, [], { options: OPTIONS })
  writeBuildCss(project, result.css)
  const sheets = Object.entries({ ...SHEETS, ...build.sheets })
  for (const [file, text] of sheets) writeBuildFile(project, file, text)
  for (const route of build.routes) writeManifest(project, build, route)
  const version = build.version ?? NEXT_VERSION
  if (version !== false) {
    project.install('next', { 'package.json': JSON.stringify({ name: 'next', version }) })
  }
  return project
}

/**
 * Runs `checkBuild` (the real one unless `run` is given) on the project and returns what it threw
 * and what it printed.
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
  return { error, errors: linesOf(errors.mock.calls), warnings: linesOf(warnings.mock.calls) }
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
