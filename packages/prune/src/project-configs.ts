/**
 * The configs that say where an import leads, for the directory it is written in. When the app has
 * a `tsconfig.json`, or the config `typescript.tsconfigPath` names in its place, both of Next.js's
 * bundlers use it for every file. When it has none, they differ: webpack uses the app's
 * `jsconfig.json` for every file, and nothing that config extends; Turbopack uses the
 * `tsconfig.json`, else the `jsconfig.json`, nearest to the file, with what it extends, whether it
 * is in a workspace package, in a directory of the app or above the app. Both are read then,
 * whichever bundler runs, since the two share one record: reading a file one of them does not
 * bundle is safe, and missing one is not.
 *
 * In a package under `node_modules` the configs apply in part (`settingsInPackage`).
 */
import path from 'node:path'

import type { ConfigFile, UnreadableConfig } from './config-chain.ts'
import type { Reading } from './config-extends.ts'
import type { ConfigPaths } from './config-paths.ts'
import type { PathsStart } from './next-version.ts'
import type { PathAlias } from './path-aliases.ts'
import type { ResolutionInputs } from './resolution-inputs.ts'

import { projectConfig, resolverConfigs, unreadableConfig } from './config-chain.ts'
import { isFile, READINGS } from './config-extends.ts'
import { configPathsOf } from './config-paths.ts'
import { noteExtendedPackage } from './extended-package.ts'
import { pathsStartsOf } from './next-version.ts'
import { pathAliasesOf } from './path-aliases.ts'
import { isDependencyPath, isInPackages, isPathSpecifier } from './source-files.ts'

const TSCONFIG = 'tsconfig.json'
const JSCONFIG = 'jsconfig.json'

/**
 * Which project the configs are read for.
 */
export interface ProjectPlace {
  readonly dir: string
  /**
   * The `typescript.tsconfigPath` of `next.config`, when it sets one: the config it names, relative
   * to `dir`, takes the place of the `tsconfig.json`.
   */
  readonly tsconfigPath?: string | undefined
  /**
   * The `transpilePackages` of `next.config`. Turbopack applies the `paths` and `baseUrl` to an
   * import in one of these packages, as to one in the app. Webpack applies no `paths` there, and the
   * `baseUrl` only to an import that nothing else answers.
   */
  readonly transpilePackages?: readonly string[] | undefined
}

/**
 * What the configs for one directory set.
 */
interface ImportSettings {
  /**
   * Every place the `paths` and `baseUrl` could send an import, to be watched.
   */
  readonly aliases: readonly PathAlias[]
  /**
   * The `paths` and `baseUrl` to resolve with, one entry per way they are read.
   */
  readonly paths: readonly ConfigPaths[]
}

export interface ProjectConfigs {
  /**
   * The settings for an import written in `directory`.
   */
  readonly settingsFor: (directory: string) => ImportSettings
  /**
   * The config that stops every bundler, or `undefined`. A config only Turbopack reads is never
   * one: when it cannot be read, Turbopack's build fails by itself.
   */
  readonly unreadable: UnreadableConfig | undefined
}

/**
 * A config chain, and the bundlers' readings of it that count: each that can read it, when left out.
 */
interface Chain {
  readonly configs: readonly ConfigFile[]
  readonly readings?: readonly Reading[]
}

/**
 * The settings of several config chains, each read on its own.
 */
type SettingsOf = (...chains: readonly Chain[]) => ImportSettings

/**
 * Reads the settings of config chains in a project where webpack starts `paths` from `starts`.
 */
function settingsReader(starts: readonly PathsStart[]): SettingsOf {
  return (...chains) => ({
    aliases: chains.flatMap(({ configs }) => pathAliasesOf(configs)),
    paths: chains.flatMap(({ configs, readings }) => configPathsOf(configs, starts, readings)),
  })
}

/**
 * Notes the config files read, and how each package they extend was found: from the directory each
 * reading looks for it, which differ for a config that is a symbolic link.
 */
function noteConfigs(inputs: ResolutionInputs, configs: readonly ConfigFile[]): void {
  for (const { file, extended } of configs) {
    inputs.files.add(file)
    const named = READINGS.flatMap((reading) => extended[reading])
    for (const one of named) if (!isPathSpecifier(one.value)) noteExtendedPackage(inputs, one)
  }
}

/**
 * Webpack's reading of the app's `jsconfig.json`, `config`: the file by itself, or nothing without
 * one.
 */
function webpackAlone(config: ConfigFile | undefined): Chain {
  return { configs: config === undefined ? [] : [config], readings: ['typescript'] }
}

/**
 * The same configs for every file, `unreadable` when a bundler cannot read them.
 */
function sharedConfigs(chain: Chain, settingsOf: SettingsOf): ProjectConfigs {
  const settings = settingsOf(chain)
  return { settingsFor: () => settings, unreadable: unreadableConfig(chain.configs) }
}

/**
 * The configs of a project without a `tsconfig.json`, given the ones read for its directory `dir`.
 */
function nearestConfigs(
  dir: string,
  configs: readonly ConfigFile[],
  { inputs, settingsOf }: { readonly inputs: ResolutionInputs; readonly settingsOf: SettingsOf },
): ProjectConfigs {
  const main = projectConfig(configs)
  const byWebpack = webpackAlone(main)
  const own = settingsOf({ configs })
  const known = new Map(main === undefined ? [] : [[dir, own]])
  const search = (directory: string): ImportSettings => {
    const files = [TSCONFIG, JSCONFIG].map((name) => path.join(directory, name))
    if (files.some((file) => isFile(file))) {
      const nearest = resolverConfigs(directory)
      noteConfigs(inputs, nearest)
      return settingsOf(byWebpack, { configs: nearest, readings: ['turbopack'] })
    }
    // A config created here would be the nearest one.
    for (const file of files) inputs.files.add(file)
    const parent = path.dirname(directory)
    if (parent !== directory) return settingsFor(parent)
    // Turbopack has no config here, so it takes the import as written.
    return settingsOf(byWebpack, { configs: [], readings: ['turbopack'] })
  }
  const settingsFor = (directory: string): ImportSettings => {
    const settings = known.get(directory) ?? search(directory)
    known.set(directory, settings)
    return settings
  }
  return { settingsFor, unreadable: unreadableConfig(configs) }
}

/**
 * The settings for an import in a package under `node_modules`, given the project's. Webpack applies
 * their `baseUrl` there and not their `paths`, and Turbopack neither.
 */
function settingsInPackage({ paths }: ImportSettings): ImportSettings {
  const inPackage = paths.map(({ baseUrl, reading }) => ({
    baseUrl: reading === 'typescript' ? baseUrl : undefined,
    paths: [],
    reading,
  }))
  return { aliases: [], paths: inPackage }
}

/**
 * The `configs` of the project in `dir`, with the settings for its packages: in one of
 * `transpilePackages`, the ones Turbopack applies to the app's own files count as well.
 */
function withPackages(
  configs: ProjectConfigs,
  { dir, transpilePackages = [] }: ProjectPlace,
): ProjectConfigs {
  const settingsFor = (directory: string): ImportSettings => {
    if (!isDependencyPath(directory)) return configs.settingsFor(directory)
    const inPackage = settingsInPackage(configs.settingsFor(dir))
    if (!isInPackages(directory, transpilePackages)) return inPackage
    const { aliases, paths } = configs.settingsFor(directory)
    const onTurbopack = paths.filter(({ reading }) => reading === 'turbopack')
    return { aliases, paths: [...inPackage.paths, ...onTurbopack] }
  }
  return { settingsFor, unreadable: configs.unreadable }
}

/**
 * Reads the configs of the project. The files they are read from, the places a nearer one would be
 * and how each package they extend was found are noted in `inputs`. When `next.config` names a
 * config that is not there, Turbopack stops, so only webpack's reading is left.
 */
export function readProjectConfigs(place: ProjectPlace, inputs: ResolutionInputs): ProjectConfigs {
  const { dir, tsconfigPath } = place
  const configs = resolverConfigs(dir, tsconfigPath)
  const settingsOf = settingsReader(pathsStartsOf(dir))
  const main = projectConfig(configs)
  const named = path.join(dir, tsconfigPath ?? TSCONFIG)
  if (tsconfigPath !== undefined && main?.file !== named) {
    // What the `jsconfig.json` extends is not read, so an edit to it changes nothing.
    const looked = new Set([named, path.join(dir, JSCONFIG)])
    for (const { file } of configs) if (looked.has(file)) inputs.files.add(file)
    return withPackages(sharedConfigs(webpackAlone(main), settingsOf), place)
  }
  noteConfigs(inputs, configs)
  const read =
    main?.file === named
      ? sharedConfigs({ configs }, settingsOf)
      : nearestConfigs(dir, configs, { inputs, settingsOf })
  return withPackages(read, place)
}
