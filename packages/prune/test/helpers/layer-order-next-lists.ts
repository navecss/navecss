/**
 * The text of the manifests a synthetic build writes, in either bundler's shape: which entries each
 * route's manifest lists and with which files, as measured on real builds. Not a test file and
 * registers no tests.
 */
import path from 'node:path'

import type { BuildSpec, KeyShape, RouteSpec } from './layer-order-next.ts'
import type { Project } from './project.ts'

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
 * Whether the layout is at or above the segment of an entry that is not in the chain: the directory
 * it is in, or, for an entry of a slot, the one that holds the slot's `@` folder.
 */
function isAbove(layout: string, entry: string): boolean {
  const segments = entry.split('/')
  const slot = segments.findIndex((segment) => segment.startsWith('@'))
  const own = segments.slice(0, slot === -1 ? -1 : slot).join('/')
  const directory = layout === 'layout' ? '' : layout.slice(0, -'/layout'.length)
  return directory === '' || own === directory || own.startsWith(`${directory}/`)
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
function keyOf(project: Project, build: BuildSpec, entry: string): string {
  return build.shape === 'webpack'
    ? path.join(project.dir, entry)
    : `[project]/${build.directory ?? path.basename(project.dir)}/${entry}`
}

/**
 * An entry named relative to the App Router directory, project-relative.
 */
function below(build: BuildSpec, entry: string): string {
  return `${build.appDirectory ?? 'app'}/${entry}`
}

type Listed = Record<string, { inlined: false; path: string }[]>

/**
 * What webpack lists besides the built-in: the project directory, the route's own entries with
 * their own files, and, below `/`, the `/` page.
 */
function webpackLists(project: Project, build: BuildSpec, route: RouteSpec): Listed {
  const listed: Listed = { [`${project.dir}/`]: [] }
  for (const [entry, files] of Object.entries(route.entries)) {
    listed[keyOf(project, build, below(build, entry))] = listOf(files)
  }
  if (route.dir !== '') {
    const home = build.routes.find((other) => other.dir === '')
    listed[keyOf(project, build, below(build, 'page'))] = listOf(home?.entries.page ?? [])
  }
  return listed
}

/**
 * The manifest of one route: the lists the bundler writes for it, as measured on a real build.
 * Turbopack lists only the route's own entries, each with the files of the layouts above it; webpack lists the route's own
 * entries, each with its own files, and, below `/`, the `/` page.
 */
export function entryCssFiles(project: Project, build: BuildSpec, route: RouteSpec): Listed {
  const listed: Listed = {}
  const builtIn = keyOf(
    project,
    build,
    'node_modules/next/dist/client/components/builtin/global-error',
  )
  listed[builtIn] = listOf(build.builtInFiles ?? [])
  if (build.shape === 'webpack') return { ...listed, ...webpackLists(project, build, route) }
  const chain = chainOf(route)
  const layouts = chain.filter((entry) => entry.endsWith('layout'))
  let seen: string[] = []
  for (const entry of chain) {
    seen = unique([...seen, ...(route.entries[entry] ?? [])])
    listed[keyOf(project, build, below(build, entry))] = listOf(seen)
  }
  for (const [entry, files] of Object.entries(route.entries)) {
    if (chain.includes(entry)) continue
    const above = layouts.filter((layout) => isAbove(layout, entry))
    const theirs = above.flatMap((layout) => route.entries[layout] ?? [])
    listed[keyOf(project, build, below(build, entry))] = listOf(unique([...theirs, ...files]))
  }
  return listed
}

/**
 * The text of one route's manifest file, as the bundler writes it.
 */
export function manifestText(route: RouteSpec, entryCSSFiles: unknown, shape: KeyShape): string {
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
