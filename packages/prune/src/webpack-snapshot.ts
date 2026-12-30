/**
 * What `withNave()` does to webpack's config, for three ways webpack keeps something it should
 * build again: a stylesheet, in the first two, and in the third a module whose imports lead
 * elsewhere now.
 *
 * The plugin it adds: a symbolic link to a file, or a file that cannot be read, below a directory
 * the PostCSS plugin declares makes webpack fail to record what the stylesheet holding the atom
 * layer depends on. Webpack then drops everything that stylesheet declared, and says nothing. The
 * stylesheet that imports it takes over an empty list and is still called cacheable, so it is
 * never built again: after an edit, a warm `next build` stopped as stale, and a restarted
 * `next dev` served the old atoms. The plugin marks such a stylesheet as not cacheable, so webpack
 * builds it and the one importing it again on every build and every start of `next dev`.
 *
 * This package's version, added to the version of the cache webpack saves to disk: the plugin acts
 * only on a stylesheet webpack is building, and a cache saved by an earlier release of this package
 * can hold a stale one that webpack never builds. With a `next.config.ts` webpack does not notice
 * that this package was upgraded, so it would keep using that cache.
 *
 * A digest of what decides where an import goes in the project's `tsconfig.json` (or the file
 * `typescript.tsconfigPath` names in its place) or `jsconfig.json`, the configs it extends and
 * those Next.js reads when it looks for where `paths` start, added to the same version when one of
 * them sets `paths` or `baseUrl` or cannot be parsed: those
 * two as written, which files extend which, which of them Next.js finds when it looks for where
 * `paths` start, and the text of a config that cannot be parsed. Webpack does not know that config,
 * so after an edit to `paths` or `baseUrl` a saved cache still holds the components the old aliases
 * led to. This package reads the config as it is now, so the page would show one component and the
 * stylesheet hold the rules of another. An edit to `extends` drops the cache even when no import
 * moves; one to a setting such as `strict`, in a config that parses, leaves the digest as it was,
 * and the cache in use. Webpack takes the version once, when it starts, so what a running
 * `next dev` resolves after an edit is saved under the digest from before it, and can come back when
 * the edit is undone.
 *
 * All three can only make webpack do more work: none makes it skip any, and none changes what
 * another module or loader reads.
 */
import { readFileSync } from 'node:fs'

import type { ConfigFile } from './config-chain.ts'

import { extendsChain, resolverConfigs, startChain } from './config-chain.ts'
import { READINGS } from './config-extends.ts'
import { digestOf } from './digest.ts'
import { compilerOptionsOf } from './path-aliases.ts'

interface Hook<Argument> {
  readonly tap: (name: string, run: (argument: Argument) => void) => void
}

interface BuiltModule {
  readonly buildInfo?: {
    cacheable?: boolean
    readonly contextDependencies?: ReadonlySet<string>
    readonly snapshot?: unknown
  }
}

interface Compilation {
  readonly hooks: { readonly succeedModule: Hook<BuiltModule> }
}

interface Compiler {
  readonly hooks: { readonly compilation: Hook<Compilation> }
}

/**
 * What the plugin uses of the `webpack` Next.js passes to a config's `webpack` function.
 */
export interface Webpack {
  readonly NormalModule: {
    readonly getCompilationHooks: (compilation: Compilation) => {
      readonly beforeSnapshot: Hook<BuiltModule>
    }
  }
}

interface WebpackPlugin {
  readonly apply: (compiler: Compiler) => void
}

/**
 * What is read or set of the config a `webpack` function returns.
 */
interface WebpackConfig {
  cache?: unknown
  plugins?: unknown[]
}

interface FilesystemCache {
  readonly type: 'filesystem'
  readonly version?: string
}

const PLUGIN = 'NaveLostSnapshot'

/**
 * This package's `package.json`, one directory above this file in `src/` and in `dist/`.
 */
const MANIFEST = new URL('../package.json', import.meta.url)

/**
 * Runs `run`, and does nothing if it throws. A compiler without the hooks asked for, or a module
 * whose record has another shape (another bundler, or a later webpack), is left as it is: the
 * build's own check still stops a stale stylesheet.
 */
function ignoringFailure(run: () => void): void {
  try {
    run()
  } catch {
    // Nothing to do.
  }
}

/**
 * Taps one compilation. The directories a module declared are gone by the time it is built, so
 * they are read just before webpack records them.
 */
function watchCompilation(compilation: Compilation, webpack: Webpack, dir: string): void {
  const declaring = new WeakSet<BuiltModule>()
  const { beforeSnapshot } = webpack.NormalModule.getCompilationHooks(compilation)
  const { succeedModule } = compilation.hooks
  beforeSnapshot.tap(PLUGIN, (module) => {
    ignoringFailure(() => {
      if (module.buildInfo?.contextDependencies?.has(dir) === true) declaring.add(module)
    })
  })
  succeedModule.tap(PLUGIN, (module) => {
    ignoringFailure(() => {
      const { buildInfo } = module
      if (!declaring.has(module) || buildInfo?.cacheable !== true) return
      if (!buildInfo.snapshot) buildInfo.cacheable = false
    })
  })
}

/**
 * The plugin for the project in `dir`, the directory the PostCSS plugin always declares.
 */
function lostSnapshotPlugin(webpack: Webpack, dir: string): WebpackPlugin {
  return {
    apply: (compiler) => {
      ignoringFailure(() => {
        compiler.hooks.compilation.tap(PLUGIN, (compilation) => {
          ignoringFailure(() => watchCompilation(compilation, webpack, dir))
        })
      })
    },
  }
}

/**
 * Whether `cache` is one webpack saves to disk.
 */
function isFilesystemCache(cache: unknown): cache is FilesystemCache {
  return (
    typeof cache === 'object' && cache !== null && 'type' in cache && cache.type === 'filesystem'
  )
}

/**
 * This package's name and version.
 */
function packageId(): string {
  const manifest = JSON.parse(readFileSync(MANIFEST, 'utf8')) as {
    readonly name: string
    readonly version: string
  }
  return `${manifest.name} ${manifest.version}`
}

/**
 * The text of a file, or `false` when it cannot be opened: a value JSON keeps, so such a file is
 * never digested as one that reads `{}`.
 */
function textOf(file: string): string | false {
  try {
    return readFileSync(file, 'utf8')
  } catch {
    return false
  }
}

/**
 * What one config of the chain says about where an import goes: the file it is, the files it
 * extends under each reading, the ones that say where `paths` start, and its `baseUrl` and `paths`
 * as written. For one this package cannot parse, its whole text stands in for them, since Next.js
 * can read one it cannot.
 */
function importSettings({ file, config, extended, startConfigs }: ConfigFile): object {
  const { baseUrl, paths } = compilerOptionsOf(config)
  const text = config === undefined ? textOf(file) : undefined
  const extendedFiles = READINGS.map((reading) => extended[reading].map((one) => one.file))
  return { file, extends: extendedFiles, startConfigs, baseUrl, paths, text }
}

/**
 * Whether a config can have a say in where an import goes: it sets `baseUrl` or `paths`, `null`
 * included, or it could not be parsed.
 */
function canMoveImports({ config }: ConfigFile): boolean {
  const { baseUrl, paths } = compilerOptionsOf(config)
  return config === undefined || baseUrl !== undefined || paths !== undefined
}

/**
 * A digest of the settings the project's imports are resolved from, as a list, empty when no config
 * of the `extends` chain, under either reading or as Next.js looks for where `paths` start, can
 * have a say. It covers inputs, as written, and not the `paths` and `baseUrl` this package finds in
 * effect: those leave out a config this package cannot parse, and Next.js can read one, so an edit
 * to it can change what webpack resolves.
 */
function digestOfImportSettings(configs: readonly ConfigFile[]): string[] {
  const extended = READINGS.flatMap((reading) => extendsChain(configs, reading))
  const chain = [...new Set([...extended, ...startChain(configs)])]
  if (chain.every((config) => !canMoveImports(config))) return []
  return [digestOf(JSON.stringify(chain.map((config) => importSettings(config))))]
}

/**
 * The project a `webpack` function is called for: its directory, and the config `next.config`
 * names in place of `tsconfig.json`, if any.
 */
interface ProjectConfig {
  readonly dir: string
  readonly tsconfigPath: string | undefined
}

/**
 * The digest for the project in `dir`. When its config cannot be read, such as a symbolic link to
 * itself, a fixed marker stands in, so the cache saved by that build is never the one of a project
 * that sets neither option. The PostCSS plugin stops the build and says why.
 */
function importPathsDigest({ dir, tsconfigPath }: ProjectConfig): string[] {
  try {
    return digestOfImportSettings(resolverConfigs(dir, tsconfigPath))
  } catch {
    return ['config not read']
  }
}

/**
 * Adds this package's name and version, and the digest of the project's import settings, to the
 * version of a cache webpack saves to disk, so webpack drops the cache an earlier release saved
 * and the one saved before an edit to those settings. The `cache` object is replaced, not written
 * into, so a frozen one is no problem. Any other `cache` is left as it is.
 */
function versionSavedCache(config: WebpackConfig, project: ProjectConfig): void {
  const { cache } = config
  if (!isFilesystemCache(cache)) return
  const version = [cache.version ?? '', packageId(), ...importPathsDigest(project)].join('|')
  config.cache = { ...cache, version }
}

/**
 * Keeps webpack from serving a stale stylesheet, or a page built from the files its imports led to
 * before: adds the plugin and versions the saved cache, on the config a `webpack` function
 * returned, whichever object that is. Anything that is not a config is left for Next.js to report.
 * @param config What the `webpack` function returned.
 * @param webpack The `webpack` Next.js passed to it.
 * @param project The project directory Next.js passed to it, and the config that `next.config`
 * names in place of `tsconfig.json`, if any.
 */
export function guardAgainstStaleStylesheet(
  config: unknown,
  webpack: Webpack,
  project: ProjectConfig,
): void {
  if (typeof config !== 'object' || config === null) return
  const target = config as WebpackConfig
  target.plugins = [...(target.plugins ?? []), lostSnapshotPlugin(webpack, project.dir)]
  versionSavedCache(target, project)
}
