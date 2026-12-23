/**
 * The plugin `withNave()` adds to webpack, on stand-ins for webpack's hooks: a stylesheet that
 * declares the project and that webpack recorded nothing about is marked as not cacheable, and
 * nothing else is touched. `test/build/file-links.test.ts` runs it on webpack itself.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { ConfigLike } from './helpers/wrapper-config.ts'

import { HANDOFF_VARIABLE } from '../src/handoff.ts'
import { withNave } from '../src/index.ts'
import { asConfig } from './helpers/wrapper-config.ts'

const DIR = '/work/apps/web'

interface BuildInfo {
  cacheable?: boolean
  contextDependencies?: Set<string>
  snapshot?: object | undefined
}

interface StandInModule {
  readonly buildInfo?: BuildInfo
}

interface Plugin {
  readonly apply: (compiler: unknown) => void
}

/**
 * A hook that keeps what taps it, and calls each tap.
 */
function hook<Argument>(): {
  readonly call: (argument: Argument) => void
  readonly tap: (name: string, run: (argument: Argument) => void) => void
} {
  const taps: ((argument: Argument) => void)[] = []
  return {
    tap: (_name, run) => void taps.push(run),
    call: (argument) => {
      for (const run of taps) run(argument)
    },
  }
}

/**
 * The plugins `withNave()` leaves in webpack's config, beside those `config` had.
 */
function pluginsOf(options: {
  readonly config?: Record<string, unknown>
  readonly normalModule?: unknown
  readonly user?: ConfigLike
}): Plugin[] {
  const { config = { plugins: [] }, normalModule, user = {} } = options
  const wrapped = asConfig(withNave(user))
  const resolved = wrapped.webpack?.(config, {
    dir: DIR,
    webpack: { NormalModule: normalModule },
  }) as { plugins?: Plugin[] }
  return resolved.plugins ?? []
}

/**
 * Builds `module` on a compiler with webpack's two hooks and the plugin applied: webpack calls
 * `beforeSnapshot`, records `snapshot` (and drops what the module depends on either way), then
 * calls `succeedModule`.
 */
function buildWith(snapshot: object | undefined, buildInfo: BuildInfo): BuildInfo {
  const beforeSnapshot = hook<StandInModule>()
  const succeedModule = hook<StandInModule>()
  const compilation = hook<unknown>()
  const plugins = pluginsOf({
    normalModule: { getCompilationHooks: () => ({ beforeSnapshot }) },
  })
  for (const plugin of plugins) plugin.apply({ hooks: { compilation } })
  compilation.call({ hooks: { succeedModule } })
  const module = { buildInfo }
  beforeSnapshot.call(module)
  delete buildInfo.contextDependencies
  buildInfo.snapshot = snapshot
  succeedModule.call(module)
  return buildInfo
}

describe('AC-nextjs-used-atoms-45: the plugin withNave() adds to webpack', () => {
  let saved: string | undefined

  beforeEach(() => {
    saved = process.env[HANDOFF_VARIABLE]
  })

  afterEach(() => {
    if (saved === undefined) delete process.env[HANDOFF_VARIABLE]
    else process.env[HANDOFF_VARIABLE] = saved
  })

  it('marks a stylesheet that declares the project as not cacheable when webpack recorded nothing about it', () => {
    const built = buildWith(undefined, { cacheable: true, contextDependencies: new Set([DIR]) })
    expect(built.cacheable).toBe(false)
  })

  it('leaves it cacheable when webpack recorded what it depends on', () => {
    const built = buildWith({}, { cacheable: true, contextDependencies: new Set([DIR]) })
    expect(built.cacheable).toBe(true)
  })

  it.each([
    ['another directory', { cacheable: true, contextDependencies: new Set(['/work/other']) }],
    ['no directory', { cacheable: true }],
  ])('leaves a module that declares %s alone', (_what, buildInfo) => {
    expect(buildWith(undefined, buildInfo).cacheable).toBe(true)
  })

  it.each<[string, unknown, (compilation: unknown) => unknown]>([
    ['no NormalModule', undefined, () => ({ hooks: { succeedModule: hook() } })],
    [
      'no beforeSnapshot hook',
      { getCompilationHooks: () => ({}) },
      () => ({ hooks: { succeedModule: hook() } }),
    ],
    [
      'no succeedModule hook',
      { getCompilationHooks: () => ({ beforeSnapshot: hook() }) },
      () => ({ hooks: {} }),
    ],
    [
      'a compilation NormalModule refuses',
      {
        getCompilationHooks: () => {
          throw new TypeError("The 'compilation' argument must be an instance of Compilation")
        },
      },
      () => ({ hooks: { succeedModule: hook() } }),
    ],
  ])('does nothing on a compiler with %s', (_what, normalModule, compilationOf) => {
    const compilation = hook<unknown>()
    const plugins = pluginsOf({ normalModule })
    expect(plugins).toHaveLength(1)
    expect(() => {
      for (const plugin of plugins) plugin.apply({ hooks: { compilation } })
      compilation.call(compilationOf(undefined))
    }).not.toThrow()
  })

  it('does nothing on a compiler with no hooks', () => {
    const [plugin] = pluginsOf({})
    expect(plugin).toBeDefined()
    expect(() => plugin?.apply({})).not.toThrow()
  })

  it('is there when the webpack function of the config returns another object, beside its plugins', () => {
    const own: Plugin = { apply: () => {} }
    const plugins = pluginsOf({ user: { webpack: () => ({ plugins: [own] }) } })
    expect(plugins).toHaveLength(2)
    expect(plugins).toContain(own)
  })

  it('is there when webpack’s config lists no plugins', () => {
    expect(pluginsOf({ config: {} })).toHaveLength(1)
  })
})
