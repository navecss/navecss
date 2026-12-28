/**
 * The version of the cache webpack saves to disk, for a project whose `tsconfig.json` or
 * `jsconfig.json` sets where an import goes: it changes with what the config sets there, since a
 * module webpack keeps from an earlier build holds the files its imports led to then, and with
 * nothing else in the config. `test/build/config-edits.test.ts` runs it on webpack itself.
 */
import { readFileSync, rmSync } from 'node:fs'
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
