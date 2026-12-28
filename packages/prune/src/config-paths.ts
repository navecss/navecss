/**
 * Where the project's config sends an import: the `paths` and `baseUrl` its `extends` chain leaves
 * in effect, matched as Next.js's bundlers match them. The two differ in places. A package
 * `extends` they take to different files is read both ways; elsewhere one of them is followed, and
 * the code says which. The resolver is not given the config, since it would also apply options
 * Next.js does not read (`customConditions`, `moduleSuffixes`, `rootDirs`, `references`) and
 * resolve to a file no build bundles.
 */
import { realpathSync } from 'node:fs'
import path from 'node:path'

import type { ConfigFile } from './config-chain.ts'
import type { Reading } from './config-extends.ts'
import type { PathAlias } from './path-aliases.ts'

import { projectConfig, readingsOf } from './config-chain.ts'
import { capturedBy, compilerOptionsOf, expandConfigDir, substituted } from './path-aliases.ts'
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
}

/**
 * The options in effect at one config of the chain, each with the directory of the config that
 * sets it.
 */
interface Settings {
  readonly baseUrl?: string
  readonly paths?: { readonly directory: string; readonly entries: object }
}

/**
 * The options a config sets itself, relative to `directory`. One set to `null` counts as not set.
 */
function ownSettings(config: unknown, directory: string, root: string): Settings {
  const { baseUrl, paths } = compilerOptionsOf(config)
  return {
    ...(typeof baseUrl === 'string' && {
      baseUrl: path.resolve(directory, expandConfigDir(baseUrl, root)),
    }),
    ...(typeof paths === 'object' && paths !== null && { paths: { directory, entries: paths } }),
  }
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
    readonly reading: Reading
    readonly root: string
  },
): Settings {
  const { above, configs, reading, root } = context
  const below = { configs, reading, root, above: [...above, config] }
  let settings: Settings = {}
  for (const { files } of config.extended) {
    const base = configs.find((one) => one.file === files[reading])
    if (base === undefined || below.above.includes(base)) continue
    settings = { ...settings, ...settingsAt(base, below) }
  }
  // Turbopack, the default bundler, reads an extended config that is a symbolic link from the place
  // it links to, and the project's own config from the project.
  const directory = above.length === 0 ? root : path.dirname(realpathSync(config.file))
  return { ...settings, ...ownSettings(config.config, directory, root) }
}

/**
 * A `paths` target made absolute. The slash at the end of one is kept: it names a directory.
 */
function absoluteTarget(target: string, base: string, root: string): string {
  const expanded = expandConfigDir(target, root)
  const resolved = path.resolve(base, expanded)
  return expanded.endsWith('/') && !resolved.endsWith('/') ? `${resolved}/` : resolved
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
 * The `paths` and `baseUrl` in effect under `reading`.
 */
function configPathsUnder(configs: readonly ConfigFile[], reading: Reading): ConfigPaths {
  const config = projectConfig(configs)
  if (config === undefined) return { baseUrl: undefined, paths: [] }
  const root = path.dirname(config.file)
  const { baseUrl, paths } = settingsAt(config, { configs, reading, root, above: [] })
  const base = baseUrl ?? paths?.directory ?? root
  return {
    baseUrl,
    paths: Object.entries(paths?.entries ?? {}).map(([pattern, value]) => ({
      pattern,
      targets: targetsOf(value, base, root),
    })),
  }
}

/**
 * The `paths` and `baseUrl` in effect for the project whose config chain is `configs`: one set,
 * or one per reading where the bundlers take an `extends` to different files.
 */
export function configPathsOf(configs: readonly ConfigFile[]): ConfigPaths[] {
  return readingsOf(configs).map((reading) => configPathsUnder(configs, reading))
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
 * The specifiers to try for `specifier` written in `importer`, in order, the first that resolves
 * being the one taken: each source target of the `paths` entry that governs it, the place `baseUrl`
 * gives it, and the specifier as written. What is left when nothing else is there comes last: the
 * targets that end in a slash, without it, since Turbopack takes `./lib/f.js/` to the file, and then
 * the entry's declaration targets, which hold no code. A relative specifier, and any specifier in a
 * dependency, is only tried as written. An absolute one can have an alias, which Turbopack follows
 * and webpack does not, and `baseUrl` never applies to it. Trying `baseUrl` ahead of a package of
 * the same name is Turbopack's order.
 */
export function specifiersFor(
  { baseUrl, paths }: ConfigPaths,
  importer: string,
  specifier: string,
): string[] {
  if (isRelativeSpecifier(specifier) || isDependencyPath(importer)) return [specifier]
  // A specifier may open with `#`, which is then part of its name.
  const mark = specifier.slice(1).search(/[#?]/u)
  const name = mark === -1 ? specifier : specifier.slice(0, mark + 1)
  const query = specifier.slice(name.length)
  const { sources, declarations, unslashed } = aliasTargets(paths, name)
  if (baseUrl !== undefined && !path.isAbsolute(name)) sources.push(`${baseUrl}/${name}`)
  const directory = path.dirname(importer)
  const [first, files, last] = [sources, unslashed, declarations].map((targets) =>
    targets.map((target) => `${specifierOf(directory, target)}${query}`),
  )
  return [...first!, specifier, ...files!, ...last!]
}
