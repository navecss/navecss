/**
 * What `withNave()` does to webpack's config, on stand-ins for webpack's hooks: the plugin it adds
 * marks a stylesheet that declares the project and that webpack recorded nothing about as not
 * cacheable, and asks for it to be built again when the dot-named pages and folders of pages are no
 * longer those it was built with, and a cache webpack saves to disk carries this package's version,
 * so an upgrade drops it. `test/build/file-links.test.ts` and
 * `test/build/routed-folders-warm.test.ts` run them on webpack itself.
 */
import { readFileSync, rmSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import type { ConfigLike } from './helpers/wrapper-config.ts'

import { HANDOFF_VARIABLE } from '../src/handoff.ts'
import { withNave } from '../src/index.ts'
import { makeProject, registerIsolation } from './helpers/plugin-fixtures.ts'
import { asConfig } from './helpers/wrapper-config.ts'

const DIR = '/work/apps/web'

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  readonly name: string
  readonly version: string
}
const ID = `${manifest.name} ${manifest.version}`

interface BuildInfo {
  cacheable?: boolean
  contextDependencies?: Set<string>
  snapshot?: object | null | undefined
}

interface StandInModule {
  readonly buildInfo?: BuildInfo
}

interface Plugin {
  readonly apply: (compiler: unknown) => void
}

interface ResolvedConfig {
  cache?: unknown
  plugins?: Plugin[]
}

/**
 * A hook that keeps what taps it. A call runs each tap, and returns what the first one with an
 * answer said.
 */
function hook<Argument>(): {
  readonly call: (argument: Argument) => unknown
  readonly tap: (name: string, run: (argument: Argument) => unknown) => void
} {
  const taps: ((argument: Argument) => unknown)[] = []
  return {
    tap: (_name, run) => void taps.push(run),
    call: (argument) => taps.map((run) => run(argument)).find((answer) => answer !== undefined),
  }
}

/**
 * The config the `webpack` function of a wrapped `user` config returns, given `config`.
 */
function webpackConfigOf(options: {
  readonly config?: Record<string, unknown>
  readonly dev?: boolean
  readonly dir?: string
  readonly normalModule?: unknown
  readonly user?: ConfigLike
}): ResolvedConfig {
  const { config = { plugins: [] }, dev = false, dir = DIR, normalModule, user = {} } = options
  const wrapped = asConfig(withNave(user))
  return wrapped.webpack?.(config, {
    dir,
    dev,
    webpack: { NormalModule: normalModule },
  }) as ResolvedConfig
}

/**
 * The plugins `withNave()` leaves in webpack's config, beside those `config` had.
 */
function pluginsOf(options: Parameters<typeof webpackConfigOf>[0]): Plugin[] {
  return webpackConfigOf(options).plugins ?? []
}

type ModuleHook = ReturnType<typeof hook<StandInModule>>

/**
 * The hooks webpack calls for each module.
 */
interface ModuleHooks {
  readonly beforeSnapshot: ModuleHook
  readonly buildModule: ModuleHook
  readonly needBuild: ModuleHook
  readonly succeedModule: ModuleHook
}

/**
 * The hooks of one compilation, on a compiler with the plugin applied and without the hooks of
 * `missing`, for the project in `dir`.
 */
function watchedHooks({
  dir = DIR,
  missing = [],
}: {
  readonly dir?: string
  readonly missing?: readonly (keyof ModuleHooks)[]
} = {}): ModuleHooks {
  const hooks = {
    beforeSnapshot: hook<StandInModule>(),
    buildModule: hook<StandInModule>(),
    needBuild: hook<StandInModule>(),
    succeedModule: hook<StandInModule>(),
  }
  const { beforeSnapshot, buildModule, needBuild, succeedModule } = Object.fromEntries(
    Object.entries(hooks).filter(([name]) => !missing.includes(name as keyof ModuleHooks)),
  )
  const compilation = hook<unknown>()
  const plugins = pluginsOf({
    dir,
    normalModule: { getCompilationHooks: () => ({ beforeSnapshot, needBuild }) },
  })
  for (const plugin of plugins) plugin.apply({ hooks: { compilation } })
  compilation.call({ hooks: { buildModule, succeedModule } })
  return hooks
}

/**
 * Builds `module` on a compiler with webpack's hooks and the plugin applied: webpack calls
 * `buildModule` and `beforeSnapshot`, records `snapshot` (and drops what the module depends on
 * either way), then calls `succeedModule`.
 */
function buildWith(
  snapshot: object | null | undefined,
  buildInfo: BuildInfo,
  { beforeSnapshot, buildModule, succeedModule }: ModuleHooks = watchedHooks(),
): BuildInfo {
  const module = { buildInfo }
  buildModule.call(module)
  beforeSnapshot.call(module)
  delete buildInfo.contextDependencies
  buildInfo.snapshot = snapshot
  succeedModule.call(module)
  return buildInfo
}

/**
 * Puts the hand-off variable `withNave()` sets back as it was, after each test of a `describe`.
 */
function restoreHandoffAfterEach(): void {
  let saved: string | undefined

  beforeEach(() => {
    saved = process.env[HANDOFF_VARIABLE]
  })

  afterEach(() => {
    if (saved === undefined) delete process.env[HANDOFF_VARIABLE]
    else process.env[HANDOFF_VARIABLE] = saved
  })
}

describe('AC-nextjs-used-atoms-45: the plugin withNave() adds to webpack', () => {
  restoreHandoffAfterEach()

  it('marks a stylesheet that declares the project as not cacheable when webpack recorded nothing about it', () => {
    const built = buildWith(undefined, { cacheable: true, contextDependencies: new Set([DIR]) })
    expect(built.cacheable).toBe(false)
  })

  it('marks it when the record is null, which is what webpack leaves', () => {
    // eslint-disable-next-line unicorn/no-null -- webpack itself leaves `null`
    const built = buildWith(null, { cacheable: true, contextDependencies: new Set([DIR]) })
    expect(built.cacheable).toBe(false)
  })

  it('does nothing when webpack calls it for a module whose directories are not a set', () => {
    const contextDependencies = [DIR] as unknown as Set<string>
    expect(() => buildWith(undefined, { cacheable: true, contextDependencies })).not.toThrow()
  })

  it('does nothing when webpack calls it for a module whose record is frozen', () => {
    const { beforeSnapshot, succeedModule } = watchedHooks()
    const module = {
      buildInfo: Object.freeze({ cacheable: true, contextDependencies: new Set([DIR]) }),
    }
    expect(() => {
      beforeSnapshot.call(module)
      succeedModule.call(module)
    }).not.toThrow()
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

  it.each(['beforeSnapshot', 'buildModule', 'needBuild', 'succeedModule'] as const)(
    'does nothing on a compiler with every hook but %s',
    (name) => {
      const hooks = watchedHooks({ missing: [name] })
      const build = (): BuildInfo =>
        buildWith({}, { cacheable: true, contextDependencies: new Set([DIR]) }, hooks)

      expect(build).not.toThrow()
      expect(build().cacheable).toBe(true)
    },
  )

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

const PAGES = { 'app/.well-known/x/page.jsx': '', 'app/page.jsx': '', 'pages/.file.jsx': '' }

/**
 * A stylesheet that declares `declared` (the project when omitted), as a cache webpack saved
 * holds it after a build with the pages there are.
 */
function savedBuild(dir: string, declared: string = dir): StandInModule {
  const contextDependencies = new Set([declared])
  const built = buildWith({}, { cacheable: true, contextDependencies }, watchedHooks({ dir }))
  return { buildInfo: structuredClone(built) }
}

describe('AC-nextjs-used-atoms-46: the plugin withNave() adds to webpack, for the names webpack leaves out', () => {
  registerIsolation()
  restoreHandoffAfterEach()

  it('does not ask for a stylesheet built with the names there are now', () => {
    const { dir } = makeProject(PAGES)
    const saved = savedBuild(dir)

    expect(watchedHooks({ dir }).needBuild.call(saved)).toBeUndefined()
  })

  it.each<[string, (project: ReturnType<typeof makeProject>) => void]>([
    ['a dot folder is added to app/', ({ write }) => write({ 'app/.new/page.jsx': '' })],
    ['one is added to a folder of app/', ({ write }) => write({ 'app/in/.new/page.jsx': '' })],
    ['one is added to a dot folder', ({ write }) => write({ 'app/.well-known/.in/page.jsx': '' })],
    ['one is added to pages/', ({ write }) => write({ 'pages/.new/y.jsx': '' })],
    ['a dot-named page is added', ({ write }) => write({ 'pages/.more.jsx': '' })],
    ['a dot folder is removed', ({ dir }) => rmSync(`${dir}/app/.well-known`, { recursive: true })],
    ['a dot-named page is removed', ({ dir }) => rmSync(`${dir}/pages/.file.jsx`)],
  ])('asks for it to be built again when %s', (_what, change) => {
    const project = makeProject(PAGES)
    const saved = savedBuild(project.dir)
    change(project)

    expect(watchedHooks({ dir: project.dir }).needBuild.call(saved)).toBe(true)
  })

  it('does not ask for one that does not declare the project', () => {
    const project = makeProject(PAGES)
    const saved = savedBuild(project.dir, '/work/other')
    project.write({ 'app/.new/page.jsx': '' })

    expect(watchedHooks({ dir: project.dir }).needBuild.call(saved)).toBeUndefined()
  })

  it('asks for it when the page came while it was being built', () => {
    const project = makeProject(PAGES)
    const { dir } = project
    const hooks = watchedHooks({ dir })
    const module = { buildInfo: { cacheable: true, contextDependencies: new Set([dir]) } }
    hooks.buildModule.call(module)
    project.write({ 'app/.new/page.jsx': '' })
    const built = buildWith({}, module.buildInfo, hooks)

    const saved = { buildInfo: structuredClone(built) }
    expect(watchedHooks({ dir }).needBuild.call(saved)).toBe(true)
  })

  it('reads the names again in a later compilation of the same compiler', () => {
    const project = makeProject(PAGES)
    const { dir } = project
    const saved = savedBuild(dir)
    let needBuild = hook<StandInModule>()
    const compilation = hook<unknown>()
    const plugins = pluginsOf({
      dir,
      normalModule: {
        getCompilationHooks: () => ({ beforeSnapshot: hook<StandInModule>(), needBuild }),
      },
    })
    for (const plugin of plugins) plugin.apply({ hooks: { compilation } })
    const compile = (): void => {
      needBuild = hook<StandInModule>()
      compilation.call({
        hooks: { buildModule: hook<StandInModule>(), succeedModule: hook<StandInModule>() },
      })
    }

    compile()
    expect(needBuild.call(saved)).toBeUndefined()
    project.write({ 'app/.new/page.jsx': '' })
    compile()
    expect(needBuild.call(saved)).toBe(true)
  })

  it('still marks a stylesheet webpack recorded nothing about on a compiler with no needBuild hook', () => {
    const { dir } = makeProject(PAGES)
    const hooks = watchedHooks({ dir, missing: ['needBuild'] })
    const buildInfo = { cacheable: true, contextDependencies: new Set([dir]) }

    expect(buildWith(undefined, buildInfo, hooks).cacheable).toBe(false)
  })
})

describe('AC-nextjs-used-atoms-45: the version of the cache webpack saves to disk', () => {
  restoreHandoffAfterEach()

  const filesystem = (): Record<string, unknown> => ({
    type: 'filesystem',
    version: 'v',
    compression: false,
  })
  const expected = { type: 'filesystem', version: `v|${ID}`, compression: false }

  it('adds this package and its version after the version there, and keeps the other fields', () => {
    const resolved = webpackConfigOf({ config: { cache: filesystem() } })
    expect(resolved.cache).toStrictEqual(expected)
  })

  it('adds them to a cache with no version of its own', () => {
    const resolved = webpackConfigOf({ config: { cache: { type: 'filesystem' } } })
    const { version } = resolved.cache as { version: string }
    expect(version).toContain(ID)
    expect(version).not.toContain('undefined')
  })

  it('adds them to the cache of the config the webpack function of the config returns', () => {
    const resolved = webpackConfigOf({
      user: { webpack: () => ({ cache: { type: 'filesystem', version: 'theirs' } }) },
    })
    expect(resolved.cache).toStrictEqual({ type: 'filesystem', version: `theirs|${ID}` })
  })

  it.each([true, false])('adds them when the compile has dev set to %s', (dev) => {
    const resolved = webpackConfigOf({ config: { cache: filesystem() }, dev })
    expect(resolved.cache).toStrictEqual(expected)
  })

  it('adds them beside a frozen cache object', () => {
    const resolved = webpackConfigOf({ config: { cache: Object.freeze(filesystem()) } })
    expect(resolved.cache).toStrictEqual(expected)
  })

  it.each<[string, Record<string, unknown>]>([
    ['false', { cache: false }],
    ['true', { cache: true }],
    ['a memory cache', { cache: { type: 'memory' } }],
    ['absent', {}],
  ])('leaves a cache that is %s as it was', (_what, config) => {
    const before = structuredClone(config)
    const resolved = webpackConfigOf({ config: { ...config } })
    expect('cache' in resolved).toBe('cache' in before)
    expect(resolved.cache).toStrictEqual(before.cache)
  })
})
