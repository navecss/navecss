/**
 * Where the project's config sends an import: the `paths` and `baseUrl` its `extends` chain leaves
 * in effect, matched as Next.js's bundlers match them. The two differ in places. Where they read
 * the config itself differently, or try `baseUrl` and `node_modules` in a different order, both are
 * followed; elsewhere one of them is, and the code says which. The resolver is not given the
 * config, since it would also apply options Next.js does not read (`customConditions`,
 * `moduleSuffixes`, `rootDirs`, `references`) and resolve to a file no build bundles.
 *
 * Both are followed even though the plugin can tell which bundler runs it. The two share one
 * record of what was read, and webpack keeps the stylesheet of an earlier build in its cache, so a
 * webpack build can be checked against the record of a Turbopack one: what is read cannot depend on
 * the bundler. Reading a file one build does not bundle keeps too much CSS, which is safe.
 */
import path from 'node:path'

import type { ConfigFile } from './config-chain.ts'
import type { Reading } from './config-extends.ts'
import type { PathsStart } from './next-version.ts'
import type { PathAlias } from './path-aliases.ts'

import { projectConfig, readingsOf } from './config-chain.ts'
import { placeOf } from './config-extends.ts'
import {
  absoluteTarget,
  capturedBy,
  compilerOptionsOf,
  expandConfigDir,
  substituted,
} from './path-aliases.ts'
import { isDependencyPath, isRelativeSpecifier, relativeTo } from './source-files.ts'

export interface ConfigPaths {
  /**
   * The directory `baseUrl` names, absolute, when one is set.
   */
  readonly baseUrl: string | undefined
  /**
   * The `paths` entries, with their targets made absolute.
   */
  readonly paths: readonly PathAlias[]
  /**
   * The bundler's reading they are in effect under.
   */
  readonly reading: Reading
}

/**
 * The `paths` one config sets, and the directory its targets are relative to when no `baseUrl`
 * that applies to them is set.
 */
interface PathsOption {
  readonly directory: string
  readonly entries: object
}

/**
 * The options in effect at one config of the chain. One that is left out is set by none.
 */
interface Settings {
  /**
   * The directory `baseUrl` names, or the `null` it is set to on webpack.
   */
  readonly baseUrl?: string | null | undefined
  /**
   * The `paths` in effect, a later one over an earlier one, key by key. A config removes the ones
   * it inherits when it is `undefined`.
   */
  readonly paths?: readonly PathsOption[] | undefined
}

/**
 * Whether a value is an object.
 */
function isObject(value: unknown): value is object {
  return typeof value === 'object' && value !== null
}

/**
 * The options a config sets itself, relative to `directory`. On webpack `null` removes inherited
 * `paths` and replaces an inherited `baseUrl`, and on Turbopack it counts as not set. On Turbopack
 * only the `baseUrl` of the same config applies to its `paths`.
 */
function ownSettings(
  config: unknown,
  context: { readonly directory: string; readonly reading: Reading; readonly root: string },
): Settings {
  const { directory, reading, root } = context
  const options = compilerOptionsOf(config)
  const isNull = (option: unknown): option is null => option === null && reading === 'typescript'
  const baseUrl =
    typeof options.baseUrl === 'string'
      ? path.resolve(directory, expandConfigDir(options.baseUrl, root))
      : options.baseUrl
  const start = reading === 'turbopack' && typeof baseUrl === 'string' ? baseUrl : directory
  const paths = isObject(options.paths) ? [{ directory: start, entries: options.paths }] : undefined
  return {
    ...((typeof baseUrl === 'string' || isNull(baseUrl)) && { baseUrl }),
    ...((paths !== undefined || isNull(options.paths)) && { paths }),
  }
}

/**
 * `over` on top of `under`. The `paths` of a config are added to the ones it inherits on Turbopack,
 * and replace them on webpack.
 */
function withSettings(under: Settings, over: Settings, reading: Reading): Settings {
  if (reading === 'typescript') return { ...under, ...over }
  return { ...under, ...over, paths: [...(under.paths ?? []), ...(over.paths ?? [])] }
}

/**
 * The options in effect at `config`: its own, over those of the configs it extends, where a later
 * one wins over an earlier one. `above` holds the configs being read, so a circular chain ends.
 */
function settingsAt(
  config: ConfigFile,
  context: {
    readonly above: readonly ConfigFile[]
    readonly configs: readonly ConfigFile[]
    readonly project: string
    readonly reading: Reading
  },
): Settings {
  const { above, configs, project, reading } = context
  const below = { configs, project, reading, above: [...above, config] }
  const extended = config.extended[reading]
  let settings: Settings = {}
  for (const { file } of extended) {
    const base = configs.find((one) => one.file === file)
    if (base === undefined || below.above.includes(base)) continue
    settings = withSettings(settings, settingsAt(base, below), reading)
  }
  const directory = path.dirname(placeOf(config.file, project, reading))
  const own = ownSettings(config.config, { directory, reading, root: path.dirname(project) })
  return withSettings(settings, own, reading)
}

/**
 * The targets of one `paths` entry, absolute.
 */
function targetsOf(value: unknown, base: string, root: string): string[] {
  return (Array.isArray(value) ? value : [])
    .filter((target): target is string => typeof target === 'string')
    .map((target) => absoluteTarget(target, base, root))
}

/**
 * The entries of `options`, a later one over an earlier one. Their targets start from `start`, or
 * without one from the directory of each option.
 */
function aliasesOf(options: readonly PathsOption[], root: string, start?: string): PathAlias[] {
  const targets = new Map<string, string[]>()
  for (const { directory, entries } of options) {
    for (const [pattern, value] of Object.entries(entries)) {
      targets.set(pattern, targetsOf(value, start ?? directory, root))
    }
  }
  return [...targets].map(([pattern, list]) => ({ pattern, targets: list }))
}

/**
 * The `paths` and `baseUrl` in effect under `reading`. On webpack a `baseUrl` applies to `paths`
 * whichever config sets either. Without one, `paths` start from each of `starts`. A `null` one names
 * the project directory from Next.js 16.3 on, and both places are followed for it on every version.
 */
function configPathsUnder(
  configs: readonly ConfigFile[],
  starts: readonly PathsStart[],
  reading: Reading,
): ConfigPaths[] {
  const config = projectConfig(configs)
  if (config === undefined) return [{ baseUrl: undefined, paths: [], reading }]
  const root = path.dirname(config.file)
  const context = { configs, reading, above: [], project: config.file }
  const { baseUrl, paths = [] } = settingsAt(config, context)
  const under = (directory?: string, start?: string): ConfigPaths => {
    return { baseUrl: directory, paths: aliasesOf(paths, root, start), reading }
  }
  if (reading === 'turbopack') return [under(baseUrl ?? undefined)]
  if (typeof baseUrl === 'string') return [under(baseUrl, baseUrl)]
  if (baseUrl === null) return [under(root, root), under()]
  return starts.map((start) => under(undefined, start === 'project' ? root : undefined))
}

/**
 * The `paths` and `baseUrl` in effect for the config chain `configs`, under each of `readings`.
 * `starts` is where webpack can start `paths` with no `baseUrl`.
 */
export function configPathsOf(
  configs: readonly ConfigFile[],
  starts: readonly PathsStart[],
  readings = readingsOf(configs),
): ConfigPaths[] {
  return readings.flatMap((reading) => configPathsUnder(configs, starts, reading))
}

/**
 * The entry that governs `name`: the one that equals it, else the one with the longest text before
 * its star, the first of them when several are as long. An exact key ahead of a star key with the
 * same text is webpack's choice.
 */
function governingAlias(paths: readonly PathAlias[], name: string): PathAlias | undefined {
  const exact = paths.find(({ pattern }) => pattern === name)
  if (exact) return exact
  let best: PathAlias | undefined
  for (const alias of paths) {
    if (capturedBy(alias.pattern, name) === undefined) continue
    if (!best || alias.pattern.indexOf('*') > best.pattern.indexOf('*')) best = alias
  }
  return best
}

/**
 * The specifier that names `target` from `directory`. It is relative, so a `?` or `#` in the
 * project's own path is not read as a query, and keeps the slash at the end of one that names a
 * directory and never the file beside it.
 */
export function specifierOf(directory: string, target: string): string {
  const relative = relativeTo(directory, target)
  return `./${relative}${relative !== '' && target.endsWith('/') ? '/' : ''}`
}

/**
 * Where the `paths` entry that governs `name` sends it, in order, the targets that are declaration
 * files apart from the others, and the targets that end in a slash once more without it.
 */
function aliasTargets(
  paths: readonly PathAlias[],
  name: string,
): {
  readonly declarations: string[]
  readonly sources: string[]
  readonly unslashed: string[]
} {
  const alias = governingAlias(paths, name)
  const captured = (alias && capturedBy(alias.pattern, name)) ?? ''
  const targets = alias?.targets ?? []
  const substitute = (isDeclaration: boolean): string[] =>
    targets
      .filter((target) => target.endsWith('.d.ts') === isDeclaration)
      .map((target) => substituted(target, captured))
  const unslashed = targets
    .filter((target) => target.endsWith('/'))
    .map((target) => path.resolve(substituted(target, captured)))
  return { sources: substitute(false), declarations: substitute(true), unslashed }
}

/**
 * A specifier without its query or fragment. One may open with `#`, which is then part of its name.
 */
function nameOf(specifier: string): string {
  const mark = specifier.slice(1).search(/[#?]/u)
  return mark === -1 ? specifier : specifier.slice(0, mark + 1)
}

/**
 * The specifiers to try for `specifier` written in `importer`, in order, the first that resolves
 * being the one taken: each source target of the `paths` entry that governs it, then the place
 * `baseUrl` gives it and the specifier as written, in that order on Turbopack and in the other on
 * webpack, where a package comes first. What is left when nothing else is there comes last: the
 * targets that end in a slash, without it, since Turbopack takes `./lib/f.js/` to the file, and then
 * the entry's declaration targets, which hold no code. A relative specifier is only tried as
 * written, and so is any in a dependency, except that webpack applies `baseUrl` there too. An
 * absolute one can have an alias, which Turbopack follows and webpack does not, and `baseUrl` never
 * applies to it.
 */
function specifiersFor(
  { baseUrl, paths, reading }: ConfigPaths,
  importer: string,
  specifier: string,
): string[] {
  if (isRelativeSpecifier(specifier)) return [specifier]
  const name = nameOf(specifier)
  const query = specifier.slice(name.length)
  const directory = path.dirname(importer)
  const isTurbopack = reading === 'turbopack'
  const isProject = !isDependencyPath(importer)
  const written = (targets: readonly string[]): string[] =>
    targets.map((target) => `${specifierOf(directory, target)}${query}`)
  const isAbsolute = path.isAbsolute(name)
  const isAliasable = isProject && (isTurbopack || !isAbsolute)
  const { sources, declarations, unslashed } = aliasTargets(isAliasable ? paths : [], name)
  const isUnderBaseUrl = baseUrl !== undefined && !isAbsolute && (isProject || !isTurbopack)
  const inBaseUrl = written(isUnderBaseUrl ? [`${baseUrl}/${name}`] : [])
  const named = isTurbopack ? [...inBaseUrl, specifier] : [specifier, ...inBaseUrl]
  return [...written(sources), ...named, ...written(unslashed), ...written(declarations)]
}

/**
 * The lists of specifiers to try for `specifier` written in `importer`, one for each of
 * `configPaths`, equal ones once.
 */
export function specifierListsFor(
  configPaths: readonly ConfigPaths[],
  importer: string,
  specifier: string,
): string[][] {
  const lists = configPaths.map((paths) => specifiersFor(paths, importer, specifier))
  return new Map(lists.map((list) => [list.join('\0'), list])).values().toArray()
}
