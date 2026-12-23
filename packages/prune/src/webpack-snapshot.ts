/**
 * The plugin `withNave()` adds to webpack. A symbolic link to a file, or a file that cannot be
 * read, below a directory the PostCSS plugin declares makes webpack fail to record what the
 * stylesheet holding the atom layer depends on. Webpack then drops everything that stylesheet
 * declared, and says nothing. The stylesheet that imports it takes over an empty list and is still
 * called cacheable, so it is never built again: after an edit, a warm `next build` stopped as
 * stale, and a restarted `next dev` served the old atoms.
 *
 * This marks such a stylesheet as not cacheable, so webpack builds it and the one importing it
 * again on every build and every start of `next dev`. It can only make webpack do more work, on a
 * stylesheet that declares the project's directory: it never makes webpack skip any, and never
 * changes what another module or loader reads.
 */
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

const PLUGIN = 'NaveLostSnapshot'

/**
 * Taps one compilation. The directories a module declared are gone by the time it is built, so
 * they are read just before webpack records them.
 */
function watchCompilation(compilation: Compilation, webpack: Webpack, dir: string): void {
  const declaring = new WeakSet<BuiltModule>()
  const { beforeSnapshot } = webpack.NormalModule.getCompilationHooks(compilation)
  const { succeedModule } = compilation.hooks
  beforeSnapshot.tap(PLUGIN, (module) => {
    if (module.buildInfo?.contextDependencies?.has(dir) === true) declaring.add(module)
  })
  succeedModule.tap(PLUGIN, (module) => {
    const { buildInfo } = module
    if (!declaring.has(module) || buildInfo?.cacheable !== true) return
    if (!buildInfo.snapshot) buildInfo.cacheable = false
  })
}

/**
 * Runs `tap`. A compiler without the hooks it asks for (another bundler, or a later webpack) is
 * left as it is: the build's own check still stops a stale stylesheet.
 */
function tapIfPossible(tap: () => void): void {
  try {
    tap()
  } catch {
    // Nothing to do without the hooks.
  }
}

/**
 * The plugin for the project in `dir`, the directory the PostCSS plugin always declares.
 */
function lostSnapshotPlugin(webpack: Webpack, dir: string): WebpackPlugin {
  return {
    apply: (compiler) => {
      tapIfPossible(() => {
        compiler.hooks.compilation.tap(PLUGIN, (compilation) => {
          tapIfPossible(() => watchCompilation(compilation, webpack, dir))
        })
      })
    },
  }
}

/**
 * Adds the plugin to the config a `webpack` function returned, whichever object that is. Anything
 * that is not a config is left for Next.js to report.
 * @param config What the `webpack` function returned.
 * @param webpack The `webpack` Next.js passed to it.
 * @param dir The project directory Next.js passed to it.
 */
export function addLostSnapshotPlugin(config: unknown, webpack: Webpack, dir: string): void {
  if (typeof config !== 'object' || config === null) return
  const target = config as { plugins?: unknown[] }
  target.plugins = [...(target.plugins ?? []), lostSnapshotPlugin(webpack, dir)]
}
