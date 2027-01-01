/**
 * The plugin `withNave()` adds to webpack, so that webpack builds a stylesheet again in two cases
 * where it would keep an old one, and in a third where it would not finish reading what the
 * stylesheet declares. It makes webpack leave out one thing, the record of a stylesheet in that third
 * case, and never the stylesheet.
 *
 * A record webpack loses: a symbolic link to a file, or a file that cannot be read, below a
 * directory the PostCSS plugin declares makes webpack fail to record what the stylesheet holding
 * the atom layer depends on. Webpack then drops everything that stylesheet declared, and says nothing. The
 * stylesheet that imports it takes over an empty list and is still called cacheable, so it is
 * never built again: after an edit, a warm `next build` stopped as stale, and a restarted
 * `next dev` served the old atoms. The plugin marks such a stylesheet as not cacheable, so webpack
 * builds it and the one importing it again on every build and every start of `next dev`.
 *
 * The names webpack leaves out: it skips every name that starts with a dot when it records what a
 * directory holds, so it does not see `app/.well-known` or `pages/.dot.jsx` appear or go away, and
 * Next.js routes both. The plugin keeps the dot-named pages and folders with the stylesheet, and
 * asks webpack to build it again when they are not the same.
 *
 * The links that loop: webpack follows a symbolic link that leads back to a folder it is in, over
 * and over, when it records what a declared directory holds, and a build then hangs, crashes, or
 * ends with nothing built and exit 0. Webpack makes no record of a module that is not cacheable, so
 * the plugin marks the stylesheet before webpack gets there. Webpack also reads the directories of a
 * stylesheet it kept, to see whether they changed, so the plugin marks that one as it leaves the
 * cache: the links can have come since.
 */
import { compareText } from './compare-text.ts'
import { findEntries } from './entries.ts'
import { ignoringFailure } from './ignoring-failure.ts'
import { unfinishedReadings, WEBPACK } from './link-loops.ts'

interface Hook<Argument, Result = void> {
  readonly tap: (name: string, run: (argument: Argument) => Result) => void
}

interface BuiltModule {
  readonly buildInfo?: {
    cacheable?: boolean
    readonly contextDependencies?: ReadonlySet<string>
    /**
     * The dot-named pages and folders of pages there were when the module was built. Webpack saves
     * it with the module.
     */
    naveDotNames?: string
    readonly snapshot?: unknown
  }
}

/**
 * What webpack records of the files and directories a module depends on.
 */
interface Snapshot {
  readonly getContextIterable: () => Iterable<string>
}

/**
 * Gets what the cache gave, a module or anything else webpack caches, and passes on by calling
 * `done`.
 */
type GotHandler = (kept: unknown, done: () => void) => void

interface CacheGetHook {
  readonly tap: (
    options: { readonly name: string; readonly stage: number },
    run: (identifier: string, etag: unknown, gotHandlers: GotHandler[]) => void,
  ) => void
}

interface Compilation {
  readonly hooks: {
    readonly buildModule: Hook<BuiltModule>
    readonly succeedModule: Hook<BuiltModule>
  }
}

interface Compiler {
  readonly cache: { readonly hooks: { readonly get: CacheGetHook } }
  readonly hooks: {
    readonly compilation: Hook<Compilation>
    /**
     * As `compilation`, and not called for the compilers a compilation starts.
     */
    readonly thisCompilation: Hook<Compilation>
  }
}

/**
 * What the plugin uses of the `webpack` Next.js passes to a config's `webpack` function.
 */
export interface Webpack {
  readonly NormalModule: {
    readonly getCompilationHooks: (compilation: Compilation) => {
      readonly beforeSnapshot: Hook<BuiltModule>
      readonly needBuild: Hook<BuiltModule, true | undefined>
    }
  }
}

export interface WebpackPlugin {
  readonly apply: (compiler: Compiler) => void
}

const PLUGIN = 'NaveStaleStylesheet'

/**
 * Before webpack's own memory cache, which answers at -10 and ends the hook.
 */
const BEFORE_CACHES = -100

/**
 * The pages, and the folders pages are looked for in, whose name starts with a dot, as one text.
 * The config's `pageExtensions` are not passed: no config changes which dot-named files count.
 */
function dotNamesOf(dir: string): string {
  const { directories } = findEntries(dir)
  return directories
    .flatMap(({ path: folder, names }) =>
      names.filter((name) => name.startsWith('.')).map((name) => `${folder}/${name}`),
    )
    .toSorted(compareText)
    .join('\n')
}

/**
 * Whether webpack would not finish reading one of the directories.
 */
type IsUnfinished = (directories: Iterable<string>) => boolean

/**
 * The search of one compilation for links that loop, which reads each folder once however many
 * stylesheets it is asked about. The next compilation gets a new one, so that it sees the links made
 * in between.
 */
function loopSearch(): IsUnfinished {
  const isUnfinished = unfinishedReadings(WEBPACK)
  return (directories) => Iterator.from(directories).some((directory) => isUnfinished(directory))
}

/**
 * Marks a stylesheet of the project in `dir` as it leaves the cache, where webpack would not finish
 * reading the directories in the record it kept.
 */
function watchCache({ cache }: Compiler, dir: string, isUnfinished: IsUnfinished): void {
  const mark = ({ buildInfo }: BuiltModule): void => {
    if (buildInfo?.snapshot === undefined) return
    const directories = new Set((buildInfo.snapshot as Snapshot).getContextIterable())
    if (directories.has(dir) && isUnfinished(directories)) buildInfo.cacheable = false
  }
  cache.hooks.get.tap({ name: PLUGIN, stage: BEFORE_CACHES }, (_identifier, _etag, gotHandlers) => {
    gotHandlers.push((kept, done) => {
      ignoringFailure(() => mark(kept as BuiltModule))
      done()
    })
  })
}

/**
 * Taps one compilation, each hook by itself, so that a compiler without one keeps what the others
 * do. The directories a module declared are gone by the time it is built, so they are read just
 * before webpack records them. The dot names are read once, before the first module is built: a
 * page added while a stylesheet is being built then differs from what is kept with it.
 */
function watchCompilation(
  compilation: Compilation,
  webpack: Webpack,
  dir: string,
  isUnfinished: IsUnfinished,
): void {
  const declaring = new WeakSet<BuiltModule>()
  let known: string | undefined
  const dotNames = (): string => (known ??= dotNamesOf(dir))
  const { beforeSnapshot, needBuild } = webpack.NormalModule.getCompilationHooks(compilation)
  const { buildModule, succeedModule } = compilation.hooks
  ignoringFailure(() => {
    beforeSnapshot.tap(PLUGIN, (module) => {
      ignoringFailure(() => {
        const { buildInfo } = module
        const directories = buildInfo?.contextDependencies
        if (buildInfo === undefined || directories?.has(dir) !== true) return
        declaring.add(module)
        if (isUnfinished(directories)) buildInfo.cacheable = false
      })
    })
  })
  ignoringFailure(() => {
    buildModule.tap(PLUGIN, () => {
      ignoringFailure(dotNames)
    })
  })
  ignoringFailure(() => {
    succeedModule.tap(PLUGIN, (module) => {
      ignoringFailure(() => {
        const { buildInfo } = module
        if (!declaring.has(module) || buildInfo?.cacheable !== true) return
        if (buildInfo.snapshot) buildInfo.naveDotNames = dotNames()
        else buildInfo.cacheable = false
      })
    })
  })
  ignoringFailure(() => {
    needBuild.tap(PLUGIN, ({ buildInfo }) =>
      ignoringFailure(() => {
        const built = buildInfo?.naveDotNames
        return built !== undefined && built !== dotNames() ? true : undefined
      }),
    )
  })
}

/**
 * The plugin for the project in `dir`, which the PostCSS plugin always declares.
 */
export function staleStylesheetPlugin(webpack: Webpack, dir: string): WebpackPlugin {
  return {
    apply: (compiler) => {
      let search = loopSearch()
      const isUnfinished: IsUnfinished = (directories) => search(directories)
      ignoringFailure(() => {
        compiler.hooks.thisCompilation.tap(PLUGIN, () => {
          search = loopSearch()
        })
      })
      ignoringFailure(() => {
        compiler.hooks.compilation.tap(PLUGIN, (compilation) => {
          ignoringFailure(() => watchCompilation(compilation, webpack, dir, isUnfinished))
        })
      })
      ignoringFailure(() => watchCache(compiler, dir, isUnfinished))
    },
  }
}
