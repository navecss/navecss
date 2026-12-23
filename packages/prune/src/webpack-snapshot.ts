/**
 * What `withNave()` does to webpack's config, for two ways webpack keeps a stylesheet it should
 * build again.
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
 * Both can only make webpack do more work: neither makes it skip any, and neither changes what
 * another module or loader reads.
 */
import { readFileSync } from 'node:fs'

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
 * Adds this package's name and version to the version of a cache webpack saves to disk, so webpack
 * drops the cache an earlier release saved. The `cache` object is replaced, not written into, so a
 * frozen one is no problem. Any other `cache` is left as it is.
 */
function versionSavedCache(config: WebpackConfig): void {
  const { cache } = config
  if (!isFilesystemCache(cache)) return
  config.cache = { ...cache, version: `${cache.version ?? ''}|${packageId()}` }
}

/**
 * Keeps webpack from serving a stale stylesheet: adds the plugin and versions the saved cache, on
 * the config a `webpack` function returned, whichever object that is. Anything that is not a config
 * is left for Next.js to report.
 * @param config What the `webpack` function returned.
 * @param webpack The `webpack` Next.js passed to it.
 * @param dir The project directory Next.js passed to it.
 */
export function guardAgainstStaleStylesheet(config: unknown, webpack: Webpack, dir: string): void {
  if (typeof config !== 'object' || config === null) return
  const target = config as WebpackConfig
  target.plugins = [...(target.plugins ?? []), lostSnapshotPlugin(webpack, dir)]
  versionSavedCache(target)
}
