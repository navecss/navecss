/**
 * AC-nextjs-used-atoms-45: the version of the cache webpack saves to disk, for a project whose
 * `tsconfig.json` or `jsconfig.json` sets where an import goes: it changes with what the config
 * sets there, since a module webpack keeps from an earlier build holds the files its imports led to
 * then, and with nothing else in the config. `test/build/config-edits.test.ts` runs it on webpack
 * itself.
 */
import { chmodSync, mkdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Project } from './helpers/project.ts'

import { HANDOFF_VARIABLE } from '../src/handoff.ts'
import { withNave } from '../src/index.ts'
import { scratchProjects } from './helpers/graph-fixture.ts'
import { asConfig } from './helpers/wrapper-config.ts'

const make = scratchProjects()

const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
  readonly name: string
  readonly version: string
}
const UNCHANGED = `v|${manifest.name} ${manifest.version}`

// `withNave()` writes the variable; the stub makes Vitest put it back as it was.
beforeEach(() => {
  vi.stubEnv(HANDOFF_VARIABLE, '')
})

afterEach(() => {
  vi.unstubAllEnvs()
})

/**
 * A project with no config but the ones in `files`.
 */
function projectWith(files: Record<string, string>): Project {
  const project = make()
  rmSync(path.join(project.dir, 'tsconfig.json'))
  project.write(files)
  return project
}

/**
 * The version of webpack's saved cache in the config the `webpack` function of `withNave()`
 * returns for the project, given one whose version is `v`. `nextConfig` is what `withNave()` wraps.
 */
function cacheVersionOf(project: Project, isDev = false, nextConfig: object = {}): string {
  const config = { cache: { type: 'filesystem', version: 'v' }, plugins: [] }
  const context = { dir: project.dir, dev: isDev, webpack: {} }
  const resolved = asConfig(withNave(nextConfig)).webpack?.(config, context)
  return (resolved as typeof config).cache.version
}

/**
 * The text of a config with these compiler options.
 */
const options = (compilerOptions: object, more: object = {}): string =>
  JSON.stringify({ compilerOptions, ...more })

const TO_A = options({ paths: { '@/*': ['./a/*'] } })
const TO_B = options({ paths: { '@/*': ['./b/*'] } })
const EXTENDING = JSON.stringify({ extends: './config/base.json' })

/**
 * A config that extends `base.json`, beside it, with and without compiler options of its own.
 */
const BESIDE = JSON.stringify({ extends: './base.json' })
const besideWith = (compilerOptions: object): string =>
  options(compilerOptions, { extends: './base.json' })
const KIT = { paths: { kit: ['./a/card'] } }
const KIT_BASE_URL = { baseUrl: './a' }

/**
 * `x.json` extends `y.json` and sets its own `paths`, and the `tsconfig.json` extends `x.json`.
 */
const layered = (x: string): Record<string, string> => ({
  'tsconfig.json': JSON.stringify({ extends: './x.json' }),
  'x.json': x,
  'y.json': options({ paths: { '~/*': ['./a/*'] } }),
})
const LATER_WINS = { 'tsconfig.json': JSON.stringify({ extends: ['./x.json', './y.json'] }) }
const BROKEN = '{ "compilerOptions": '

/**
 * A `jsconfig.json` webpack reads, its keys unquoted, sending `@/*` to `to`.
 */
const unquoted = (to: string): string => `{compilerOptions:{paths:{'@/*':['${to}']}}}`

/**
 * A config that extends `config/base.json` and sets these compiler options over it.
 */
const extendingWith = (compilerOptions: object): string =>
  options(compilerOptions, { extends: './config/base.json' })

/**
 * A package `two` that offers TypeScript the file `ts.json`, and, once `main` names it, offers
 * Turbopack `turbo.json`. Both send `@/*` to the same place.
 */
const offering = (manifest: object): Record<string, string> => ({
  'tsconfig.json': JSON.stringify({ extends: 'two' }),
  'node_modules/two/package.json': JSON.stringify({ name: 'two', ...manifest }),
  'node_modules/two/ts.json': options({ paths: { '@/*': ['../../a/*'] } }),
  'node_modules/two/turbo.json': options({ paths: { '@/*': ['../../a/*'] } }),
})
const OFFERING_TWO = offering({ tsconfig: 'ts.json', main: 'turbo.json' })

const REFERENCING = options({ paths: { '@/*': ['./a/*'] } }, { references: [{ path: './other' }] })

describe('the version of the cache webpack saves to disk, for a project with a config', () => {
  it.each<[string, Record<string, string>, Record<string, string>]>([
    ['a paths target is edited', { 'tsconfig.json': TO_A }, { 'tsconfig.json': TO_B }],
    ['a jsconfig.json is edited', { 'jsconfig.json': TO_A }, { 'jsconfig.json': TO_B }],
    [
      'a paths entry is added',
      { 'tsconfig.json': TO_A },
      { 'tsconfig.json': options({ paths: { '@/*': ['./a/*'], '~/*': ['./b/*'] } }) },
    ],
    [
      'the targets of an entry change places',
      { 'tsconfig.json': options({ paths: { '@/*': ['./a/*', './b/*'] } }) },
      { 'tsconfig.json': options({ paths: { '@/*': ['./b/*', './a/*'] } }) },
    ],
    [
      'baseUrl is edited',
      { 'tsconfig.json': options({ baseUrl: './a' }) },
      { 'tsconfig.json': options({ baseUrl: './b' }) },
    ],
    [
      'baseUrl is edited under the same paths',
      { 'tsconfig.json': options({ baseUrl: '.', paths: { '@/*': ['./a/*'] } }) },
      { 'tsconfig.json': options({ baseUrl: './b', paths: { '@/*': ['./a/*'] } }) },
    ],
    [
      'an extended config is edited',
      { 'tsconfig.json': EXTENDING, 'config/base.json': TO_A },
      { 'tsconfig.json': EXTENDING, 'config/base.json': TO_B },
    ],
    ['paths are set for the first time', { 'tsconfig.json': '{}' }, { 'tsconfig.json': TO_A }],
    ['paths are removed', { 'tsconfig.json': TO_A }, { 'tsconfig.json': '{}' }],
    [
      'a tsconfig.json appears ahead of a jsconfig.json',
      { 'jsconfig.json': TO_A },
      { 'jsconfig.json': TO_A, 'tsconfig.json': TO_B },
    ],
    [
      'a paths pattern is renamed',
      { 'tsconfig.json': TO_A },
      { 'tsconfig.json': options({ paths: { '~/*': ['./a/*'] } }) },
    ],
    [
      'a later target is edited',
      { 'tsconfig.json': options({ paths: { '@/*': ['./a/*', './b/*'] } }) },
      { 'tsconfig.json': options({ paths: { '@/*': ['./a/*', './c/*'] } }) },
    ],
    [
      'the config TypeScript takes from a package that offers two is edited',
      OFFERING_TWO,
      { 'node_modules/two/ts.json': options({ paths: { '@/*': ['../../b/*'] } }) },
    ],
    [
      'a jsconfig.json that extends a config sets the paths it already had from there',
      {
        'jsconfig.json': EXTENDING,
        'config/base.json': options({ paths: { kit: ['../a/card'] } }),
      },
      { 'jsconfig.json': extendingWith({ paths: { kit: ['./a/card'] } }) },
    ],
    [
      'paths are set to null over inherited ones',
      { 'tsconfig.json': EXTENDING, 'config/base.json': TO_A },
      { 'tsconfig.json': '{"extends":"./config/base.json","compilerOptions":{"paths":null}}' },
    ],
    [
      'the config only Turbopack takes from a package that offers two is edited',
      OFFERING_TWO,
      { 'node_modules/two/turbo.json': options({ paths: { '@/*': ['../../b/*'] } }) },
    ],
    [
      'paths move from a base into the jsconfig.json that extends it',
      { 'jsconfig.json': BESIDE, 'base.json': options(KIT) },
      { 'jsconfig.json': besideWith(KIT), 'base.json': '{}' },
    ],
    [
      'paths move out of the jsconfig.json into its base',
      { 'jsconfig.json': besideWith(KIT), 'base.json': '{}' },
      { 'jsconfig.json': BESIDE, 'base.json': options(KIT) },
    ],
    [
      'baseUrl moves from a base into the jsconfig.json',
      { 'jsconfig.json': BESIDE, 'base.json': options(KIT_BASE_URL) },
      { 'jsconfig.json': besideWith(KIT_BASE_URL), 'base.json': '{}' },
    ],
    [
      'an identical tsconfig.json appears ahead of a jsconfig.json',
      { 'jsconfig.json': BESIDE, 'base.json': options(KIT) },
      { 'tsconfig.json': BESIDE },
    ],
    [
      'an extends becomes a list whose later config wins',
      layered(options({ paths: { '@/*': ['./a/*'] } }, { extends: './y.json' })),
      LATER_WINS,
    ],
    [
      'an extends becomes a list whose later config wins back paths set to null',
      layered('{"extends":"./y.json","compilerOptions":{"paths":null}}'),
      LATER_WINS,
    ],
    [
      'a list in extends gains the config its first one extends, which then wins',
      {
        ...layered(options({ paths: { '@/*': ['./a/*'] } }, { extends: './y.json' })),
        'tsconfig.json': JSON.stringify({ extends: ['./x.json'] }),
        'y.json': options({ paths: { '@/*': ['./b/*'] } }),
      },
      LATER_WINS,
    ],
    [
      'an extended config is no longer valid JSON, and nothing else sets either option',
      { 'tsconfig.json': EXTENDING, 'config/base.json': BROKEN },
      { 'config/base.json': '{}' },
    ],
    [
      'paths are edited in a jsconfig.json with unquoted keys',
      { 'jsconfig.json': unquoted('./a/*') },
      { 'jsconfig.json': unquoted('./b/*') },
    ],
    [
      'a script appears beside the config of a package, which has webpack start its paths elsewhere',
      {
        'tsconfig.json': JSON.stringify({ extends: 'cfg/next' }),
        'node_modules/cfg/next.json': TO_A,
      },
      { 'node_modules/cfg/next.js': '' },
    ],
    [
      'the config of a package that Node finds in place of the one TypeScript takes gains paths',
      {
        'tsconfig.json': JSON.stringify({ extends: ['cfg/next'] }),
        'node_modules/cfg/package.json': JSON.stringify({
          name: 'cfg',
          exports: { './next': { types: './next.json', default: './o/o.json' } },
        }),
        'node_modules/cfg/next.json': TO_A,
        'node_modules/cfg/o/o.json': '{}',
      },
      { 'node_modules/cfg/o/o.json': TO_B },
    ],
    [
      'an extended config that is not valid JSON is repaired, beside paths set over it',
      { 'tsconfig.json': extendingWith(KIT), 'config/base.json': BROKEN },
      { 'config/base.json': '{}' },
    ],
  ])('changes when %s', (_what, before, after) => {
    const project = projectWith(before)
    const first = cacheVersionOf(project)
    project.write(after)
    expect(cacheVersionOf(project)).not.toBe(first)
  })

  it.each<[string, string]>([
    ['nothing', TO_A],
    ['a comment and the white space', `// Where imports go.\n${TO_A.replaceAll(',', ',\n  ')}\n`],
    ['an option that moves no import', options({ paths: { '@/*': ['./a/*'] }, strict: true })],
    [
      'the list of files, which Next.js itself adds to',
      options({ paths: { '@/*': ['./a/*'] } }, { include: ['.next/types/**/*.ts'] }),
    ],
  ])('stays when an edit changes %s', (_what, after) => {
    const project = projectWith({ 'tsconfig.json': TO_A })
    const first = cacheVersionOf(project)
    expect(first).not.toBe(UNCHANGED)
    project.write({ 'tsconfig.json': after })
    expect(cacheVersionOf(project)).toBe(first)
  })

  it.each<[string, Record<string, string>, Record<string, string>]>([
    [
      'paths are edited in a config that is only referenced',
      { 'tsconfig.json': REFERENCING, 'other/tsconfig.json': TO_A },
      { 'other/tsconfig.json': TO_B },
    ],
  ])('stays when %s', (_what, before, after) => {
    const project = projectWith(before)
    const first = cacheVersionOf(project)
    expect(first).not.toBe(UNCHANGED)
    project.write(after)
    expect(cacheVersionOf(project)).toBe(first)
  })

  // Webpack reads what a linked config extends beside the link, and Turbopack beside the file.
  it.each([
    ['beside the link, which webpack follows', 'more.json'],
    ['beside the file, which Turbopack follows', 'shared/more.json'],
  ])('changes when a config is edited that a linked one extends %s', (_where, edited) => {
    const project = projectWith({
      'tsconfig.json': BESIDE,
      'shared/next.json': JSON.stringify({ extends: './more.json' }),
      'more.json': TO_A,
      'shared/more.json': TO_A,
    })
    symlinkSync('shared/next.json', path.join(project.dir, 'base.json'))
    const first = cacheVersionOf(project)
    project.write({ [edited]: TO_B })
    expect(cacheVersionOf(project)).not.toBe(first)
  })

  it('says so, and does not fail, when the config cannot be read', () => {
    const project = projectWith({
      'jsconfig.json': options({ paths: { '@/*': ['./a/*'] } }, { extends: './cfg/loop.json' }),
    })
    mkdirSync(path.join(project.dir, 'cfg'))
    symlinkSync('loop.json', path.join(project.dir, 'cfg/loop.json'))
    const unread = cacheVersionOf(project)
    expect(unread).not.toBe(UNCHANGED)
    project.write({ 'jsconfig.json': '{}' })
    expect(cacheVersionOf(project)).not.toBe(unread)
  })

  // Root opens a file whatever its mode says.
  it.skipIf(process.getuid?.() === 0)('has a digest for a config that cannot be opened', () => {
    const project = projectWith({ 'jsconfig.json': TO_A })
    chmodSync(path.join(project.dir, 'jsconfig.json'), 0o000)
    const version = cacheVersionOf(project)
    expect(version.startsWith(`${UNCHANGED}|`), version).toBe(true)
    expect(version).not.toBe(`${UNCHANGED}|config not read`)
  })

  it.skipIf(process.getuid?.() === 0)(
    'changes when an extended config that could not be opened can be, beside paths set over it',
    () => {
      const project = projectWith({
        'tsconfig.json': extendingWith(KIT),
        'config/base.json': '{}',
      })
      const base = path.join(project.dir, 'config/base.json')
      chmodSync(base, 0o000)
      const first = cacheVersionOf(project)
      chmodSync(base, 0o644)
      expect(cacheVersionOf(project)).not.toBe(first)
    },
  )

  it('goes after the version there and this package, and is the same for next dev', () => {
    const project = projectWith({ 'tsconfig.json': TO_A })
    const version = cacheVersionOf(project)
    expect(version.startsWith(`${UNCHANGED}|`), version).toBe(true)
    expect(cacheVersionOf(project, true)).toBe(version)
  })

  it.each<[string, Record<string, string>]>([
    ['no config', {}],
    [
      'a config that sets neither paths nor baseUrl',
      { 'tsconfig.json': options({ strict: true }) },
    ],
  ])('has nothing added for a project with %s', (_what, files) => {
    expect(cacheVersionOf(projectWith(files))).toBe(UNCHANGED)
  })
})

/**
 * A `next.config` whose `typescript.tsconfigPath` is `value`.
 */
const naming = (value: unknown): object => ({ typescript: { tsconfigPath: value } })

describe('the version of the cache webpack saves to disk, with typescript.tsconfigPath', () => {
  const BUILD = naming('tsconfig.build.json')

  it('changes when a paths target in the named config is edited', () => {
    const project = projectWith({ 'tsconfig.build.json': TO_A })
    const first = cacheVersionOf(project, false, BUILD)
    project.write({ 'tsconfig.build.json': TO_B })
    expect(cacheVersionOf(project, false, BUILD)).not.toBe(first)
  })

  it('changes when the value names another config', () => {
    const project = projectWith({ 'tsconfig.build.json': TO_A, 'tsconfig.other.json': TO_B })
    const first = cacheVersionOf(project, false, BUILD)
    expect(cacheVersionOf(project, false, naming('tsconfig.other.json'))).not.toBe(first)
  })

  it('stays when the tsconfig.json that is not read is edited', () => {
    const project = projectWith({ 'tsconfig.json': TO_A, 'tsconfig.build.json': TO_A })
    const first = cacheVersionOf(project, false, BUILD)
    expect(first).not.toBe(UNCHANGED)
    project.write({ 'tsconfig.json': TO_B })
    expect(cacheVersionOf(project, false, BUILD)).toBe(first)
  })

  // eslint-disable-next-line unicorn/no-null -- a config can hold it, and Next.js accepts it
  it.each(['', null])('is that of an app that sets none when the value is %j', (value) => {
    const project = projectWith({ 'tsconfig.json': TO_A })
    expect(cacheVersionOf(project, false, naming(value))).toBe(cacheVersionOf(project))
  })
})
