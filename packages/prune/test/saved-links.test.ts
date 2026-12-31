/**
 * AC-nextjs-used-atoms-50: the version of the cache webpack saves to disk, for a project whose
 * files are reached through symbolic links. It gets a new part when a link webpack resolved through
 * leads elsewhere at the next start, or when it is not known whether one does, and otherwise stays
 * as it was. Webpack's hooks are stand-ins here; `test/build/moved-links.test.ts` and
 * `test/build/moved-links-dev.test.ts` run it on webpack itself.
 */
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { HANDOFF_VARIABLE } from '../src/handoff.ts'
import { withNave } from '../src/index.ts'
import { link } from './helpers/symlinks.ts'
import { asConfig } from './helpers/wrapper-config.ts'

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  readonly name: string
  readonly version: string
}

/**
 * The version of a cache nothing was added to but this package's name and version.
 */
const UNCHANGED = `v|${manifest.name} ${manifest.version}`

const CLIENT = 'client-production'
const SERVER = 'server-production'

const made: string[] = []

// `withNave()` writes the variable; the stub makes Vitest put it back as it was.
beforeEach(() => {
  vi.stubEnv(HANDOFF_VARIABLE, '')
})

afterEach(() => {
  vi.unstubAllEnvs()
  for (const dir of made) rmSync(dir, { recursive: true, force: true })
  made.length = 0
})

/**
 * A project with the files `a.jsx` and `b.jsx`, and a link `page.jsx` that leads to the first.
 */
function linkedProject(): string {
  const prefix = path.join(tmpdir(), 'nave-saved-links-')
  const dir = realpathSync(mkdtempSync(prefix))
  made.push(dir)
  for (const name of ['a.jsx', 'b.jsx']) writeFileSync(path.join(dir, name), name)
  link(dir, 'page.jsx', 'a.jsx')
  return dir
}

type Tap = (argument: unknown) => unknown

/**
 * Webpack's hook, holding what taps it.
 */
function hook(): { readonly call: (argument: unknown) => void; readonly tap: unknown } {
  const taps: Tap[] = []
  return {
    tap: (_name: string, run: Tap) => void taps.push(run),
    call: (argument) => {
      for (const run of taps) run(argument)
    },
  }
}

interface Start {
  /**
   * Ends a compilation that depends on `files`, relative to the project.
   */
  readonly done: (files?: readonly string[]) => void
  /**
   * Ends one that webpack could not finish.
   */
  readonly fail: () => void
  /**
   * Resolves an import that goes through `files`, relative to the project.
   */
  readonly resolve: (files: readonly string[]) => void
  readonly version: string
}

const cacheDirectoryOf = (dir: string): string => path.join(dir, '.next/cache/webpack')

/**
 * The file that holds the links of the cache `name`.
 */
const listOf = (dir: string, name = SERVER): string =>
  path.join(cacheDirectoryOf(dir), `${name}-nave-links.json`)

/**
 * Starts webpack on the project: the cache version it is given, and what then happens in it. The
 * cache is saved as webpack saves it, at the end of the first compilation.
 */
function start(
  dir: string,
  {
    cache = { cacheDirectory: cacheDirectoryOf(dir), name: SERVER },
    missing = [],
  }: {
    readonly cache?: {
      readonly cacheDirectory?: string
      readonly cacheLocation?: string
      readonly name?: string
    }
    readonly missing?: readonly string[]
  } = {},
): Start {
  const config = { cache: { type: 'filesystem', version: 'v', ...cache }, plugins: [] }
  const context = { dir, dev: false, webpack: {} }
  const resolved = asConfig(withNave({})).webpack?.(config, context) as {
    readonly cache: { readonly version: string }
    readonly plugins: readonly { readonly apply: (compiler: unknown) => void }[]
  }
  const afterResolve = hook()
  const hooks = { done: hook(), failed: hook(), normalModuleFactory: hook() }
  const known = Object.fromEntries(
    Object.entries(hooks).filter(([name]) => !missing.includes(name)),
  )
  for (const plugin of resolved.plugins) plugin.apply({ hooks: known })
  hooks.normalModuleFactory.call(
    missing.includes('afterResolve') ? {} : { hooks: { afterResolve } },
  )

  const absolute = (files: readonly string[]): Set<string> =>
    new Set(files.map((file) => path.join(dir, file)))
  const saveCache = (): void => {
    if (cache.cacheDirectory === undefined || cache.name === undefined) return
    mkdirSync(path.join(cache.cacheDirectory, cache.name), { recursive: true })
  }
  return {
    version: resolved.cache.version,
    resolve: (files) => afterResolve.call({ fileDependencies: absolute(files) }),
    done: (files = []) => {
      hooks.done.call({ compilation: { fileDependencies: absolute(files) } })
      saveCache()
    },
    fail: () => {
      hooks.failed.call(new Error('a plugin threw'))
      saveCache()
    },
  }
}

/**
 * A project built once through its link, and the cache version of that build.
 */
function builtOnce(): { readonly dir: string; readonly first: string } {
  const dir = linkedProject()
  const run = start(dir)
  run.done(['page.jsx', 'a.jsx'])
  return { dir, first: run.version }
}

/**
 * The part of a cache version that is new since `UNCHANGED`, and fails when there is none.
 */
function addedTo(version: string): string {
  expect(version.startsWith(`${UNCHANGED}|`), version).toBe(true)
  return version.slice(UNCHANGED.length + 1)
}

/**
 * Two installed packages of one name, two workspace packages of that name, and the link
 * `node_modules/ui`, which leads to the first of `INSTALLED`.
 */
const INSTALLED = [
  'node_modules/.pnpm/ui@1/node_modules/ui',
  'node_modules/.pnpm/ui@2/node_modules/ui',
]
const WORKSPACE = ['packages/a', 'packages/b']
const PACKAGE = 'node_modules/ui'

function projectWithPackages(): string {
  const dir = linkedProject()
  for (const folder of [...INSTALLED, ...WORKSPACE]) {
    mkdirSync(path.join(dir, folder), { recursive: true })
  }
  return dir
}

describe('AC-nextjs-used-atoms-50: the version of the cache webpack saves, for a project with links', () => {
  it('gets nothing at the first start, which writes the list', () => {
    const dir = linkedProject()

    expect(start(dir).version).toBe(UNCHANGED)
    expect(existsSync(listOf(dir))).toBe(true)
  })

  it('stays as it was when no link moved', () => {
    const { dir, first } = builtOnce()

    expect(first).toBe(UNCHANGED)
    expect(start(dir).version).toBe(first)
  })

  it.each<[string, (dir: string) => void]>([
    ['leads to another file', (dir) => link(dir, 'page.jsx', 'b.jsx')],
    ['is gone', (dir) => rmSync(path.join(dir, 'page.jsx'))],
    [
      'is now a plain file',
      (dir) => {
        rmSync(path.join(dir, 'page.jsx'))
        writeFileSync(path.join(dir, 'page.jsx'), 'a.jsx')
      },
    ],
  ])('gets a new part when a link %s, and keeps it at the starts after that', (_what, change) => {
    const { dir } = builtOnce()
    change(dir)
    const second = start(dir)
    second.done(['page.jsx'])

    expect(addedTo(second.version)).not.toBe('')
    expect(start(dir).version).toBe(second.version)
  })

  it('gets another new part when the link is moved back', () => {
    const { dir } = builtOnce()
    link(dir, 'page.jsx', 'b.jsx')
    const second = start(dir)
    second.done(['page.jsx'])
    link(dir, 'page.jsx', 'a.jsx')
    const third = start(dir)

    expect(addedTo(third.version)).not.toBe(addedTo(second.version))
  })

  it('gets a new part for a link only an import was resolved through', () => {
    const dir = linkedProject()
    const first = start(dir)
    first.resolve(['page.jsx'])
    first.done()
    link(dir, 'page.jsx', 'b.jsx')

    expect(addedTo(start(dir).version)).not.toBe('')
  })

  it('gets a new part when a link moved while webpack ran, and was moved back after', () => {
    const dir = linkedProject()
    const first = start(dir)
    first.resolve(['page.jsx'])
    link(dir, 'page.jsx', 'b.jsx')
    first.done(['page.jsx'])
    link(dir, 'page.jsx', 'a.jsx')

    expect(addedTo(start(dir).version)).not.toBe('')
  })

  it('gets a new part when webpack’s last run crashed', () => {
    const dir = linkedProject()
    start(dir).fail()
    const second = start(dir)

    expect(addedTo(second.version)).not.toBe('')
    expect(start(dir).version).toBe(second.version)
  })

  it.each<[string, (file: string) => void]>([
    ['is missing', (file) => rmSync(file, { force: true })],
    ['is not JSON', (file) => writeFileSync(file, '{')],
    ['is null', (file) => writeFileSync(file, 'null')],
    ['has no id', (file) => writeFileSync(file, '{"links":{}}')],
    ['has no links', (file) => writeFileSync(file, '{"id":""}')],
    ['has links that are null', (file) => writeFileSync(file, '{"id":"","links":null}')],
    ['has links that are a list', (file) => writeFileSync(file, '{"id":"","links":[]}')],
  ])('gets a new part when the cache is there and the list %s', (_what, change) => {
    const { dir } = builtOnce()
    change(listOf(dir))

    expect(addedTo(start(dir).version)).not.toBe('')
  })

  it('stays when an ordinary package is installed again, in another folder of node_modules', () => {
    const dir = projectWithPackages()
    const [one = '', two = ''] = INSTALLED
    link(dir, PACKAGE, one)
    start(dir).done([PACKAGE])
    link(dir, PACKAGE, two)

    expect(start(dir).version).toBe(UNCHANGED)
  })

  it.each([
    ['from one workspace package to another', WORKSPACE[0]!, WORKSPACE[1]!],
    ['from an installed package to a workspace one', INSTALLED[0]!, WORKSPACE[0]!],
    ['from a workspace package to an installed one', WORKSPACE[0]!, INSTALLED[0]!],
  ])('gets a new part when a package’s link moves %s', (_what, from, to) => {
    const dir = projectWithPackages()
    link(dir, PACKAGE, from)
    start(dir).done([PACKAGE])
    link(dir, PACKAGE, to)

    expect(addedTo(start(dir).version)).not.toBe('')
  })

  it('stays when an upgrade removes a package’s folder, with the link to its dependency in it', () => {
    const dir = projectWithPackages()
    const folder = 'node_modules/.pnpm/list@1'
    const dependency = `${folder}/node_modules/ui`
    mkdirSync(path.join(dir, folder, 'node_modules'), { recursive: true })
    link(dir, dependency, INSTALLED[0]!)
    start(dir).done([dependency])
    rmSync(path.join(dir, folder), { recursive: true })
    const second = start(dir)
    second.done()

    expect(second.version).toBe(UNCHANGED)
    expect(start(dir).version).toBe(UNCHANGED)
  })

  it.each<[string, (dir: string) => void]>([
    ['comes back as a workspace package', (dir) => link(dir, PACKAGE, WORKSPACE[0]!)],
    ['comes back as a plain folder', (dir) => mkdirSync(path.join(dir, PACKAGE))],
  ])('gets a new part when an installed package’s link that was gone %s', (_what, comeBack) => {
    const dir = projectWithPackages()
    link(dir, PACKAGE, INSTALLED[0]!)
    start(dir).done([PACKAGE])
    rmSync(path.join(dir, PACKAGE))
    start(dir).done()
    comeBack(dir)

    expect(addedTo(start(dir).version)).not.toBe('')
  })

  it('gets a new part when a workspace package’s link is gone', () => {
    const dir = projectWithPackages()
    link(dir, PACKAGE, WORKSPACE[0]!)
    start(dir).done([PACKAGE])
    rmSync(path.join(dir, PACKAGE))

    expect(addedTo(start(dir).version)).not.toBe('')
  })

  it('stays when a link inside a package of node_modules moves', () => {
    const dir = projectWithPackages()
    const inside = `${INSTALLED[0]!}/index.js`
    link(dir, inside, 'a.jsx')
    start(dir).done([inside])
    link(dir, inside, 'b.jsx')

    expect(start(dir).version).toBe(UNCHANGED)
  })

  it('gets a new part for the one compiler that resolved through the link, of two', () => {
    const dir = linkedProject()
    const cacheOf = (name: string): { cacheDirectory: string; name: string } => ({
      cacheDirectory: cacheDirectoryOf(dir),
      name,
    })
    start(dir, { cache: cacheOf(SERVER) }).done(['page.jsx'])
    start(dir, { cache: cacheOf(CLIENT) }).done(['a.jsx'])
    link(dir, 'page.jsx', 'b.jsx')

    const server = start(dir, { cache: cacheOf(SERVER) })
    const client = start(dir, { cache: cacheOf(CLIENT) })

    expect(addedTo(server.version)).not.toBe('')
    expect(client.version).toBe(UNCHANGED)
  })

  it.each([
    ['directory', { name: SERVER }],
    ['name', { cacheDirectory: 'CACHE' }],
  ])('gets nothing, and no list is written, for a cache with no %s', (_what, given) => {
    const dir = linkedProject()
    const cache = 'cacheDirectory' in given ? { cacheDirectory: cacheDirectoryOf(dir) } : given
    const run = start(dir, { cache })
    run.done(['page.jsx'])

    expect(run.version).toBe(UNCHANGED)
    expect(readdirSync(dir).toSorted((a, b) => a.localeCompare(b))).toEqual([
      'a.jsx',
      'b.jsx',
      'page.jsx',
    ])
  })

  // Root writes a file whatever its mode says.
  it.skipIf(process.getuid?.() === 0)(
    'gets a new part, and nothing throws, when a link moved and the list cannot be written',
    () => {
      const { dir } = builtOnce()
      link(dir, 'page.jsx', 'b.jsx')
      chmodSync(listOf(dir), 0o444)
      const second = start(dir)

      expect(addedTo(second.version)).not.toBe('')
      expect(() => {
        second.resolve(['a.jsx'])
        second.done(['page.jsx'])
        second.fail()
      }).not.toThrow()
      expect(addedTo(start(dir).version)).not.toBe(addedTo(second.version))
    },
  )

  it.each(['done', 'failed', 'normalModuleFactory', 'afterResolve'])(
    'does not throw on a compiler without the hook %s',
    (name) => {
      const dir = linkedProject()
      const run = start(dir, { missing: [name] })

      expect(() => {
        run.resolve(['page.jsx'])
        run.done(['page.jsx'])
        run.fail()
      }).not.toThrow()
    },
  )

  it('does not throw when webpack’s hooks hand over something else', () => {
    const dir = linkedProject()
    const config = {
      cache: { type: 'filesystem', cacheDirectory: cacheDirectoryOf(dir), name: SERVER },
      plugins: [],
    }
    const resolved = asConfig(withNave({})).webpack?.(config, { dir, dev: false, webpack: {} }) as {
      readonly plugins: readonly { readonly apply: (compiler: unknown) => void }[]
    }
    const hooks = { done: hook(), failed: hook(), normalModuleFactory: hook() }

    expect(() => {
      for (const plugin of resolved.plugins) {
        plugin.apply({})
        plugin.apply({ hooks })
      }
      hooks.normalModuleFactory.call(undefined)
      hooks.done.call({})
      hooks.failed.call(undefined)
    }).not.toThrow()
  })

  it('keeps the list beside `cacheLocation` when the cache says one', () => {
    const dir = linkedProject()
    const location = path.join(dir, 'elsewhere/the-cache')
    const cache = { cacheDirectory: cacheDirectoryOf(dir), cacheLocation: location, name: SERVER }
    start(dir, { cache }).done(['page.jsx'])

    expect(existsSync(`${location}-nave-links.json`)).toBe(true)
    link(dir, 'page.jsx', 'b.jsx')
    expect(addedTo(start(dir, { cache }).version)).not.toBe('')
  })

  it('gets a new part when the link of a scoped package moves to another workspace package', () => {
    const dir = projectWithPackages()
    const [from = '', to = ''] = WORKSPACE
    link(dir, 'node_modules/@acme/ui', from)
    start(dir).done(['node_modules/@acme/ui'])
    link(dir, 'node_modules/@acme/ui', to)

    expect(addedTo(start(dir).version)).not.toBe('')
  })

  it('gets a new part for a listed link moved during a later run, before that run went through it', () => {
    const { dir } = builtOnce()
    const second = start(dir)
    link(dir, 'page.jsx', 'b.jsx')
    second.done(['page.jsx'])

    expect(addedTo(start(dir).version)).not.toBe('')
  })

  it('keeps the links of earlier runs in the list when a later run adds one', () => {
    const { dir } = builtOnce()
    link(dir, 'other.jsx', 'a.jsx')
    start(dir).done(['other.jsx'])
    link(dir, 'page.jsx', 'b.jsx')

    expect(addedTo(start(dir).version)).not.toBe('')
  })

  it('does not write the list again when a compilation adds nothing to it', () => {
    const dir = linkedProject()
    const run = start(dir)
    run.done(['page.jsx'])
    writeFileSync(listOf(dir), 'as left')
    run.done(['page.jsx'])

    expect(readFileSync(listOf(dir), 'utf8')).toBe('as left')
  })

  it('keeps the plugins the config had', () => {
    const dir = linkedProject()
    const own = { apply: () => {} }
    const config = {
      cache: { type: 'filesystem', cacheDirectory: cacheDirectoryOf(dir), name: SERVER },
      plugins: [own],
    }
    const resolved = asConfig(withNave({})).webpack?.(config, { dir, dev: false, webpack: {} }) as {
      readonly plugins: readonly unknown[]
    }

    expect(resolved.plugins[0]).toBe(own)
    expect(resolved.plugins).toHaveLength(3)
  })

  it('does not throw when a resolved import hands over no files', () => {
    const dir = linkedProject()
    const config = {
      cache: { type: 'filesystem', cacheDirectory: cacheDirectoryOf(dir), name: SERVER },
      plugins: [],
    }
    const resolved = asConfig(withNave({})).webpack?.(config, { dir, dev: false, webpack: {} }) as {
      readonly plugins: readonly { readonly apply: (compiler: unknown) => void }[]
    }
    const afterResolve = hook()
    const hooks = { done: hook(), failed: hook(), normalModuleFactory: hook() }
    for (const plugin of resolved.plugins) plugin.apply({ hooks })
    hooks.normalModuleFactory.call({ hooks: { afterResolve } })

    expect(() => afterResolve.call({})).not.toThrow()
  })
})
