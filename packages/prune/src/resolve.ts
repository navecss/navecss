/**
 * Resolving an import the way Next.js's bundlers do: tsconfig (or jsconfig) `paths`, package
 * `exports` under the server, browser and edge conditions, each alone and with the `production`
 * and `development` conditions webpack adds by mode, the legacy `browser` field for the browser,
 * and Node built-ins as leaves.
 */
import type { LocatedProblem } from '@navecss/core/collect'

import { statSync } from 'node:fs'
import path from 'node:path'
import { type NapiResolveOptions, ResolverFactory } from 'oxc-resolver'

import type { Lookup } from './lookups.ts'
import type { ProjectPlace } from './project-configs.ts'
import type { ResolutionInputs } from './resolution-inputs.ts'

import { EXTENSION_OPTIONS } from './extension-options.ts'
import { configProblem } from './graph-parts.ts'
import { lookupListsFor, specifierOf } from './lookups.ts'
import { readProjectConfigs } from './project-configs.ts'
import { emptyInputs, noteResolution } from './resolution-inputs.ts'
import { isDependencyPath, isRelativeSpecifier, relativeTo } from './source-files.ts'

/**
 * The environments a specifier is resolved for: the server (React Server Components, Node), the
 * browser and the edge.
 */
const ENVIRONMENTS = [['react-server', 'node'], ['node'], ['browser'], ['edge-light', 'worker']]

/**
 * The conditions a build's mode adds: none, `production` (`next build`), `development`.
 */
const MODES = [[], ['production'], ['development']]

/**
 * The condition sets a specifier is resolved under: each environment in each mode. A file any of
 * them picks is read for its atoms, since reading a file one build does not bundle is safe and
 * missing one is not.
 */
const CONDITION_SETS = ENVIRONMENTS.flatMap((set) => MODES.map((mode) => [...set, ...mode]))

/**
 * The mode a build runs in: `next dev` reads the `development` condition, `next build` the
 * `production` one.
 */
export type Mode = 'development' | 'production'

export interface Resolution {
  /**
   * The distinct files the specifier resolves to, one per condition set that finds one.
   */
  readonly files: readonly string[]
  /**
   * The files among them a condition set of one of the run's modes finds: the ones this build
   * bundles, whose problems count.
   */
  readonly filesInMode: readonly string[]
  /**
   * Whether the specifier names a Node built-in.
   */
  readonly isBuiltin: boolean
  /**
   * Whether a config the build cannot read is the likely reason the specifier did not resolve: it
   * names a package or an alias, which the config may have set.
   */
  readonly isConfigCause: boolean
}

export interface Resolver {
  readonly resolve: (importer: string, specifier: string, isRequire: boolean) => Resolution
  /**
   * The problem with the project's config when the build cannot read it: none, or one.
   */
  readonly configProblems: readonly LocatedProblem[]
}

interface SetResolver {
  /**
   * One for each of `EXTENSION_OPTIONS`.
   */
  readonly finders: readonly Finder[]
  readonly isRequire: boolean
  /**
   * Whether the set holds the condition of one of the run's modes.
   */
  readonly isInMode: boolean
}

/**
 * The resolvers for each condition set and module system. None is given the project's config, which
 * `lookupListsFor` applies.
 */
function resolversFor(modes: readonly Mode[]): SetResolver[] {
  const factory = new ResolverFactory()
  return CONDITION_SETS.flatMap((set) =>
    [false, true].map((isRequire) => {
      const options = {
        conditionNames: [...set, isRequire ? 'require' : 'import', 'default'],
        // The client build reads a package's legacy `browser` field first, as a file in place
        // of `main` and as a map from one of its files to another.
        ...(set.includes('browser')
          ? { mainFields: ['browser', 'module', 'main'], aliasFields: [['browser']] }
          : { mainFields: ['module', 'main'] }),
        builtinModules: true,
      }
      return {
        isRequire,
        isInMode: modes.some((mode) => set.includes(mode)),
        finders: EXTENSION_OPTIONS.map((order) => finderWith(factory, { ...options, ...order })),
      }
    }),
  )
}

/**
 * What a specifier names from a directory.
 */
type Found = ReturnType<ResolverFactory['sync']>

/**
 * Finds what a lookup from a directory names.
 */
export type Finder = (directory: string, lookup: Lookup) => Found

/**
 * The finder that resolves with `options`, sharing the cache of the disk with `factory`. A lookup in
 * one directory of modules finds what is there, also under a name Node has.
 */
export function finderWith(factory: ResolverFactory, options: NapiResolveOptions): Finder {
  const above = factory.cloneWithOptions(options)
  const inModules = new Map<string, ResolverFactory>()
  return (directory, { modules, specifier }) => {
    if (modules === undefined) return above.sync(directory, specifier)
    const resolver =
      inModules.get(modules) ??
      factory.cloneWithOptions({ ...options, builtinModules: false, modules: [modules] })
    inModules.set(modules, resolver)
    return resolver.sync(directory, specifier)
  }
}

/**
 * What the first of `lookups` that resolves from `directory` resolves to: a file or a Node
 * built-in, or `undefined` when none does.
 */
export function firstResolved(
  find: Finder,
  directory: string,
  lookups: readonly Lookup[],
): Found | undefined {
  for (const lookup of lookups) {
    const found = find(directory, lookup)
    if (found.path !== undefined || found.builtin) return found
  }
  return undefined
}

/**
 * Whether `file` is a file on disk.
 */
function isFileOnDisk(file: string): boolean {
  return statSync(file, { throwIfNoEntry: false })?.isFile() === true
}

/**
 * The path without a query or fragment, which the resolver keeps on a specifier written with one
 * (`./ui?v=1`) and no file on disk has. A path that is a file is kept whole, since a name may hold
 * `#`; otherwise it is cut back, mark by mark from the end, to the longest start that is a file.
 * Only characters of the path are compared, so a query that holds `/` and a path written with `\`
 * are cut the same way.
 */
export function withoutQuery(file: string): string {
  if (isFileOnDisk(file)) return file
  for (let at = file.length - 1; at > 0; at -= 1) {
    const mark = file[at]
    if ((mark === '?' || mark === '#') && isFileOnDisk(file.slice(0, at))) return file.slice(0, at)
  }
  return file
}

/**
 * For each list of lookups, resolves the first that resolves with every resolver of the module
 * system, each under its condition set.
 */
function resolveAcross(
  resolvers: readonly SetResolver[],
  request: {
    readonly directory: string
    readonly isRequire: boolean
    readonly lookupLists: readonly (readonly Lookup[])[]
  },
): Omit<Resolution, 'isConfigCause'> {
  const { directory, isRequire, lookupLists } = request
  const files = new Set<string>()
  const filesInMode = new Set<string>()
  let isBuiltin = false
  const applicable = resolvers.filter((resolver) => resolver.isRequire === isRequire)
  const attempts = applicable.flatMap(({ finders, isInMode }) =>
    finders.flatMap((find) => lookupLists.map((lookups) => ({ find, isInMode, lookups }))),
  )
  for (const { find, isInMode, lookups } of attempts) {
    const found = firstResolved(find, directory, lookups)
    if (found?.builtin) isBuiltin = true
    else if (found?.path !== undefined) {
      const file = withoutQuery(found.path)
      files.add(file)
      if (isInMode) filesInMode.add(file)
    }
  }
  return { files: [...files], filesInMode: [...filesInMode], isBuiltin }
}

/**
 * The lookups to try for one from `directory`. A specifier that starts with `/` names a file from
 * the project directory `dir` first, as in both bundlers, and from the top of the disk after that.
 */
function fromProject(dir: string, directory: string, lookup: Lookup): Lookup[] {
  if (!lookup.specifier.startsWith('/')) return [lookup]
  return [{ specifier: specifierOf(directory, path.join(dir, lookup.specifier)) }, lookup]
}

/**
 * The resolver for the project in `dir`, for a build whose problems count under `modes`. What each
 * resolution depends on besides the files it returns is noted in `inputs`. `config` holds what
 * `next.config` sets.
 */
export function createResolver(
  dir: string,
  modes: readonly Mode[],
  inputs: ResolutionInputs = emptyInputs(),
  config: Omit<ProjectPlace, 'dir'> = {},
): Resolver {
  const { settingsFor, unreadable } = readProjectConfigs({ dir, ...config }, inputs)
  const resolvers = resolversFor(modes)
  const cache = new Map<string, Resolution>()
  return {
    configProblems:
      unreadable === undefined
        ? []
        : [configProblem(relativeTo(dir, unreadable.file), unreadable.reason)],
    resolve(importer, specifier, isRequire) {
      const directory = path.dirname(importer)
      const isProject = !isDependencyPath(importer)
      const key = `${isProject}\0${isRequire}\0${directory}\0${specifier}`
      const known = cache.get(key)
      if (known) return known
      const isNamed = isProject && !isRelativeSpecifier(specifier)
      const { aliases, paths: configPaths } = settingsFor(directory)
      const found = resolveAcross(resolvers, {
        directory,
        isRequire,
        lookupLists: lookupListsFor(configPaths, directory, specifier).map((lookups) =>
          lookups.flatMap((lookup) => fromProject(dir, directory, lookup)),
        ),
      })
      const resolution = {
        ...found,
        isConfigCause: found.files.length === 0 && isNamed && unreadable !== undefined,
      }
      noteResolution(inputs, { dir, importer, specifier, resolved: resolution.files, aliases })
      cache.set(key, resolution)
      return resolution
    },
  }
}
