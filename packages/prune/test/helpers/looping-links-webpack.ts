/**
 * A stand-in for webpack with the plugin `withNave()` adds: it opens compilations, builds
 * stylesheets and takes them from its cache, and says which the plugin marked as not cacheable. Not
 * a test file and registers no tests.
 */
import type * as Index from '../../src/index.ts'

import { withNave as ownWithNave } from '../../src/index.ts'
import { asConfig } from './wrapper-config.ts'

interface BuildInfo {
  cacheable?: boolean
  contextDependencies?: ReadonlySet<string>
  snapshot?: { readonly getContextIterable: () => Iterable<string> }
}

/**
 * A stylesheet as webpack keeps it.
 */
export interface StandInModule {
  readonly buildInfo?: BuildInfo
}

/**
 * The hooks a compiler can be without.
 */
export type MissingHook = 'cache' | 'thisCompilation'

/**
 * What became of a stylesheet: whether it could still be cached when webpack was about to record
 * its directories, and once it was built.
 */
export interface Built {
  readonly afterwards: boolean | undefined
  readonly beforeRecord: boolean | undefined
}

export interface StandInWebpack {
  /**
   * Builds a stylesheet that declares `directories`, one whose record cannot be written when it is
   * frozen.
   */
  readonly build: (
    directories: readonly string[],
    options?: { readonly isFrozen?: boolean },
  ) => Built
  /**
   * Opens the next compilation.
   */
  readonly compile: () => void
  /**
   * Takes what the cache kept, and returns how many times webpack was called back.
   */
  readonly take: (kept: StandInModule | null | undefined) => number
}

type Run = (...args: readonly never[]) => unknown

/**
 * A hook that runs what taps it in order of stage, and in the order it was tapped within one.
 */
function hook(): {
  readonly call: (...args: readonly unknown[]) => void
  readonly stages: () => readonly number[]
  readonly tap: (
    options: string | { readonly name: string; readonly stage?: number },
    run: Run,
  ) => void
} {
  const taps: { readonly run: Run; readonly stage: number }[] = []
  const inOrder = (): typeof taps => taps.toSorted((one, other) => one.stage - other.stage)
  return {
    stages: () => inOrder().map(({ stage }) => stage),
    tap: (options, run) => {
      taps.push({ run, stage: typeof options === 'string' ? 0 : (options.stage ?? 0) })
    },
    call: (...args) => {
      for (const { run } of inOrder()) run(...(args as readonly never[]))
    },
  }
}

interface WebpackPlugin {
  readonly apply: (compiler: unknown) => void
}

/**
 * The stage at which webpack's own memory cache answers.
 */
const MEMORY_CACHE_STAGE = -10

/**
 * A kept stylesheet whose record lists `directories`.
 */
export function keptWith(directories: readonly string[]): StandInModule {
  return { buildInfo: { cacheable: true, snapshot: { getContextIterable: () => directories } } }
}

/**
 * A compiler for the project in `dir` with the plugins of the wrapper applied, this package's own or
 * that of a copy of it, and its first compilation open.
 */
export function standInWebpack(
  dir: string,
  {
    missing = [],
    withNave = ownWithNave,
  }: {
    readonly missing?: readonly MissingHook[]
    readonly withNave?: typeof Index.withNave
  } = {},
): StandInWebpack {
  const beforeSnapshot = hook()
  const compilation = hook()
  const get = hook()
  const succeedModule = hook()
  const thisCompilation = hook()
  const { plugins } = asConfig(withNave({})).webpack?.(
    { plugins: [] },
    {
      dir,
      dev: false,
      webpack: { NormalModule: { getCompilationHooks: () => ({ beforeSnapshot }) } },
    },
  ) as { readonly plugins: readonly WebpackPlugin[] }
  const compiler = {
    ...(!missing.includes('cache') && { cache: { hooks: { get } } }),
    hooks: { compilation, ...(!missing.includes('thisCompilation') && { thisCompilation }) },
  }
  for (const plugin of plugins) plugin.apply(compiler)
  if (get.stages().some((stage) => stage >= MEMORY_CACHE_STAGE)) {
    throw new Error("the plugin taps the cache after webpack's memory cache has answered")
  }
  const compile = (): void => {
    thisCompilation.call({})
    compilation.call({ hooks: { succeedModule } })
  }
  compile()
  return {
    compile,
    build: (directories, { isFrozen = false } = {}) => {
      const buildInfo: BuildInfo = { cacheable: true, contextDependencies: new Set(directories) }
      if (isFrozen) Object.freeze(buildInfo)
      beforeSnapshot.call({ buildInfo })
      const beforeRecord = buildInfo.cacheable
      if (!isFrozen)
        Object.assign(buildInfo, keptWith(directories).buildInfo, { cacheable: beforeRecord })
      succeedModule.call({ buildInfo })
      return { beforeRecord, afterwards: buildInfo.cacheable }
    },
    take: (kept) => {
      const handlers: ((module: typeof kept, done: () => void) => void)[] = []
      get.call('stylesheet', undefined, handlers)
      let calls = 0
      for (const handler of handlers) handler(kept, () => (calls += 1))
      return calls
    },
  }
}
