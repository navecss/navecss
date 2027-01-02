/**
 * The stylesheets the build can still hold: every stylesheet the code imports, and every one an
 * `@import`, or a CSS module's `composes ... from`, reaches from those. The bundler runs PostCSS
 * over each of them on its own, so each leaves its own record, and only the run over the atom
 * layer can tell which of those records are still in the build.
 */
import type { Root } from 'postcss'

import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { ResolverFactory } from 'oxc-resolver'
import postcss from 'postcss'

import type { Graph } from './graph-types.ts'
import type { ProjectPlace } from './project-configs.ts'
import type { ResolutionInputs } from './resolution-inputs.ts'

import { digestOf } from './digest.ts'
import { lookupListsFor } from './lookups.ts'
import { readProjectConfigs } from './project-configs.ts'
import { noteResolution } from './resolution-inputs.ts'
import { finderWith, firstResolved } from './resolve.ts'
import { isRelativeSpecifier, isStylesheetFile } from './source-files.ts'

/**
 * The condition sets a stylesheet's `@import` of a package is resolved under: the `style`
 * condition alone, and with the conditions a script import is resolved under, since a package
 * can order its `exports` either way.
 */
const CONDITION_SETS = [['style'], ['style', 'browser', 'import', 'default']]

/**
 * The URL an `@import` names: `url('x')`, `url(x)` or a quoted string, before any layer, supports
 * or media condition.
 */
const IMPORT_URL = /^\s*(?:url\(\s*(?:(['"])(.*?)\1|([^'")\s]+))\s*\)|(['"])(.*?)\4)/

/**
 * The module a `composes` declaration names after `from`.
 */
const COMPOSES_FROM = /\bfrom\s+(['"])(.+?)\1/

/**
 * The end of a CSS Module's `@value ... from`: the file it takes values from, quoted, or the name of
 * another `@value` that holds it.
 */
const VALUE_FROM = /\sfrom\s+(?:["']|[\w-]+$)/

/**
 * Whether a URL names something other than a file to bundle: another origin, a data URL, or a
 * path from the site's root.
 */
function isExternal(url: string): boolean {
  return /^(?:[a-z][\d+.a-z-]*:|\/)/i.test(url)
}

/**
 * The URLs a stylesheet imports or composes from.
 */
function urlsOf(root: Root): string[] {
  const urls: string[] = []
  root.walkAtRules('import', (rule) => {
    const match = IMPORT_URL.exec(rule.params)
    const url = match?.[2] ?? match?.[3] ?? match?.[5]
    if (url !== undefined) urls.push(url)
  })
  root.walkDecls('composes', (declaration) => {
    const url = COMPOSES_FROM.exec(declaration.value)?.[2]
    if (url !== undefined) urls.push(url)
  })
  return urls
}

/**
 * What a stylesheet names in a form that is not followed, each as it is written: an `@value ... from`,
 * a `composes` with more than one `from`, and an `:import()` or `@icss-import`. In a CSS Module,
 * webpack can load the file each names.
 */
function unfollowedIn(root: Root): string[] {
  const texts: string[] = []
  root.walkAtRules(/^value$/i, ({ params }) => {
    if (VALUE_FROM.test(params)) texts.push(params)
  })
  root.walkDecls(/^composes$/, ({ value }) => {
    if (value.split(/\sfrom\s/).length > 2) texts.push(value)
  })
  root.walkRules(/^:import\(/, ({ selector }) => {
    texts.push(selector)
  })
  root.walkAtRules('icss-import', ({ params }) => {
    texts.push(params)
  })
  return texts
}

/**
 * The file a stylesheet URL names: the URL before its query or fragment, without the legacy `~`
 * that marks a package.
 */
export function fileSpecifierOf(url: string): string {
  const file = url.split(/[#?]/, 1)[0] ?? ''
  return file.startsWith('~') ? file.slice(1) : file
}

/**
 * Whether `file` is a file on disk.
 */
function isFile(file: string): boolean {
  return existsSync(file) && statSync(file).isFile()
}

/**
 * Resolves the URLs a stylesheet names to the stylesheets they reach: as a path relative to the
 * stylesheet first, which is what a URL is in CSS, and then as a module, the way the bundlers'
 * CSS loaders read a bare specifier. What each resolution depends on besides the files it returns
 * is noted in `inputs`.
 */
function createStylesheetResolver(
  project: ProjectPlace,
  inputs: ResolutionInputs,
): (importer: string, url: string) => string[] {
  const { settingsFor } = readProjectConfigs(project, inputs)
  const factory = new ResolverFactory()
  const finders = CONDITION_SETS.map((conditionNames) =>
    finderWith(factory, { conditionNames, mainFields: ['style', 'main'], extensions: ['.css'] }),
  )
  return (importer, url) => {
    const specifier = fileSpecifierOf(url)
    if (specifier === '' || isExternal(specifier)) return []
    const directory = path.dirname(importer)
    const found = new Set<string>()
    const relative = path.resolve(directory, specifier)
    if (isFile(relative)) found.add(relative)
    const { aliases, paths: configPaths } = settingsFor(directory)
    for (const lookups of lookupListsFor(configPaths, directory, specifier)) {
      for (const find of finders) {
        const resolved = firstResolved(find, directory, lookups)?.path
        if (resolved !== undefined) found.add(resolved)
      }
    }
    const reached = [...found].filter((file) => isStylesheetFile(file))
    const places = isRelativeSpecifier(specifier) ? [specifier] : [`./${specifier}`, specifier]
    for (const place of places) {
      noteResolution(inputs, {
        dir: project.dir,
        aliases,
        importer,
        resolved: reached,
        specifier: place,
      })
    }
    return reached
  }
}

const SASS_EXTENSIONS = new Set(['.sass', '.scss'])

/**
 * The stylesheets one stylesheet reaches by each URL it names, and none by what it names in a form
 * that is not followed, or `undefined` when it cannot be read as CSS: a Sass file, whose own imports
 * Sass resolves and inlines, or a file the CSS parser refuses.
 */
function reachedFrom(
  file: string,
  css: string,
  resolve: (importer: string, url: string) => string[],
): Map<string, string[]> | undefined {
  if (SASS_EXTENSIONS.has(path.extname(file))) return undefined
  let root: Root
  try {
    root = postcss.parse(css, { from: file })
  } catch {
    return undefined
  }
  return new Map([
    ...unfollowedIn(root).map((text): [string, string[]] => [text, []]),
    ...urlsOf(root).map((url): [string, string[]] => [url, resolve(file, url)]),
  ])
}

/**
 * The text of a stylesheet, or `undefined` when it cannot be read.
 */
export function textOf(file: string): string | undefined {
  try {
    return readFileSync(file, 'utf8')
  } catch {
    return undefined
  }
}

/**
 * Reads the stylesheets the graph met and every stylesheet they reach, adding each to the graph's
 * stylesheets and its text's digest to the graph's files, so the bundler runs the atom layer
 * again when an `@import` changes. A stylesheet that cannot be read, or read as CSS, goes into the
 * graph's unread stylesheets: what it imports is not known. `running` is the stylesheet the
 * plugin is running over: it is counted, and not read again.
 */
export function readStylesheets(
  graph: Graph,
  project: ProjectPlace,
  running: string | undefined,
): void {
  const resolve = createStylesheetResolver(project, graph.inputs)
  const queue = [...graph.stylesheets].filter((file) => file !== running)
  if (running !== undefined) graph.stylesheets.add(running)
  while (queue.length > 0) {
    const file = queue.pop()!
    const css = textOf(file)
    graph.files.set(file, digestOf(css ?? ''))
    const reached = css === undefined ? undefined : reachedFrom(file, css, resolve)
    if (reached === undefined) {
      graph.unreadStylesheets.add(file)
      continue
    }
    graph.stylesheetImports.set(file, reached)
    const unmet = reached
      .values()
      .toArray()
      .flat()
      .filter((sheet) => !graph.stylesheets.has(sheet))
    for (const sheet of unmet) graph.stylesheets.add(sheet)
    queue.push(...unmet)
  }
}
