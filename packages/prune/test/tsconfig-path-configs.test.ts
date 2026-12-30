/**
 * `typescript.tsconfigPath` beside the other configs an import could follow: the ones of workspace
 * packages and of directories of the app, and the ones the named config extends. When the named
 * config is there, both of Next.js's bundlers use it for every file, whatever it is called. When it
 * is not, Turbopack stops, and webpack uses the app's `jsconfig.json` alone.
 */
import { rmSync, symlinkSync } from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Project } from './helpers/project.ts'

import { HANDOFF_VARIABLE } from '../src/handoff.ts'
import { withNave } from '../src/index.ts'
import { emptyInputs } from '../src/resolution-inputs.ts'
import { createResolver } from '../src/resolve.ts'
import { writeBuildOutput } from './helpers/build-output.ts'
import { runAndRead } from './helpers/graph-fixture.ts'
import { listen, NOTHING, runCheck } from './helpers/hook-run.ts'
import { makeProject, registerIsolation } from './helpers/plugin-fixtures.ts'
import { runAtomic } from './helpers/plugin-run.ts'
import { asConfig } from './helpers/wrapper-config.ts'

registerIsolation()

/**
 * The text of a config whose `@/*` alias names `target`.
 */
const aliasTo = (target: string, more: object = {}): string =>
  JSON.stringify({ compilerOptions: { paths: { '@/*': [target] } }, ...more })

const extending = (value: string): string => JSON.stringify({ extends: value })

const NAMED = 'config/tsconfig.build.json'
const UI = '../../packages/ui'
const MODULES = { 'a/card.js': '', 'b/card.js': '', [`${UI}/src/card.js`]: '' }

/**
 * An app at `apps/web` with a card in `a/`, one in `b/` and one in a workspace package, and no
 * config but the ones in `files`.
 */
function appWith(files: Record<string, string>): Project {
  const project = makeProject({ ...MODULES, ...files }, 'apps/web')
  if (files['tsconfig.json'] === undefined) rmSync(path.join(project.dir, 'tsconfig.json'))
  return project
}

const relativeTo = (project: Project, files: Iterable<string>): string[] =>
  [...files]
    .map((file) => path.relative(project.dir, file))
    .toSorted((one, other) => one.localeCompare(other))

/**
 * The files `@/card` reaches from the module `from`, for an app whose `next.config` names
 * `tsconfigPath`, and the config files that depends on.
 */
function followed(
  project: Project,
  from: string,
  tsconfigPath = NAMED,
): { readonly configs: string[]; readonly files: string[] } {
  const inputs = emptyInputs()
  const resolver = createResolver(project.dir, ['production'], inputs, { tsconfigPath })
  const { files } = resolver.resolve(path.join(project.dir, from), '@/card', false)
  const configs = inputs.files.values().filter((file) => /config[^/]*\.json$/u.test(file))
  return { files: relativeTo(project, files), configs: relativeTo(project, configs) }
}

/**
 * The problems with the config of the app, each as `file: text`.
 */
function problemsOf(project: Project, tsconfigPath = NAMED): string[] {
  const { configProblems } = createResolver(project.dir, ['production'], emptyInputs(), {
    tsconfigPath,
  })
  return configProblems.map(({ file, text }) => `${file}: ${text}`)
}

describe('an app whose next.config names a config that is there', () => {
  it.each([NAMED, 'jsconfig.json', 'config/jsconfig.json'])(
    'follows it from every file when it is %s, and no config nearer to the file',
    (named) => {
      const target = path.relative(path.dirname(named), 'a/*')
      const project = appWith({
        [named]: aliasTo(target.startsWith('.') ? target : `./${target}`),
        'tsconfig.json': aliasTo('./b/*'),
        'lib/jsconfig.json': aliasTo('../b/*'),
        [`${UI}/tsconfig.json`]: aliasTo('./src/*'),
      })
      const expected = { files: ['a/card.js'], configs: [named] }
      for (const from of ['app/page.jsx', 'lib/index.js', `${UI}/index.js`]) {
        expect(followed(project, from, named), from).toEqual(expected)
      }
    },
  )

  it.each([
    [NAMED, 'config/base.json', '../a/*'],
    ['config/jsconfig.json', 'config/base.json', '../a/*'],
    ['jsconfig.json', 'base.json', './a/*'],
  ])('follows what it extends when it is %s', (named, base, target) => {
    const project = appWith({
      [named]: extending('./base.json'),
      [base]: aliasTo(target),
      [`${UI}/tsconfig.json`]: aliasTo('./src/*'),
    })
    expect(followed(project, `${UI}/index.js`, named).files).toEqual(['a/card.js'])
  })

  it('follows it from a stylesheet of a workspace package', async () => {
    const sheet = '.card { color: red }\n'
    const project = appWith({
      [NAMED]: aliasTo('../a/*'),
      'app/page.jsx': `import '../${UI}/ui.css'\n\nexport default function Page() {\n  return null\n}\n`,
      'a/card.css': sheet,
      [`${UI}/jsconfig.json`]: aliasTo('./src/*'),
      [`${UI}/ui.css`]: "@import '@/card.css';\n",
      [`${UI}/src/card.css`]: sheet,
    })
    const { record } = await runAndRead(project, { tsconfigPath: NAMED })
    expect(record.stylesheets).toContain('a/card.css')
    expect(record.stylesheets).not.toContain(`${UI}/src/card.css`)
  })

  it.each([
    ['is not JSON', { [NAMED]: '{ "compilerOptions": ' }, NAMED, 'it could not be read as JSON'],
    [
      'extends a file that is not there',
      { [NAMED]: extending('./gone.json') },
      NAMED,
      "extends './gone.json' names no config file it can read",
    ],
    [
      'extends a package that is not installed',
      { [NAMED]: extending('gone') },
      NAMED,
      "extends 'gone' names no config file it can read",
    ],
    [
      'extends a file that is not JSON',
      { [NAMED]: extending('./base.json'), 'config/base.json': '{ "compilerOptions": ' },
      'config/base.json',
      'it could not be read as JSON',
    ],
  ])('has a problem when it %s', (_what, files, file, reason) => {
    const project = appWith({ ...files, 'jsconfig.json': aliasTo('./a/*') })
    expect(problemsOf(project)).toEqual([expect.stringContaining(reason)])
    expect(problemsOf(project)[0]!.startsWith(`${file}: `)).toBe(true)
  })

  it('has a problem when it is a jsconfig.json that extends a file that is not there', () => {
    const project = appWith({ 'jsconfig.json': extending('./gone.json') })
    expect(problemsOf(project, 'jsconfig.json')).toEqual([
      expect.stringContaining("extends './gone.json' names no config file it can read"),
    ])
    // Webpack reads it by itself when next.config names nothing.
    expect(createResolver(project.dir, ['production']).configProblems).toEqual([])
  })
})

describe('an app whose next.config names a config that is not there', () => {
  it('follows its jsconfig.json alone from every file, as webpack does', () => {
    const project = appWith({
      'tsconfig.json': aliasTo('./b/*'),
      'jsconfig.json': aliasTo('./a/*'),
      'lib/jsconfig.json': aliasTo('../b/*'),
      [`${UI}/tsconfig.json`]: aliasTo('./src/*'),
    })
    const expected = { files: ['a/card.js'], configs: [NAMED, 'jsconfig.json'] }
    for (const from of ['app/page.jsx', 'lib/index.js', `${UI}/index.js`]) {
      expect(followed(project, from), from).toEqual(expected)
    }
  })

  it('follows no tsconfig.json when it has no jsconfig.json', () => {
    const project = appWith({
      'tsconfig.json': aliasTo('./b/*'),
      '../../tsconfig.json': aliasTo('./apps/web/b/*'),
      [`${UI}/tsconfig.json`]: aliasTo('./src/*'),
    })
    const expected = { files: [], configs: [NAMED, 'jsconfig.json'] }
    for (const from of ['app/page.jsx', `${UI}/index.js`]) {
      expect(followed(project, from), from).toEqual(expected)
    }
  })

  it('does not follow what its jsconfig.json extends', () => {
    const project = appWith({
      'jsconfig.json': extending('./base.json'),
      'base.json': aliasTo('./a/*'),
    })
    expect(followed(project, 'app/page.jsx').files).toEqual([])
  })

  it.each([
    ['a file', './base.json'],
    ['a package', 'cfg'],
  ])('has %s its jsconfig.json extends neither recorded nor watched', (_what, extended) => {
    const project = appWith({
      'jsconfig.json': extending(extended),
      'base.json': aliasTo('./a/*'),
      'node_modules/cfg/package.json': JSON.stringify({ name: 'cfg' }),
      'node_modules/cfg/tsconfig.json': aliasTo('../../a/*'),
    })
    const inputs = emptyInputs()
    createResolver(project.dir, ['production'], inputs, { tsconfigPath: NAMED })
    // Creating the one, or editing the other, changes where an import leads.
    expect(relativeTo(project, inputs.files)).toEqual([NAMED, 'jsconfig.json'])
    expect([...inputs.configManifests, ...inputs.links]).toEqual([])
  })

  it('has the path not recorded when it is a directory', () => {
    const project = appWith({ 'jsconfig.json': aliasTo('./a/*'), 'config/base.json': '{}' })
    const inputs = emptyInputs()
    createResolver(project.dir, ['production'], inputs, { tsconfigPath: 'config' })
    expect(relativeTo(project, inputs.files)).not.toContain('config')
  })

  it('has no problem with an extends of its jsconfig.json that names no file', () => {
    const project = appWith({ 'jsconfig.json': extending('./gone.json') })
    expect(problemsOf(project)).toEqual([])
  })
})

const moduleOf = (atom: string): string =>
  `import { cx } from '@navecss/core/cx'\n\nexport const value = cx('${atom}')\n`

const PAGE =
  "import { value } from '@/card'\n\nexport default function Page() {\n  return <div className={value} />\n}\n"

const STORE = 'node_modules/.pnpm'

/**
 * Puts a link to version `version` of the package `cfg` at `node_modules/cfg`, as pnpm does.
 */
function installConfigPackage(project: Project, version: string): void {
  const link = path.join(project.dir, 'node_modules/cfg')
  rmSync(link, { force: true })
  symlinkSync(path.join(project.dir, `${STORE}/cfg@${version}/node_modules/cfg`), link, 'dir')
}

/**
 * Version `version` of the package `cfg`, whose config sends `@/*` to `target`.
 */
function versionFiles(version: string, target: string): Record<string, string> {
  const directory = `${STORE}/cfg@${version}/node_modules/cfg`
  return {
    [`${directory}/package.json`]: JSON.stringify({ name: 'cfg', version }),
    [`${directory}/tsconfig.json`]: aliasTo(`../../../../../${target}/*`),
    [`${directory}/other.json`]: aliasTo('../../../../../b/*'),
  }
}

/**
 * An app whose `next.config` names a config that extends the package `cfg`, in version 1.0.0, which
 * sends `@/*` to `a/`. Version 2.0.0, and the file `other.json` of each, send it to `b/`.
 */
function appExtendingPackage(): Project {
  const project = makeProject({
    [NAMED]: extending('cfg'),
    'a/card.ts': moduleOf('flex'),
    'b/card.ts': moduleOf('grid'),
    'app/page.tsx': PAGE,
    ...versionFiles('1.0.0', 'a'),
    ...versionFiles('2.0.0', 'b'),
  })
  installConfigPackage(project, '1.0.0')
  return project
}

const MANIFEST = `${STORE}/cfg@1.0.0/node_modules/cfg/package.json`

/**
 * Each change that moves where the imports of the app `appExtendingPackage` makes lead.
 */
const CHANGES: readonly (readonly [string, (project: Project) => void])[] = [
  ['the package it extends is upgraded', (project) => installConfigPackage(project, '2.0.0')],
  [
    'the package.json of the package it extends names another file',
    (project) => {
      project.write({
        [MANIFEST]: JSON.stringify({
          name: 'cfg',
          version: '1.0.0',
          tsconfig: 'other.json',
          main: 'other.json',
        }),
      })
    },
  ],
  [
    'the config in the package it extends is edited',
    (project) => {
      project.write({
        [`${path.dirname(MANIFEST)}/tsconfig.json`]: aliasTo('../../../../../b/*'),
      })
    },
  ],
  ['it extends nothing any more', (project) => project.write({ [NAMED]: aliasTo('../b/*') })],
]

describe('a change to what the config next.config names extends', () => {
  it.each(CHANGES)('stops the check of a build made before it when %s', async (_what, change) => {
    const project = appExtendingPackage()
    listen()
    const result = await runAtomic(project, [], { options: {}, tsconfigPath: NAMED })
    writeBuildOutput(project, result.css)
    expect(await runCheck(project)).toEqual(NOTHING)

    change(project)

    const { error, errors } = await runCheck(project)
    expect(error).toBeInstanceOf(Error)
    expect(errors[0]).toContain('changed after @navecss/prune/postcss read it')
  })
})

/**
 * The version of the cache in the config the `webpack` function of `withNave()` returns.
 */
function cacheVersionOf(project: Project, tsconfigPath: string): string {
  const config = { cache: { type: 'filesystem', version: 'v' }, plugins: [] }
  const { webpack } = asConfig(withNave({ typescript: { tsconfigPath } }))
  const resolved = webpack?.(config, { dir: project.dir, dev: false, webpack: {} })
  return (resolved as typeof config).cache.version
}

describe("webpack's saved cache", () => {
  beforeEach(() => {
    vi.stubEnv(HANDOFF_VARIABLE, '')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it.each(CHANGES)('is dropped when %s', (_what, change) => {
    const project = appExtendingPackage()
    const before = cacheVersionOf(project, NAMED)
    expect(cacheVersionOf(project, NAMED)).toBe(before)

    change(project)

    expect(cacheVersionOf(project, NAMED)).not.toBe(before)
  })
})
