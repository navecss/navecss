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
import type { FindStartConfig } from './config-start.ts'

import {
  createPackageConfigFinder,
  extendsCandidates,
  isFile,
  isPathValue,
  placeOf,
  READINGS,
} from './config-extends.ts'
import { createStartConfigFinder } from './config-start.ts'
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
 * The `extends` values of a config each reading follows, in order. Turbopack follows one string and
 * passes over a list. Webpack follows neither when the project has a `jsconfig.json` in place of a
 * `tsconfig.json`, since it reads that file alone: `isJsConfig` says it does.
 */
function extendsOf(config: unknown, isJsConfig: boolean): Readonly<Record<Reading, string[]>> {
  if (typeof config !== 'object' || config === null) return { typescript: [], turbopack: [] }
  const { extends: value } = config as { extends?: unknown }
  const values = listOf(value).filter((one) => typeof one === 'string')
  return { typescript: isJsConfig ? [] : values, turbopack: Array.isArray(value) ? [] : values }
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
 * One `extends` value of a config, the directory it is looked for from, and the file it names, or
 * `undefined` when it names none.
 */
export interface ExtendedConfig {
  readonly value: string
  readonly directory: string
  readonly file: string | undefined
}

export interface ConfigFile {
  readonly file: string
  /**
   * The parsed config, or `undefined` for a file that is not there or is not a config.
   */
  readonly config: unknown
  /**
   * What the config extends under each reading, in order.
   */
  readonly extended: Readonly<Record<Reading, readonly ExtendedConfig[]>>
  /**
   * The file each value webpack follows leads to when Next.js looks for where `paths` start, in
   * order, `undefined` for one it does not find.
   */
  readonly startConfigs: readonly (string | undefined)[]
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
 * Adds the config file and everything it names, recursively, to `found`. `project` is the config
 * the chain starts from, and `isJsConfig` whether it is a `jsconfig.json` in place of a
 * `tsconfig.json`.
 */
function addChain(
  found: Map<string, ConfigFile>,
  file: string,
  context: {
    readonly findPackageConfig: FindPackageConfig
    readonly findStartConfig: FindStartConfig
    readonly isJsConfig: boolean
    readonly project: string
  },
): void {
  if (found.has(file) || isDirectory(file)) return
  const { findPackageConfig, findStartConfig, isJsConfig, project } = context
  const config = readConfig(file)
  const values = extendsOf(config, isJsConfig)
  const candidatesUnder = (
    reading: Reading,
  ): (Omit<ExtendedConfig, 'file'> & { readonly candidates: string[] })[] => {
    const place = placeOf(file, project, reading)
    return values[reading].map((value) => ({
      value,
      directory: path.dirname(place),
      candidates: extendsCandidates(place, value, reading, findPackageConfig),
    }))
  }
  const named = {
    typescript: candidatesUnder('typescript'),
    turbopack: candidatesUnder('turbopack'),
  }
  const extendedUnder = (reading: Reading): ExtendedConfig[] =>
    named[reading].map(({ value, directory, candidates }) => ({
      value,
      directory,
      file: candidates.find((one) => isFile(one)),
    }))
  const extended = {
    typescript: extendedUnder('typescript'),
    turbopack: extendedUnder('turbopack'),
  }
  const startConfigs = extended.typescript.map((one) =>
    isPathValue(one.value) ? one.file : findStartConfig(one.directory, one.value),
  )
  found.set(file, { file, config, extended, startConfigs })
  const extendedFiles = READINGS.flatMap((reading) =>
    named[reading].flatMap(({ candidates }) => candidates),
  )
  const startFiles = startConfigs.filter((one) => one !== undefined)
  for (const next of [...extendedFiles, ...startFiles, ...referencesOf(file, config)]) {
    addChain(found, next, context)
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
  const findStartConfig = createStartConfigFinder()
  for (const name of [tsconfigPath, 'jsconfig.json']) {
    const file = path.join(dir, name)
    addChain(found, file, {
      project: file,
      findPackageConfig,
      findStartConfig,
      isJsConfig: name !== tsconfigPath,
    })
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
 * The project's config and every config `namedBy` leads to from it, directly or not, each once.
 */
function chainOf(
  configs: readonly ConfigFile[],
  namedBy: (config: ConfigFile) => readonly (string | undefined)[],
): ConfigFile[] {
  const chain = new Set<ConfigFile>()
  const add = (config: ConfigFile | undefined): void => {
    if (config === undefined || chain.has(config)) return
    chain.add(config)
    for (const file of namedBy(config)) add(configs.find((one) => one.file === file))
  }
  add(projectConfig(configs))
  return [...chain]
}

/**
 * The project's config and every config it extends under `reading`, directly or not, each once. The
 * ones it only references are left out: Next.js does not read them, so a build does not fail on
 * one, and an edit to one moves no import.
 */
export function extendsChain(configs: readonly ConfigFile[], reading: Reading): ConfigFile[] {
  return chainOf(configs, ({ extended }) => extended[reading].map(({ file }) => file))
}

/**
 * The project's config and every config Next.js reads when it looks, a second time, for where
 * `paths` start, directly or not, each once.
 */
export function startChain(configs: readonly ConfigFile[]): ConfigFile[] {
  return chainOf(configs, ({ startConfigs }) => startConfigs)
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
    const missing = extended[reading].find((one) => one.file === undefined)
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
 * The readings to apply: each that can read its chain, or both when neither can.
 */
export function readingsOf(configs: readonly ConfigFile[]): readonly Reading[] {
  const readable = READINGS.filter((reading) => problemUnder(configs, reading) === undefined)
  return readable.length > 0 ? readable : READINGS
}
