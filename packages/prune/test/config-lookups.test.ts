/**
 * Configs whose `paths` lead somewhere else than the config seems to say, as Next.js 16.5.1 builds
 * show: `${configDir}`, which neither bundler turns into a place that is there, a config package
 * installed twice whose nearer copy keeps the config to itself, and a config Next.js looks for a
 * second time, with Node's own lookup, to find where webpack starts its `paths`.
 */
import { mkdirSync, rmSync, symlinkSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import type { Project } from './helpers/project.ts'

import { createResolver } from '../src/resolve.ts'
import { createProject } from './helpers/project.ts'

const made: Project[] = []
afterEach(() => {
  for (const project of made) project.remove()
  made.length = 0
})

type Files = Record<string, object | string>

const CONFIG_DIR = '${configDir}'

/**
 * The directory of the repository the project is in, from the project.
 */
const REPOSITORY = '../..'

/**
 * A project on Next.js `version`, in `apps/web` of a repository, that holds `files`: an object as
 * its JSON, and a module as an empty text. It has a `tsconfig.json` only when `files` holds one.
 */
function projectWith(files: Files, version = '16.5.1'): Project {
  const project = createProject({}, 'apps/web')
  made.push(project)
  if (!('tsconfig.json' in files)) rmSync(path.join(project.dir, 'tsconfig.json'))
  project.write(
    Object.fromEntries(
      Object.entries(files).map(([name, value]) => [
        name,
        typeof value === 'string' ? value : JSON.stringify(value),
      ]),
    ),
  )
  project.install('next', { 'package.json': JSON.stringify({ name: 'next', version }) })
  return project
}

const pathsOf = (paths: Record<string, string[]>, more: object = {}): object => ({
  compilerOptions: { paths, ...more },
})

/**
 * What `specifier` leads to in a page of the project, and the configs with a problem.
 */
function read(project: Project, specifier: string): { files: string[]; problems: string[] } {
  const resolver = createResolver(project.dir, ['production'])
  const { files } = resolver.resolve(path.join(project.dir, 'app/page.tsx'), specifier, false)
  return {
    files: files
      .map((file) => path.relative(project.dir, file).split(path.sep).join('/'))
      .toSorted((a, b) => a.localeCompare(b)),
    problems: resolver.configProblems.map(({ text }) => text),
  }
}

const PACKAGE = 'node_modules/kit/index.js'
const empty = (names: readonly string[]): Files =>
  Object.fromEntries(names.map((name) => [name, '']))

describe('AC-nextjs-used-atoms-14: a config written with ${configDir}', () => {
  const OWN_KIT = pathsOf({ kit: [`${CONFIG_DIR}/own/kit`] })

  // The first file is the one the text names once replaced, which `next.config` can alias too.
  it.each<{ readonly configs: Files; readonly files: string[]; readonly next: string }>([
    {
      next: 'the package of the name',
      configs: { 'tsconfig.json': OWN_KIT },
      files: ['own/kit.ts', PACKAGE],
    },
    {
      next: 'the next target',
      configs: { 'tsconfig.json': pathsOf({ kit: [`${CONFIG_DIR}/own/kit`, './other/kit'] }) },
      files: ['own/kit.ts', 'other/kit.ts'],
    },
    {
      next: 'the target after it, when it is not the first',
      configs: {
        'tsconfig.json': pathsOf({ kit: ['./gone/kit', `${CONFIG_DIR}/own/kit`, './other/kit'] }),
      },
      files: ['own/kit.ts', 'other/kit.ts'],
    },
    {
      next: 'the file under baseUrl',
      configs: {
        'tsconfig.json': pathsOf({ kit: [`${CONFIG_DIR}/own/kit`] }, { baseUrl: './src' }),
      },
      files: ['own/kit.ts', 'src/kit.ts'],
    },
    {
      next: 'the package, for a pattern that is a star',
      configs: { 'tsconfig.json': pathsOf({ '*': [`${CONFIG_DIR}/own/*`] }) },
      files: ['own/kit.ts', PACKAGE],
    },
    {
      next: 'the package, from an extended config',
      configs: { 'tsconfig.json': { extends: './cfg/base.json' }, 'cfg/base.json': OWN_KIT },
      files: ['own/kit.ts', PACKAGE],
    },
    {
      next: 'the package, from a jsconfig.json',
      configs: { 'jsconfig.json': OWN_KIT },
      files: ['own/kit.ts', PACKAGE],
    },
    {
      next: 'the package, for a target that starts from such a baseUrl',
      configs: {
        'tsconfig.json': pathsOf({ kit: ['./kit'] }, { baseUrl: `${CONFIG_DIR}/own` }),
      },
      files: ['own/kit.ts', PACKAGE],
    },
    {
      // webpack takes the file under `baseUrl`, which TypeScript does write in, and not the first
      // target, which leads nowhere once it is.
      next: 'the next target under such a baseUrl',
      configs: {
        'tsconfig.json': pathsOf(
          { kit: [`${CONFIG_DIR}/own/kit`, './other/kit'] },
          { baseUrl: `${CONFIG_DIR}/src` },
        ),
      },
      files: ['own/kit.ts', 'src/other/kit.ts', PACKAGE],
    },
  ])('gives the file it names and $next', ({ configs, files }) => {
    const project = projectWith({ ...configs, ...empty(files) })
    expect(read(project, 'kit')).toEqual({
      files: files.toSorted((a, b) => a.localeCompare(b)),
      problems: [],
    })
  })

  it('gives the file it names alone when nothing else answers', () => {
    const project = projectWith({ 'tsconfig.json': OWN_KIT, 'own/kit.ts': '' })
    expect(read(project, 'kit').files).toEqual(['own/kit.ts'])
  })

  it('is what has a second file read: the first target alone is without it', () => {
    const files = ['own/kit.ts', 'other/kit.ts', PACKAGE]
    const config = pathsOf({ kit: ['./own/kit', './other/kit'] })
    const project = projectWith({ 'tsconfig.json': config, ...empty(files) })
    expect(read(project, 'kit').files).toEqual(['own/kit.ts'])
  })
})

const NEAR = 'node_modules/cfg'
const FAR = `${REPOSITORY}/node_modules/cfg`
const TO_K = pathsOf({ kit: ['./k'] })
const EXTENDING = { 'tsconfig.json': { extends: 'cfg/next' } }

/**
 * The file the `paths` of the copy further up lead to from that copy, where Turbopack starts them,
 * and from the project, where webpack does: Node does not go past the nearer copy.
 */
const FROM_BOTH = { files: [`${FAR}/k.js`, 'k.ts'], problems: [] }

describe('AC-nextjs-used-atoms-14: an extended package whose nearer copy has exports without the config', () => {
  const FURTHER_UP: Files = {
    [`${FAR}/package.json`]: { name: 'cfg' },
    [`${FAR}/next.json`]: TO_K,
    [`${FAR}/tsconfig.json`]: TO_K,
    [`${FAR}/k.js`]: '',
    'k.ts': '',
  }
  const nearer = (exports: unknown): Files => ({
    [`${NEAR}/package.json`]: { name: 'cfg', exports },
    [`${NEAR}/index.json`]: '{}',
    // A file of the copy that its exports do not offer.
    [`${NEAR}/next.json`]: pathsOf({ kit: ['./own'] }),
    [`${NEAR}/own.js`]: '',
  })

  it.each([
    { how: 'no entry for it', value: 'cfg/next', exports: { '.': './index.json' } },
    { how: 'no entry for its file name', value: 'cfg/next.json', exports: { '.': './index.json' } },
    // eslint-disable-next-line unicorn/no-null -- how exports leave an entry out
    { how: 'null for it', value: 'cfg/next', exports: { './*': './*.json', './next': null } },
    { how: 'a file that is not there', value: 'cfg/next', exports: { './next': './gone.json' } },
    { how: 'no entry for the package itself', value: 'cfg', exports: { './x': './index.json' } },
  ])('is read from the copy further up, with $how', ({ value, exports }) => {
    const project = projectWith({
      'tsconfig.json': { extends: value },
      ...nearer(exports),
      ...FURTHER_UP,
    })
    expect(read(project, 'kit')).toEqual(FROM_BOTH)
  })

  it('is read from the copy further up for a scoped package', () => {
    const files = Object.entries({ ...nearer({ '.': './index.json' }), ...FURTHER_UP }).map(
      ([name, value]) => [name.replace('node_modules/cfg', 'node_modules/@acme/cfg'), value],
    )
    const project = projectWith({
      'tsconfig.json': { extends: '@acme/cfg/next' },
      ...(Object.fromEntries(files) as Files),
    })
    const far = `${REPOSITORY}/node_modules/@acme/cfg/k.js`
    expect(read(project, 'kit')).toEqual({ files: [far, 'k.ts'], problems: [] })
  })

  it('is a problem when no copy gives it, where both bundlers stop', () => {
    const project = projectWith({ ...EXTENDING, ...nearer({ '.': './index.json' }), 'k.ts': '' })
    const { problems } = read(project, 'kit')
    expect(problems).toEqual([expect.stringContaining("extends 'cfg/next' names no config file")])
  })

  it('is read from the nearer copy when its exports have it', () => {
    const project = projectWith({
      ...EXTENDING,
      ...nearer({ './next': './next.json' }),
      ...FURTHER_UP,
    })
    expect(read(project, 'kit')).toEqual({ files: [`${NEAR}/own.js`], problems: [] })
  })
})

describe('AC-nextjs-used-atoms-14: an extended config that Node looks up differently than TypeScript', () => {
  const FROM_PACKAGE = `${NEAR}/k.js`
  const installed = (files: Files, manifest: object = {}): Files => ({
    [`${NEAR}/package.json`]: { name: 'cfg', ...manifest },
    [`${NEAR}/next.json`]: TO_K,
    [FROM_PACKAGE]: '',
    'k.ts': '',
    ...files,
  })

  it.each<{ readonly files: Files; readonly how: string; readonly manifest?: object }>([
    { how: 'a script of its name is beside it', files: { [`${NEAR}/next.js`]: '' } },
    {
      how: 'its exports give it under types alone',
      files: {},
      manifest: { exports: { './next': { types: './next.json' } } },
    },
    {
      how: 'its exports give Node a script',
      files: { [`${NEAR}/next.js`]: '' },
      manifest: { exports: { './next': { types: './next.json', default: './next.js' } } },
    },
  ])('has its paths start from the project too when $how', ({ files, manifest }) => {
    const project = projectWith({ ...EXTENDING, ...installed(files, manifest) })
    expect(read(project, 'kit')).toEqual({ files: ['k.ts', FROM_PACKAGE], problems: [] })
  })

  it('has its paths start from the project too when another config is between', () => {
    const project = projectWith({
      'tsconfig.json': { extends: './base/base.json' },
      'base/base.json': { extends: 'cfg/next' },
      'base/k.ts': '',
      ...installed({ [`${NEAR}/next.js`]: '' }),
    })
    expect(read(project, 'kit').files).toEqual(['k.ts', FROM_PACKAGE])
  })

  it('has its paths start from the config before it in a list, when that one sets paths', () => {
    const project = projectWith({
      'tsconfig.json': { extends: ['./base/base.json', 'cfg/next'] },
      'base/base.json': TO_K,
      'base/k.ts': '',
      ...installed({ [`${NEAR}/next.js`]: '' }),
    })
    expect(read(project, 'kit').files).toEqual(['base/k.ts', FROM_PACKAGE])
  })

  it('has its paths start from the config Node finds, when that one sets paths', () => {
    const project = projectWith({
      ...EXTENDING,
      ...installed(
        { [`${NEAR}/other/other.json`]: TO_K, [`${NEAR}/other/k.js`]: '' },
        { exports: { './next': { types: './next.json', default: './other/other.json' } } },
      ),
    })
    expect(read(project, 'kit').files).toEqual([FROM_PACKAGE, `${NEAR}/other/k.js`])
  })

  // The config Node finds sets `baseUrl`, so Next.js starts the `paths` from the project.
  it.each<{ readonly expected: readonly string[]; readonly files: Files; readonly how: string }>([
    {
      how: 'with paths of its own',
      files: { [`${NEAR}/o/o.json`]: pathsOf({ kit: ['./k'] }, { baseUrl: '.' }) },
      expected: ['k.ts', FROM_PACKAGE],
    },
    {
      how: 'alone, after a config that sets paths',
      files: {
        'tsconfig.json': { extends: ['./base/base.json', 'cfg/next'] },
        'base/base.json': TO_K,
        'base/k.ts': '',
        [`${NEAR}/next.json`]: {},
        [`${NEAR}/o/o.json`]: { compilerOptions: { baseUrl: '.' } },
      },
      expected: ['base/k.ts', 'k.ts'],
    },
  ])('has its paths start from the project when the config Node finds sets baseUrl $how', (row) => {
    const exports = { './next': { types: './next.json', default: './o/o.json' } }
    const project = projectWith({ ...EXTENDING, ...installed(row.files, { exports }) })
    expect(read(project, 'kit')).toEqual({ files: row.expected, problems: [] })
  })

  it.each<{ readonly how: string; readonly manifest?: object; readonly value: string }>([
    { how: 'it is the only file of its name', value: 'cfg/next' },
    {
      how: 'its exports name it',
      value: 'cfg/next',
      manifest: { exports: { './next': './next.json' } },
    },
    { how: 'the tsconfig field names it', value: 'cfg', manifest: { tsconfig: './next.json' } },
    {
      how: 'the exports of the package name it',
      value: 'cfg',
      manifest: { exports: './next.json' },
    },
  ])('has its paths start from it alone when $how', ({ value, manifest }) => {
    const project = projectWith({ 'tsconfig.json': { extends: value }, ...installed({}, manifest) })
    expect(read(project, 'kit')).toEqual({ files: [FROM_PACKAGE], problems: [] })
  })

  it('has its paths start from it alone for the tsconfig.json of a package with a script as main', () => {
    const files = { [`${NEAR}/tsconfig.json`]: TO_K, [`${NEAR}/index.js`]: '' }
    const project = projectWith({
      'tsconfig.json': { extends: 'cfg' },
      ...installed(files, { main: './index.js' }),
    })
    expect(read(project, 'kit').files).toEqual([FROM_PACKAGE])
  })

  it('has its paths start from it alone for the tsconfig.json of a directory with a script as index', () => {
    const inside = `${NEAR}/next`
    const project = projectWith({
      ...EXTENDING,
      [`${NEAR}/package.json`]: { name: 'cfg' },
      [`${inside}/tsconfig.json`]: TO_K,
      [`${inside}/index.js`]: '',
      [`${inside}/k.js`]: '',
      'k.ts': '',
    })
    expect(read(project, 'kit').files).toEqual([`${inside}/k.js`])
  })

  it('changes nothing for a list of configs that are paths, where the last one that sets paths wins', () => {
    const project = projectWith({
      'tsconfig.json': { extends: ['./base/base.json', './over/over.json'] },
      'base/base.json': TO_K,
      'over/over.json': TO_K,
      ...empty(['base/k.ts', 'over/k.ts', 'k.ts']),
    })
    expect(read(project, 'kit').files).toEqual(['over/k.ts'])
  })

  // A second place here would have the plugin read a file no bundler takes, and stop a right build.
  it('changes nothing for the paths of a config that extends it', () => {
    const project = projectWith({
      'tsconfig.json': { extends: './base/base.json' },
      'base/base.json': { extends: 'cfg/next', ...TO_K },
      'base/k.ts': '',
      ...installed({ [`${NEAR}/next.js`]: '' }),
    })
    expect(read(project, 'kit').files).toEqual(['base/k.ts'])
  })
})

/**
 * Links the workspace package `packages/cfg` as `name` into the `node_modules` of `from`, a
 * directory relative to the project.
 */
function linkPackage(project: Project, name: string, from: string): void {
  const at = path.join(project.dir, from, 'node_modules', name)
  mkdirSync(path.dirname(at), { recursive: true })
  symlinkSync(path.join(project.dir, REPOSITORY, 'packages/cfg'), at, 'dir')
}

describe('AC-nextjs-used-atoms-14: a config package of the workspace that extends another of its configs', () => {
  const SHARED = `${REPOSITORY}/packages/cfg`
  const workspace = (name: string, extended: string): Files => ({
    'tsconfig.json': { extends: `${name}/next` },
    [`${SHARED}/package.json`]: { name, exports: { './*': './*.json' } },
    [`${SHARED}/next.json`]: { extends: extended },
    [`${SHARED}/base.json`]: TO_K,
    [`${SHARED}/k.js`]: '',
    'k.ts': '',
  })

  // Node looks a package up through `node_modules` alone, so webpack does not find the second one.
  it.each(['cfg', '@acme/cfg'])(
    'has its paths start from the project too when %s names itself',
    (name) => {
      const project = projectWith(workspace(name, `${name}/base`))
      linkPackage(project, name, '.')
      expect(read(project, 'kit')).toEqual({ files: [`${SHARED}/k.js`, 'k.ts'], problems: [] })
    },
  )

  it('has its paths start from it alone when a node_modules above the package holds it', () => {
    const project = projectWith(workspace('cfg', 'cfg/base'))
    linkPackage(project, 'cfg', '.')
    linkPackage(project, 'cfg', REPOSITORY)
    expect(read(project, 'kit')).toEqual({ files: [`${SHARED}/k.js`], problems: [] })
  })

  it('has its paths start from it alone when it names the other config by its path', () => {
    const project = projectWith(workspace('cfg', './base.json'))
    linkPackage(project, 'cfg', '.')
    expect(read(project, 'kit')).toEqual({ files: [`${SHARED}/k.js`], problems: [] })
  })
})

describe('AC-nextjs-used-atoms-14: an extended package whose exports name a script beside the config', () => {
  const beside: Files = {
    ...EXTENDING,
    [`${NEAR}/package.json`]: { name: 'cfg', exports: { './next': './next.js' } },
    [`${NEAR}/next.json`]: TO_K,
    [`${NEAR}/next.js`]: 'module.exports = {}\n',
    [`${NEAR}/k.js`]: '',
    'k.ts': '',
  }

  it.each<{ readonly copies: string; readonly further: Files }>([
    { copies: 'installed once', further: {} },
    {
      copies: 'installed again further up',
      further: {
        [`${FAR}/package.json`]: { name: 'cfg' },
        [`${FAR}/next.json`]: TO_K,
        [`${FAR}/k.js`]: '',
      },
    },
  ])('is read from the config beside it, $copies', ({ further }) => {
    const project = projectWith({ ...beside, ...further })
    expect(read(project, 'kit')).toEqual({ files: ['k.ts', `${NEAR}/k.js`], problems: [] })
  })
})
