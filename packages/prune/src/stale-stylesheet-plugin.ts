/**
 * The plugin `withNave()` adds to webpack, so that webpack builds a stylesheet again in two cases
 * where it would keep an old one. It can only make webpack do more work.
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
 */
import { findEntries } from './entries.ts'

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

interface Compilation {
  readonly hooks: {
    readonly buildModule: Hook<BuiltModule>
    readonly succeedModule: Hook<BuiltModule>
  }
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
      readonly needBuild: Hook<BuiltModule, true | undefined>
    }
  }
}

export interface WebpackPlugin {
  readonly apply: (compiler: Compiler) => void
}

const PLUGIN = 'NaveStaleStylesheet'

/**
 * What the plugin needs of the project: its directory, and the page extensions its config sets.
 */
interface PagesProject {
  readonly dir: string
  readonly pageExtensions: readonly string[]
}

/**
 * Runs `run`, and gives `undefined` if it throws. A compiler without the hooks asked for, or a
 * module whose record has another shape (another bundler, or a later webpack), is left as it is:
 * the build's own check still stops a stale stylesheet.
 */
function ignoringFailure<Result>(run: () => Result): Result | undefined {
  try {
    return run()
  } catch {
    return undefined
  }
}

/**
 * The pages, and the folders pages are looked for in, whose name starts with a dot, as one text.
 */
function dotNamesOf({ dir, pageExtensions }: PagesProject): string {
  const { directories } = findEntries(dir, pageExtensions)
  return directories
    .flatMap(({ path: folder, names }) =>
      names.filter((name) => name.startsWith('.')).map((name) => `${folder}/${name}`),
    )
    .toSorted((a, b) => a.localeCompare(b))
    .join('\n')
}

/**
 * Taps one compilation, each hook by itself, so that a compiler without one keeps what the others
 * do. The directories a module declared are gone by the time it is built, so they are read just
 * before webpack records them. The dot names are read once, before the first module is built: a
 * page added while a stylesheet is being built then differs from what is kept with it.
 */
function watchCompilation(compilation: Compilation, webpack: Webpack, project: PagesProject): void {
  const declaring = new WeakSet<BuiltModule>()
  let known: string | undefined
  const dotNames = (): string => (known ??= dotNamesOf(project))
  const { beforeSnapshot, needBuild } = webpack.NormalModule.getCompilationHooks(compilation)
  const { buildModule, succeedModule } = compilation.hooks
  ignoringFailure(() => {
    beforeSnapshot.tap(PLUGIN, (module) => {
      ignoringFailure(() => {
        if (module.buildInfo?.contextDependencies?.has(project.dir) === true) declaring.add(module)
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
 * The plugin for `project`, whose directory the PostCSS plugin always declares.
 */
export function staleStylesheetPlugin(webpack: Webpack, project: PagesProject): WebpackPlugin {
  return {
    apply: (compiler) => {
      ignoringFailure(() => {
        compiler.hooks.compilation.tap(PLUGIN, (compilation) => {
          ignoringFailure(() => watchCompilation(compilation, webpack, project))
        })
      })
    },
  }
}
