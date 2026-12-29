/**
 * Where the project's config says imports lead: the `paths` and `baseUrl` its `extends` chain leaves
 * in effect, as each of Next.js's bundlers reads them. `lookups.ts` applies them to an import. The
 * resolver is not given the config, since it would also apply options Next.js does not read
 * (`customConditions`, `moduleSuffixes`, `rootDirs`, `references`) and resolve to a file no build
 * bundles.
 */
import path from 'node:path'

import type { ConfigFile } from './config-chain.ts'
import type { Reading } from './config-extends.ts'
import type { PathAlias } from './path-aliases.ts'

import { projectConfig, readingsOf } from './config-chain.ts'
import { placeOf } from './config-extends.ts'
import { compilerOptionsOf, expandConfigDir } from './path-aliases.ts'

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
 * The options in effect at one config of the chain. No config sets one that is left out, and a
 * config removes the one it inherits when it is `undefined`.
 */
interface Settings {
  /**
   * The directory `baseUrl` names.
   */
  readonly baseUrl?: string | undefined
  /**
   * Whether any config sets a `baseUrl`, also one that is not in effect.
   */
  readonly hasBaseUrl: boolean
  /**
   * The `paths` in effect, a later one over an earlier one, key by key.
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
 * The directory a `baseUrl` names, or `undefined` when it is not a string.
 */
function namedDirectory(baseUrl: unknown, directory: string, root: string): string | undefined {
  if (typeof baseUrl !== 'string') return undefined
  return path.resolve(directory, expandConfigDir(baseUrl, root))
}

/**
 * The options a config sets itself, relative to `directory`. On webpack `null` removes an inherited
 * option, and on Turbopack it counts as not set. On Turbopack only the `baseUrl` of the same config
 * applies to its `paths`.
 */
function ownSettings(
  config: unknown,
  context: { readonly directory: string; readonly reading: Reading; readonly root: string },
): Settings {
  const { directory, reading, root } = context
  const options = compilerOptionsOf(config)
  const isRemoved = (option: unknown): boolean => option === null && reading === 'typescript'
  const baseUrl = namedDirectory(options.baseUrl, directory, root)
  const start = (reading === 'turbopack' ? baseUrl : undefined) ?? directory
  const paths = isObject(options.paths) ? [{ directory: start, entries: options.paths }] : undefined
  return {
    hasBaseUrl: baseUrl !== undefined,
    ...((baseUrl !== undefined || isRemoved(options.baseUrl)) && { baseUrl }),
    ...((paths !== undefined || isRemoved(options.paths)) && { paths }),
  }
}

/**
 * `over` on top of `under`. The `paths` of a config are added to the ones it inherits on Turbopack,
 * and replace them on webpack.
 */
function withSettings(under: Settings, over: Settings, reading: Reading): Settings {
  const settings = { ...under, ...over, hasBaseUrl: under.hasBaseUrl || over.hasBaseUrl }
  if (reading === 'typescript') return settings
  return { ...settings, paths: [...(under.paths ?? []), ...(over.paths ?? [])] }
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
  let settings: Settings = { hasBaseUrl: false }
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
 * The `paths` and `baseUrl` in effect under `reading`. On webpack the `baseUrl` in effect applies
 * to `paths` whichever config sets either, and one a config has removed leaves them starting from
 * the project.
 */
function configPathsUnder(configs: readonly ConfigFile[], reading: Reading): ConfigPaths {
  const config = projectConfig(configs)
  if (config === undefined) return { baseUrl: undefined, paths: [], reading }
  const root = path.dirname(config.file)
  const context = { configs, reading, above: [], project: config.file }
  const { baseUrl, hasBaseUrl, paths = [] } = settingsAt(config, context)
  const start = baseUrl ?? (hasBaseUrl ? root : undefined)
  const targets = new Map<string, string[]>()
  for (const { directory, entries } of paths) {
    const base = reading === 'turbopack' ? directory : (start ?? directory)
    const own = Object.entries(entries)
    for (const [pattern, value] of own) {
      targets.set(pattern, targetsOf(value, base, root))
    }
  }
  return {
    baseUrl,
    paths: [...targets].map(([pattern, list]) => ({ pattern, targets: list })),
    reading,
  }
}

/**
 * The `paths` and `baseUrl` in effect for the config chain `configs`, under each of `readings`.
 */
export function configPathsOf(
  configs: readonly ConfigFile[],
  readings = readingsOf(configs),
): ConfigPaths[] {
  return readings.map((reading) => configPathsUnder(configs, reading))
}
