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
 * The directories the `baseUrl` of the config in `file` names, `${configDir}` expanded.
 */
function baseUrlsOf(configs: readonly ConfigFile[], { file, config }: ConfigFile): string[] {
  const { baseUrl } = compilerOptionsOf(config)
  if (typeof baseUrl !== 'string') return []
  const expanded = expandConfigDir(baseUrl, rootDirectoryOf(configs, file))
  return directoriesOf(configs, file).map((directory) => path.resolve(directory, expanded))
}

/**
 * The directories a `paths` target may be relative to: every `baseUrl` the chain sets, and the
 * directory of the config that sets the `paths`. Taking all of them can only add places to watch.
 */
function basesOf(configs: readonly ConfigFile[], definer: ConfigFile): string[] {
  const baseUrls = configs.flatMap((one) => baseUrlsOf(configs, one))
  return [...new Set([...directoriesOf(configs, definer.file), ...baseUrls])]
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
 * The text with each `${configDir}` in it replaced by `root`.
 */
export function expandConfigDir(text: string, root: string): string {
  return text.replaceAll(CONFIG_DIR, () => root)
}

/**
 * A `paths` target as absolute path patterns: the one `${configDir}` makes absolute, or the target
 * relative to each of the `bases`.
 */
function absoluteTargets(target: string, bases: readonly string[], root: string): string[] {
  const expanded = expandConfigDir(target, root)
  return path.isAbsolute(expanded) ? [expanded] : bases.map((base) => path.resolve(base, expanded))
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
