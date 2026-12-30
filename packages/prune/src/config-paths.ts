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
import type { PathsStart } from './next-version.ts'
import type { PathAlias } from './path-aliases.ts'

import { projectConfig, readingsOf } from './config-chain.ts'
import { placeOf } from './config-extends.ts'
import { absoluteTarget, compilerOptionsOf, expandConfigDir } from './path-aliases.ts'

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
