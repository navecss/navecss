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

import { projectConfig, readingsOf, startChain } from './config-chain.ts'
import { placeOf } from './config-extends.ts'
import { absoluteTarget, compilerOptionsOf, expandConfigDir, hasConfigDir } from './path-aliases.ts'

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
 * only the `baseUrl` of the same config applies to its `paths`. `root` replaces `${configDir}`.
 */
function ownSettings(
  config: unknown,
  context: {
    readonly directory: string
    readonly reading: Reading
    readonly root: string | undefined
  },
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
    readonly root: string | undefined
  },
): Settings {
  const { above, configs, project, reading, root } = context
  const below = { configs, project, reading, root, above: [...above, config] }
  const extended = config.extended[reading]
  let settings: Settings = {}
  for (const { file } of extended) {
    const base = configs.find((one) => one.file === file)
    if (base === undefined || below.above.includes(base)) continue
    settings = withSettings(settings, settingsAt(base, below), reading)
  }
  const directory = path.dirname(placeOf(config.file, project, reading))
  const own = ownSettings(config.config, { directory, reading, root })
  return withSettings(settings, own, reading)
}

/**
 * The targets of one `paths` entry, absolute.
 */
function targetsOf(value: unknown, base: string, root: string | undefined): string[] {
  return (Array.isArray(value) ? value : [])
    .filter((target): target is string => typeof target === 'string')
    .map((target) => absoluteTarget(target, base, root))
}

/**
 * The entries of `options`, a later one over an earlier one. Their targets start from `start`, or
 * without one from the directory of each option.
 */
function aliasesOf(
  options: readonly PathsOption[],
  root: string | undefined,
  start?: string,
): PathAlias[] {
  const targets = new Map<string, string[]>()
  for (const { directory, entries } of options) {
    for (const [pattern, value] of Object.entries(entries)) {
      targets.set(pattern, targetsOf(value, start ?? directory, root))
    }
  }
  return [...targets].map(([pattern, list]) => ({ pattern, targets: list }))
}

/**
 * The directory Next.js starts the `paths` in effect at `config` from, as its own lookup finds it:
 * that of the last config the lookup leads to that sets `paths`, or `undefined` for none. `above`
 * holds the configs being read, so a circular chain ends.
 */
function startOfPaths(
  config: ConfigFile,
  configs: readonly ConfigFile[],
  above: readonly ConfigFile[] = [],
): string | undefined {
  if (compilerOptionsOf(config.config).paths !== undefined) return path.dirname(config.file)
  const within = [...above, config]
  return config.startConfigs
    .map((file) => configs.find((one) => one.file === file && !within.includes(one)))
    .map((base) => base && startOfPaths(base, configs, within))
    .findLast((start) => start !== undefined)
}

/**
 * Where Next.js finds that the `paths` of the project's config, `config`, start, or `undefined`
 * when it takes the project directory: it finds no config that sets them, or one it reads on the
 * way sets `baseUrl`.
 */
function foundStart(config: ConfigFile, configs: readonly ConfigFile[]): string | undefined {
  const hasBaseUrl = startChain(configs).some(
    (one) => typeof compilerOptionsOf(one.config).baseUrl === 'string',
  )
  return hasBaseUrl ? undefined : startOfPaths(config, configs)
}

/**
 * Where `${configDir}` is replaced by the project directory.
 */
interface Replaced {
  readonly inBaseUrl: boolean
  readonly inTargets: boolean
}

const EVERYWHERE: Replaced = { inBaseUrl: true, inTargets: true }
const NOWHERE: Replaced = { inBaseUrl: false, inTargets: false }

/**
 * The ways a chain that writes `${configDir}` is read. webpack gets a `baseUrl` from TypeScript
 * with it replaced, and a target that has it replaced leads nowhere from there, so what comes next
 * is also looked for under the replaced `baseUrl`. In a `jsconfig.json` nothing is replaced.
 */
const WHEN_WRITTEN: Readonly<Record<Reading, readonly Replaced[]>> = {
  typescript: [EVERYWHERE, { inBaseUrl: true, inTargets: false }, NOWHERE],
  turbopack: [EVERYWHERE, NOWHERE],
}

/**
 * How a config is read: the bundler's way, and where `${configDir}` is replaced.
 */
interface ReadAs {
  readonly reading: Reading
  readonly replaced: Replaced
}

/**
 * The `paths` and `baseUrl` in effect, read as `readAs` says. On webpack a `baseUrl` applies to
 * `paths` whichever config sets either. Without one, `paths` start from each of `starts`, and a
 * start from the config that sets them is also one from where Next.js finds that they start, or from
 * the project directory when it finds nothing. A `null` one names the project directory from Next.js
 * 16.3 on, and both places are followed for it on every version.
 */
function configPathsUnder(
  configs: readonly ConfigFile[],
  starts: readonly PathsStart[],
  { reading, replaced }: ReadAs,
): ConfigPaths[] {
  const config = projectConfig(configs)
  if (config === undefined) return [{ baseUrl: undefined, paths: [], reading }]
  const directory = path.dirname(config.file)
  const root = replaced.inBaseUrl ? directory : undefined
  const targetRoot = replaced.inTargets ? directory : undefined
  const context = { configs, reading, root, above: [], project: config.file }
  const { baseUrl, paths = [] } = settingsAt(config, context)
  const under = (base?: string, start?: string): ConfigPaths => {
    return { baseUrl: base, paths: aliasesOf(paths, targetRoot, start), reading }
  }
  if (reading === 'turbopack') return [under(baseUrl ?? undefined)]
  if (typeof baseUrl === 'string') return [under(baseUrl, baseUrl)]
  if (baseUrl === null) return [under(directory, directory), under()]
  const places = {
    config: [...paths.map((one) => one.directory), foundStart(config, configs) ?? directory],
    project: [directory],
  }
  const all = new Set(starts.flatMap((start) => places[start]))
  return [...all].map((start) => under(undefined, start))
}

/**
 * The `paths` and `baseUrl` in effect for the config chain `configs`, under each of `readings`.
 * `starts` is where webpack can start `paths` with no `baseUrl`. A chain that writes `${configDir}`
 * is read with it replaced, since `next.config` can alias the file that names, and with it left in
 * the targets, since neither bundler gets to that file through `paths`: both go on to what comes
 * next (`WHEN_WRITTEN`).
 */
export function configPathsOf(
  configs: readonly ConfigFile[],
  starts: readonly PathsStart[],
  readings = readingsOf(configs),
): ConfigPaths[] {
  const isWritten = configs.some(({ config }) => hasConfigDir(config))
  return readings.flatMap((reading) =>
    (isWritten ? WHEN_WRITTEN[reading] : [EVERYWHERE]).flatMap((replaced) =>
      configPathsUnder(configs, starts, { reading, replaced }),
    ),
  )
}
