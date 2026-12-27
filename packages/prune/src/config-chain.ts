/**
 * The files the project's config is read from: `tsconfig.json`, else `jsconfig.json`, and every
 * config either names, through `extends` and `references`. A file that was looked for and not found
 * is in the list all the same, since creating it can change what an import resolves to; a directory
 * is never in it, since a bundler cannot depend on one as a file.
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { ResolverFactory } from 'oxc-resolver'

import { parseConfig } from './config-text.ts'

const CONFIG_NAMES = ['tsconfig.json', 'jsconfig.json'] as const

/**
 * Whether a path is a file.
 */
function isFile(file: string): boolean {
  return statSync(file, { throwIfNoEntry: false })?.isFile() === true
}

type FindPackageConfig = (from: string, value: string) => string | undefined

/**
 * Finds the config a package provides, by TypeScript's rules: the file its `tsconfig` field names,
 * else its `tsconfig.json`, or, for a path in the package, that file, through `exports` when it has
 * them. A package that gives none of those is tried by its `main`. What it reads is kept, so each
 * read of a chain makes its own.
 */
function createPackageConfigFinder(): FindPackageConfig {
  const factories = ['tsconfig', 'main'].map(
    (field) =>
      new ResolverFactory({
        conditionNames: ['require', 'types', 'node', 'import'],
        extensions: ['.json'],
        mainFields: [field],
        mainFiles: ['tsconfig'],
      }),
  )
  return (from, value) =>
    factories
      .map((factory) => factory.sync(path.dirname(from), value).path)
      .find((file) => file !== undefined)
}

/**
 * The paths an `extends` value could name from the config at `from`: a relative path as written and
 * with `.json`, and the `tsconfig.json` in it when neither is a file, or the file a package of that
 * name provides.
 */
function extendsCandidates(
  from: string,
  value: string,
  findPackageConfig: FindPackageConfig,
): string[] {
  if (value.startsWith('.') || path.isAbsolute(value)) {
    const target = path.resolve(path.dirname(from), value)
    if (target.endsWith('.json')) return [target]
    const files = [target, `${target}.json`]
    return files.some((file) => isFile(file))
      ? files
      : [...files, path.join(target, CONFIG_NAMES[0])]
  }
  const found = findPackageConfig(from, value)
  return found === undefined ? [] : [found]
}

/**
 * A value that is one string or a list, as a list.
 */
function listOf(value: unknown): unknown[] {
  if (typeof value === 'string') return [value]
  return Array.isArray(value) ? value : []
}

/**
 * The config file a project reference names: a config file as written, or the one in the directory.
 */
function referencedConfig(from: string, reference: unknown): string[] {
  const target = (reference as { path?: unknown } | null)?.path
  if (typeof target !== 'string') return []
  const resolved = path.resolve(path.dirname(from), target)
  return [resolved.endsWith('.json') ? resolved : path.join(resolved, 'tsconfig.json')]
}

/**
 * The `extends` values of a config, in order.
 */
function extendsOf(config: unknown): string[] {
  if (typeof config !== 'object' || config === null) return []
  return listOf((config as { extends?: unknown }).extends).filter(
    (value) => typeof value === 'string',
  )
}

/**
 * The config files the projects a config references are built from.
 */
function referencesOf(file: string, config: unknown): string[] {
  if (typeof config !== 'object' || config === null) return []
  return listOf((config as { references?: unknown }).references).flatMap((reference) =>
    referencedConfig(file, reference),
  )
}

/**
 * One `extends` value of a config, and the file it names, or `undefined` when it names none.
 */
interface ExtendedConfig {
  readonly value: string
  readonly file: string | undefined
}

export interface ConfigFile {
  readonly file: string
  /**
   * The parsed config, or `undefined` for a file that is not there or is not a config.
   */
  readonly config: unknown
  /**
   * What the config extends, in order.
   */
  readonly extended: readonly ExtendedConfig[]
}

/**
 * Whether a path is a directory.
 */
function isDirectory(file: string): boolean {
  return statSync(file, { throwIfNoEntry: false })?.isDirectory() === true
}

/**
 * The config at `file`, parsed, or `undefined`.
 */
function readConfig(file: string): unknown {
  if (!existsSync(file)) return undefined
  try {
    return parseConfig(readFileSync(file, 'utf8'))
  } catch {
    return undefined
  }
}

/**
 * Adds the config file and everything it names, recursively, to `found`.
 */
function addChain(
  found: Map<string, ConfigFile>,
  file: string,
  findPackageConfig: FindPackageConfig,
): void {
  if (found.has(file) || isDirectory(file)) return
  const config = readConfig(file)
  const named = extendsOf(config).map((value) => ({
    value,
    candidates: extendsCandidates(file, value, findPackageConfig),
  }))
  const extended = named.map(({ value, candidates }) => ({
    value,
    file: candidates.find((one) => isFile(one)),
  }))
  found.set(file, { file, config, extended })
  const extendedFiles = named.flatMap(({ candidates }) => candidates)
  for (const next of [...extendedFiles, ...referencesOf(file, config)]) {
    addChain(found, next, findPackageConfig)
  }
}

/**
 * The config files read for the project in `dir`, absolute, each with its parsed value: the one it
 * uses, and the `tsconfig.json` ahead of a `jsconfig.json` or of nothing, which is not there.
 */
export function resolverConfigs(dir: string): ConfigFile[] {
  const found = new Map<string, ConfigFile>()
  const findPackageConfig = createPackageConfigFinder()
  for (const name of CONFIG_NAMES) {
    const file = path.join(dir, name)
    addChain(found, file, findPackageConfig)
    if (existsSync(file)) break
  }
  return found.values().toArray()
}

export interface UnreadableConfig {
  /**
   * The config file the problem is in, absolute.
   */
  readonly file: string
  /**
   * Why the build cannot read it, as a clause that follows "the build cannot read this config:".
   */
  readonly reason: string
}

/**
 * The config the project uses, of the ones read for it, or `undefined` when it has none.
 */
export function projectConfig(configs: readonly ConfigFile[]): ConfigFile | undefined {
  return configs.find(({ file }) => isFile(file))
}

/**
 * The project's config and every config it extends, directly or not. The ones it only references are
 * left out: Next.js does not read them, so a build does not fail on one.
 */
function extendsChain(configs: readonly ConfigFile[]): ConfigFile[] {
  const chain = new Set<ConfigFile>()
  const add = (config: ConfigFile | undefined): void => {
    if (config === undefined || chain.has(config)) return
    chain.add(config)
    for (const { file } of config.extended) add(configs.find((one) => one.file === file))
  }
  add(projectConfig(configs))
  return [...chain]
}

/**
 * The first config of the project's `extends` chain that cannot be read, or `undefined` when all of
 * it can: a file that is not JSON, or an `extends` that names no file.
 */
export function unreadableConfig(configs: readonly ConfigFile[]): UnreadableConfig | undefined {
  const chain = extendsChain(configs)
  const unparsed = chain.find(({ config }) => config === undefined)
  if (unparsed) return { file: unparsed.file, reason: 'it could not be read as JSON' }
  for (const { file, extended } of chain) {
    const missing = extended.find((one) => one.file === undefined)
    if (missing) {
      return { file, reason: `extends '${missing.value}' names no config file it can read` }
    }
  }
  return undefined
}
