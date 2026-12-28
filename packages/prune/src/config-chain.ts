/**
 * The files the project's config is read from: `tsconfig.json`, or the file `next.config` names in
 * its place, else `jsconfig.json`, and every config either names, through `extends` and
 * `references`. A file that was looked for and not found is in the list all the same, since
 * creating it can change what an import resolves to; a directory is never in it, since a bundler
 * cannot depend on one as a file.
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'

import type { FindPackageConfig, Reading } from './config-extends.ts'

import { createPackageConfigFinder, extendsCandidates, isFile, READINGS } from './config-extends.ts'
import { parseConfig } from './config-text.ts'
import { parseJson5 } from './json5.ts'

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
 * One `extends` value of a config, and the file each reading takes it to name, or `undefined` when
 * it names none.
 */
interface ExtendedConfig {
  readonly value: string
  readonly files: Readonly<Record<Reading, string | undefined>>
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
 * The config at `file`, parsed, or `undefined`. A `jsconfig.json` may be JSON5, which webpack
 * accepts there and Turbopack does not.
 */
function readConfig(file: string): unknown {
  if (!existsSync(file)) return undefined
  try {
    const text = readFileSync(file, 'utf8')
    const config = parseConfig(text)
    const isJson5 = config === undefined && path.basename(file) === 'jsconfig.json'
    return isJson5 ? parseJson5(text) : config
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
    files: {
      typescript: candidates.typescript.find((one) => isFile(one)),
      turbopack: candidates.turbopack.find((one) => isFile(one)),
    },
  }))
  found.set(file, { file, config, extended })
  const extendedFiles = named.flatMap(({ candidates }) =>
    READINGS.flatMap((reading) => candidates[reading]),
  )
  for (const next of [...extendedFiles, ...referencesOf(file, config)]) {
    addChain(found, next, findPackageConfig)
  }
}

/**
 * The config files read for the project in `dir`, absolute, each with its parsed value: the one it
 * uses, and the `tsconfig.json` ahead of a `jsconfig.json` or of nothing, which is not there.
 * `tsconfigPath` is the `typescript.tsconfigPath` of `next.config`, relative to `dir`: Next.js then
 * never reads the `tsconfig.json`, even when nothing is at that path.
 */
export function resolverConfigs(dir: string, tsconfigPath = 'tsconfig.json'): ConfigFile[] {
  const found = new Map<string, ConfigFile>()
  const findPackageConfig = createPackageConfigFinder()
  for (const name of [tsconfigPath, 'jsconfig.json']) {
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
 * The project's config and every config it extends under `reading`, directly or not, each once. The
 * ones it only references are left out: Next.js does not read them, so a build does not fail on
 * one, and an edit to one moves no import.
 */
export function extendsChain(configs: readonly ConfigFile[], reading: Reading): ConfigFile[] {
  const chain = new Set<ConfigFile>()
  const add = (config: ConfigFile | undefined): void => {
    if (config === undefined || chain.has(config)) return
    chain.add(config)
    for (const { files } of config.extended) {
      add(configs.find((one) => one.file === files[reading]))
    }
  }
  add(projectConfig(configs))
  return [...chain]
}

/**
 * The first config of the `extends` chain under `reading` that cannot be read, or `undefined` when
 * all of it can: a file that is not JSON, or an `extends` that names no file.
 */
function problemUnder(
  configs: readonly ConfigFile[],
  reading: Reading,
): UnreadableConfig | undefined {
  const chain = extendsChain(configs, reading)
  const unparsed = chain.find(({ config }) => config === undefined)
  if (unparsed) return { file: unparsed.file, reason: 'it could not be read as JSON' }
  for (const { file, extended } of chain) {
    const missing = extended.find((one) => one.files[reading] === undefined)
    if (missing) {
      return { file, reason: `extends '${missing.value}' names no config file it can read` }
    }
  }
  return undefined
}

/**
 * The config neither reading can get past, or `undefined`. A chain one reading can read is one a
 * bundler builds with.
 */
export function unreadableConfig(configs: readonly ConfigFile[]): UnreadableConfig | undefined {
  const problems = READINGS.map((reading) => problemUnder(configs, reading))
  return problems.every((problem) => problem !== undefined) ? problems[0] : undefined
}

/**
 * The readings to apply: one when every `extends` of the chain names the same file under both,
 * else each that can read its chain, or both when neither can.
 */
export function readingsOf(configs: readonly ConfigFile[]): readonly Reading[] {
  const isSplit = READINGS.some((reading) =>
    extendsChain(configs, reading).some(({ extended }) =>
      extended.some(({ files }) => files.typescript !== files.turbopack),
    ),
  )
  if (!isSplit) return ['typescript']
  const readable = READINGS.filter((reading) => problemUnder(configs, reading) === undefined)
  return readable.length > 0 ? readable : READINGS
}
