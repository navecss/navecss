/**
 * AC-nextjs-used-atoms-45: the version of the cache webpack saves to disk, for a project whose `tsconfig.json` or
 * `jsconfig.json` sets where an import goes: it changes with what the config sets there, since a
 * module webpack keeps from an earlier build holds the files its imports led to then, and with
 * nothing else in the config. `test/build/config-edits.test.ts` runs it on webpack itself.
 */
import { mkdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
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
 * returns for the project, given one whose version is `v`.
 */
function cacheVersionOf(project: Project, isDev = false): string {
  const config = { cache: { type: 'filesystem', version: 'v' }, plugins: [] }
  const context = { dir: project.dir, dev: isDev, webpack: {} }
  const resolved = asConfig(withNave({})).webpack?.(config, context)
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

/**
 * A config whose first target is the project's own `a/`, wherever the config is, and whose second
 * is relative to the config.
 */
const PARTLY_RELATIVE = options({ paths: { '@/*': ['${configDir}/a/*', '../../b/*'] } })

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
      'the config TypeScript takes from a package moves to an identical one in another directory',
      {
        ...offering({ tsconfig: 'ts.json', main: 'turbo.json' }),
        'node_modules/two/ts.json': PARTLY_RELATIVE,
        'node_modules/two/turbo.json': PARTLY_RELATIVE,
        'node_modules/two/deep/ts.json': PARTLY_RELATIVE,
      },
      {
        'node_modules/two/package.json': JSON.stringify({
          name: 'two',
          tsconfig: 'deep/ts.json',
          main: 'turbo.json',
        }),
      },
    ],
    [
      'only the config TypeScript takes from a package sets paths, and it is edited',
      { ...OFFERING_TWO, 'node_modules/two/turbo.json': '{}' },
      { 'node_modules/two/ts.json': options({ paths: { '@/*': ['../../b/*'] } }) },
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
      'a package that is extended gains a main that names an identical config',
      offering({ tsconfig: 'ts.json' }),
      { 'node_modules/two/package.json': OFFERING_TWO['node_modules/two/package.json']! },
    ],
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

  it('has nothing added, and does not fail, when the config cannot be read', () => {
    const project = projectWith({
      'jsconfig.json': options({ paths: { '@/*': ['./a/*'] } }, { extends: './cfg/loop.json' }),
    })
    mkdirSync(path.join(project.dir, 'cfg'))
    symlinkSync('loop.json', path.join(project.dir, 'cfg/loop.json'))
    expect(cacheVersionOf(project)).toBe(UNCHANGED)
  })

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
    ['a config whose paths are empty', { 'tsconfig.json': options({ paths: {} }) }],
  ])('has nothing added for a project with %s', (_what, files) => {
    expect(cacheVersionOf(projectWith(files))).toBe(UNCHANGED)
  })
})
