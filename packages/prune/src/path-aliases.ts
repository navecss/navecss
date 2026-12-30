/**
 * The `paths` aliases of the project's config chain, and the places an alias could have sent a
 * specifier: a `paths` entry lists targets in order, and the first that exists wins, so a file
 * created at an earlier target changes what the alias resolves to.
 */
import { existsSync, realpathSync } from 'node:fs'
import path from 'node:path'

import type { ConfigFile } from './config-chain.ts'

import { projectConfig } from './config-chain.ts'

/**
 * One `paths` entry: the pattern, and its targets as absolute path patterns, in the order the
 * config lists them.
 */
export interface PathAlias {
  readonly pattern: string
  readonly targets: readonly string[]
}

interface CompilerOptions {
  readonly baseUrl?: unknown
  readonly paths?: unknown
}

/**
 * The `compilerOptions` of a parsed config, or none.
 */
export function compilerOptionsOf(config: unknown): CompilerOptions {
  if (typeof config !== 'object' || config === null) return {}
  const options = (config as { compilerOptions?: unknown }).compilerOptions
  return typeof options === 'object' && options !== null ? options : {}
}

/**
 * The directories the settings of the config in `file` can be relative to: its own, and for an
 * extended config that is a symbolic link, the one it links to.
 */
function directoriesOf(configs: readonly ConfigFile[], file: string): string[] {
  const own = path.dirname(file)
  if (file === projectConfig(configs)?.file || !existsSync(file)) return [own]
  return [...new Set([own, path.dirname(realpathSync(file))])]
}

/**
 * The directories the `baseUrl` of the config in `file` names, `${configDir}` expanded. `null` names
 * the directory of the project on webpack.
 */
function baseUrlsOf(configs: readonly ConfigFile[], { file, config }: ConfigFile): string[] {
  const { baseUrl } = compilerOptionsOf(config)
  const root = rootDirectoryOf(configs, file)
  if (baseUrl === null) return [root]
  if (typeof baseUrl !== 'string') return []
  const expanded = expandConfigDir(baseUrl, root)
  return directoriesOf(configs, file).map((directory) => path.resolve(directory, expanded))
}

/**
 * The directories a `paths` target may be relative to: the directory of the config that sets the
 * `paths`, the project's, and every `baseUrl` the chain sets. Taking all of them can only add places
 * to watch.
 */
function basesOf(configs: readonly ConfigFile[], definer: ConfigFile): string[] {
  const baseUrls = configs.flatMap((one) => baseUrlsOf(configs, one))
  const own = directoriesOf(configs, definer.file)
  return [...new Set([...own, rootDirectoryOf(configs, definer.file), ...baseUrls])]
}

const CONFIG_DIR = /\$\{configDir\}/gu

/**
 * The directory of the config the project is built from, which `${configDir}` in a `paths` target
 * stands for.
 */
function rootDirectoryOf(configs: readonly ConfigFile[], file: string): string {
  return path.dirname(configs[0]?.file ?? file)
}

/**
 * The text with each `${configDir}` in it replaced by `root`, or as written without one.
 */
export function expandConfigDir(text: string, root: string | undefined): string {
  return root === undefined ? text : text.replaceAll(CONFIG_DIR, () => root)
}

/**
 * Whether a config writes `${configDir}` in its `baseUrl` or `paths`.
 */
export function hasConfigDir(config: unknown): boolean {
  const { baseUrl, paths } = compilerOptionsOf(config)
  return JSON.stringify([baseUrl, paths]).includes('${configDir}')
}

/**
 * A `paths` target made absolute: the one `${configDir}` makes absolute, or the target relative to
 * `base`, also when it starts with a slash, as in both bundlers. The slash at the end of one is
 * kept: it names a directory. Without a `root`, `${configDir}` is a directory of that name.
 */
export function absoluteTarget(target: string, base: string, root: string | undefined): string {
  if (target.startsWith('/')) return path.join(base, target)
  const expanded = expandConfigDir(target, root)
  const resolved = path.resolve(base, expanded)
  return expanded.endsWith('/') && !resolved.endsWith('/') ? `${resolved}/` : resolved
}

/**
 * A `paths` target as absolute path patterns, one for each of the `bases` it can start from.
 */
function absoluteTargets(target: string, bases: readonly string[], root: string): string[] {
  return [...new Set(bases.map((base) => path.resolve(absoluteTarget(target, base, root))))]
}

/**
 * The `paths` aliases the chain sets, with their targets made absolute, and for each `baseUrl` the
 * alias of every bare specifier to that directory, which is tried before `node_modules` whether or
 * not there is a `paths`.
 */
export function pathAliasesOf(configs: readonly ConfigFile[]): PathAlias[] {
  const baseUrlAliases = configs.flatMap((one) =>
    baseUrlsOf(configs, one).map((base) => ({ pattern: '*', targets: [path.resolve(base, '*')] })),
  )
  const pathsAliases = configs.flatMap((definer) => {
    const { paths } = compilerOptionsOf(definer.config)
    if (typeof paths !== 'object' || paths === null) return []
    const bases = basesOf(configs, definer)
    const root = rootDirectoryOf(configs, definer.file)
    return Object.entries(paths).map(([pattern, targets]) => ({
      pattern,
      targets: (Array.isArray(targets) ? targets : [])
        .filter((target): target is string => typeof target === 'string')
        .flatMap((target) => absoluteTargets(target, bases, root)),
    }))
  })
  return [...pathsAliases, ...baseUrlAliases]
}

/**
 * What a `*` in the pattern stands for in the specifier, `''` for a pattern with none that the
 * specifier equals, or `undefined` when the pattern does not match.
 */
export function capturedBy(pattern: string, specifier: string): string | undefined {
  const star = pattern.indexOf('*')
  if (star === -1) return pattern === specifier ? '' : undefined
  const prefix = pattern.slice(0, star)
  const suffix = pattern.slice(star + 1)
  const isMatch =
    specifier.length >= prefix.length + suffix.length &&
    specifier.startsWith(prefix) &&
    specifier.endsWith(suffix)
  return isMatch ? specifier.slice(prefix.length, specifier.length - suffix.length) : undefined
}

/**
 * The target with its first `*` replaced by what the pattern captured, as written; a target with
 * no `*` as it is.
 */
export function substituted(target: string, captured: string): string {
  const star = target.indexOf('*')
  return star === -1 ? target : `${target.slice(0, star)}${captured}${target.slice(star + 1)}`
}

/**
 * Every path the aliases could send `specifier` to, absolute and without an extension.
 */
export function aliasCandidates(aliases: readonly PathAlias[], specifier: string): string[] {
  return aliases.flatMap(({ pattern, targets }) => {
    const captured = capturedBy(pattern, specifier)
    if (captured === undefined) return []
    return targets.map((target) => substituted(target, captured))
  })
}
