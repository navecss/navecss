/**
 * Resolving an import the way Next.js's bundlers do: tsconfig (or jsconfig) `paths`, package
 * `exports` under the server, browser and edge conditions, each alone and with the `production`
 * and `development` conditions webpack adds by mode, the legacy `browser` field for the browser,
 * and Node built-ins as leaves.
 */
import type { LocatedProblem } from '@navecss/core/collect'

import { statSync } from 'node:fs'
import path from 'node:path'
import { ResolverFactory } from 'oxc-resolver'

import type { ResolutionInputs } from './resolution-inputs.ts'

import { resolverConfigs, unreadableConfig } from './config-chain.ts'
import { configPathsOf, specifierOf, specifiersFor } from './config-paths.ts'
import { configProblem } from './graph-parts.ts'
import { pathAliasesOf } from './path-aliases.ts'
import { emptyInputs, noteResolution } from './resolution-inputs.ts'
import { isDependencyPath, isRelativeSpecifier, relativeTo } from './source-files.ts'

/**
 * The extensions tried for a specifier written without one. With their default options, where
 * Next.js's bundlers agree on which of two files wins, this order gives that file. They disagree on
 * `.js` beside `.ts`, `.tsx` or `.jsx`, and on `.mjs` beside those three. Neither tries the last
 * three extensions, so a file with one of them comes after every other.
 *
 * An app can set its own list (`turbopack.resolveExtensions`, or webpack's `resolve.extensions`),
 * which this package does not read, so the order in `TYPESCRIPT_FIRST_EXTENSIONS` is tried too, and
 * where the two orders pick different files both are read. A list that puts first a file neither
 * picks, such as `.jsx` ahead of `.js`, is not followed.
 */
const EXTENSIONS = ['.tsx', '.ts', '.js', '.jsx', '.mjs', '.json', '.mts', '.cts', '.cjs']

/**
 * A second order for a specifier written without an extension, with TypeScript files ahead of
 * JavaScript ones. It is tried as well as `EXTENSIONS`, since an app's own list of extensions can
 * have a bundler take a file that the default list does not, and this order picks some of those.
 */
const TYPESCRIPT_FIRST_EXTENSIONS = [
  '.ts',
  '.tsx',
  '.mts',
  '.cts',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
]

/**
 * The files `experimental.extensionAlias` can have webpack take for a JavaScript extension.
 * Without it, both bundlers take the file as written, so each specifier is resolved both without
 * it, in the order of `EXTENSIONS`, and with it, in the order of `TYPESCRIPT_FIRST_EXTENSIONS`.
 */
const EXTENSION_ALIAS = {
  '.cjs': ['.cts', '.cjs'],
  '.js': ['.ts', '.tsx', '.js'],
  '.jsx': ['.tsx', '.jsx'],
  '.mjs': ['.mts', '.mjs'],
}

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
   * One that takes a file as written, and one that takes the TypeScript file beside it first, with
   * or without an extension.
   */
  readonly factories: readonly ResolverFactory[]
  readonly isRequire: boolean
  /**
   * Whether the set holds the condition of one of the run's modes.
   */
  readonly isInMode: boolean
}

/**
 * The resolvers for each condition set and module system. None is given the project's config, which
 * `specifiersFor` applies.
 */
function resolversFor(modes: readonly Mode[]): SetResolver[] {
  return CONDITION_SETS.flatMap((set) =>
    [false, true].map((isRequire) => {
      const options = {
        conditionNames: [...set, isRequire ? 'require' : 'import', 'default'],
        extensions: EXTENSIONS,
        // The client build reads a package's legacy `browser` field first, as a file in place
        // of `main` and as a map from one of its files to another.
        ...(set.includes('browser')
          ? { mainFields: ['browser', 'module', 'main'], aliasFields: [['browser']] }
          : { mainFields: ['module', 'main'] }),
        builtinModules: true,
      }
      const asWritten = new ResolverFactory(options)
      return {
        isRequire,
        isInMode: modes.some((mode) => set.includes(mode)),
        // The second shares the first one's cache of the disk.
        factories: [
          asWritten,
          asWritten.cloneWithOptions({
            ...options,
            extensions: TYPESCRIPT_FIRST_EXTENSIONS,
            extensionAlias: EXTENSION_ALIAS,
          }),
        ],
      }
    }),
  )
}

/**
 * What the first of `specifiers` that resolves from `directory` resolves to: a file or a Node
 * built-in, or `undefined` when none does.
 */
export function firstResolved(
  factory: ResolverFactory,
  directory: string,
  specifiers: readonly string[],
): ReturnType<ResolverFactory['sync']> | undefined {
  for (const specifier of specifiers) {
    const found = factory.sync(directory, specifier)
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
 * For each list of specifiers, resolves the first that resolves with every resolver of the module
 * system, each under its condition set.
 */
function resolveAcross(
  resolvers: readonly SetResolver[],
  request: {
    readonly directory: string
    readonly isRequire: boolean
    readonly specifierLists: readonly (readonly string[])[]
  },
): Omit<Resolution, 'isConfigCause'> {
  const { directory, isRequire, specifierLists } = request
  const files = new Set<string>()
  const filesInMode = new Set<string>()
  let isBuiltin = false
  const applicable = resolvers.filter((resolver) => resolver.isRequire === isRequire)
  const attempts = applicable.flatMap(({ factories, isInMode }) =>
    factories.flatMap((factory) =>
      specifierLists.map((specifiers) => ({ factory, isInMode, specifiers })),
    ),
  )
  for (const { factory, isInMode, specifiers } of attempts) {
    const found = firstResolved(factory, directory, specifiers)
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
 * The specifiers to try for one written in `directory`. One that starts with `/` names a file from
 * the project directory `dir` first, as in both bundlers, and from the top of the disk after that.
 */
function fromProject(dir: string, directory: string, specifier: string): string[] {
  if (!specifier.startsWith('/')) return [specifier]
  return [specifierOf(directory, path.join(dir, specifier)), specifier]
}

/**
 * The resolver for the project in `dir`, for a build whose problems count under `modes`. What each
 * resolution depends on besides the files it returns is noted in `inputs`. `tsconfigPath` is the
 * `typescript.tsconfigPath` of `next.config`, when it sets one.
 */
export function createResolver(
  dir: string,
  modes: readonly Mode[],
  inputs: ResolutionInputs = emptyInputs(),
  tsconfigPath?: string,
): Resolver {
  const configs = resolverConfigs(dir, tsconfigPath)
  for (const { file } of configs) inputs.files.add(file)
  const aliases = pathAliasesOf(configs)
  const configPaths = configPathsOf(configs)
  const unreadable = unreadableConfig(configs)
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
      const found = resolveAcross(resolvers, {
        directory,
        isRequire,
        specifierLists: configPaths.map((paths) =>
          specifiersFor(paths, importer, specifier).flatMap((one) =>
            fromProject(dir, directory, one),
          ),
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
