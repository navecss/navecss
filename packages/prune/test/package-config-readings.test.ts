/**
 * A config in a workspace package, or in a directory of the app, that Turbopack and webpack would
 * read differently. In an app without a `tsconfig.json`, only Turbopack opens it, so it is read as
 * Turbopack reads it, and the app's `jsconfig.json` as webpack does. With a `tsconfig.json`, or the
 * config `typescript.tsconfigPath` names, neither opens it, and both read the app's.
 */
import { mkdirSync, rmSync, symlinkSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Project } from './helpers/project.ts'

import { emptyInputs } from '../src/resolution-inputs.ts'
import { createResolver } from '../src/resolve.ts'
import { writeBuildOutput } from './helpers/build-output.ts'
import { moduleSource, runAndRead } from './helpers/graph-fixture.ts'
import { listen, NOTHING, runCheck } from './helpers/hook-run.ts'
import { makeProject, registerIsolation } from './helpers/plugin-fixtures.ts'
import { runAtomic } from './helpers/plugin-run.ts'
import { recordOf } from './helpers/project.ts'

registerIsolation()

const UI = '../../packages/ui'
const NAMED = 'tsconfig.build.json'

const pathsTo = (paths: Record<string, string[]>, more: object = {}): string =>
  JSON.stringify({ compilerOptions: { paths }, ...more })

const extending = (value: string[] | string): string => JSON.stringify({ extends: value })

/**
 * The places `kit` can lead to from the workspace package.
 */
const KIT = {
  app: 'kit.js',
  own: `${UI}/own/kit.js`,
  linked: `${UI}/shared/own/kit.js`,
  installed: `${UI}/node_modules/kit/index.js`,
}

const APP_CONFIG = pathsTo({ kit: ['./kit.js'] })
const OWN_CONFIG = pathsTo({ kit: ['./own/kit.js'] })

/**
 * An app at `apps/web` whose workspace package imports `kit`, with a module at each place it can
 * lead to, and no config but the ones in `files`. `links` holds symbolic links to make, each with
 * what it links to.
 */
function appWith(files: Record<string, string>, links: Record<string, string> = {}): Project {
  const modules = Object.fromEntries(Object.values(KIT).map((file) => [file, '']))
  const project = makeProject(
    { ...modules, [`${UI}/index.js`]: "import 'kit'\n", ...files },
    'apps/web',
  )
  if (files['tsconfig.json'] === undefined) rmSync(path.join(project.dir, 'tsconfig.json'))
  for (const [at, target] of Object.entries(links)) {
    const link = path.join(project.dir, at)
    mkdirSync(path.dirname(link), { recursive: true })
    symlinkSync(target, link)
  }
  return project
}

/**
 * The files `kit` reaches from the module `from`, relative to the app and sorted.
 */
function kitFrom(project: Project, from: string, tsconfigPath?: string): string[] {
  const resolver = createResolver(project.dir, ['production'], emptyInputs(), { tsconfigPath })
  return resolver
    .resolve(path.join(project.dir, from), 'kit', false)
    .files.map((file) => path.relative(project.dir, file))
    .toSorted((a, b) => a.localeCompare(b))
}

const sorted = (...files: string[]): string[] => files.toSorted((a, b) => a.localeCompare(b))

interface Row {
  readonly what: string
  readonly files: Readonly<Record<string, string>>
  readonly links?: Record<string, string>
  /**
   * The file Turbopack takes for `kit` in the package.
   */
  readonly taken: string
}

/**
 * Configs of the package, by the name of their file in it, that the two would read differently.
 */
const ROWS: readonly Row[] = [
  {
    what: 'extends a list, which Turbopack passes over',
    files: { 'tsconfig.json': extending(['./base.json']), 'base.json': OWN_CONFIG },
    taken: KIT.installed,
  },
  {
    what: 'extends a list in which one file is missing',
    files: { 'tsconfig.json': extending(['./base.json', './gone.json']), 'base.json': OWN_CONFIG },
    taken: KIT.installed,
  },
  {
    what: 'sets paths beside the ones it inherits, which Turbopack adds together',
    files: {
      'tsconfig.json': pathsTo({ '@own/*': ['./own/*'] }, { extends: './base.json' }),
      'base.json': OWN_CONFIG,
    },
    taken: KIT.own,
  },
  {
    what: 'sets paths to null over the ones it inherits, which Turbopack keeps',
    files: {
      'tsconfig.json': '{ "extends": "./base.json", "compilerOptions": { "paths": null } }',
      'base.json': OWN_CONFIG,
    },
    taken: KIT.own,
  },
  {
    what: 'sets a baseUrl over a package, which Turbopack tries first',
    files: { 'tsconfig.json': JSON.stringify({ compilerOptions: { baseUrl: './own' } }) },
    taken: KIT.own,
  },
  {
    what: 'extends a symbolic link, which Turbopack reads from the place it links to',
    files: { 'tsconfig.json': extending('./base.json'), 'shared/next.json': OWN_CONFIG },
    links: { 'base.json': 'shared/next.json' },
    taken: KIT.linked,
  },
]

const inPackage = (entries: Readonly<Record<string, string>> = {}): Record<string, string> =>
  Object.fromEntries(Object.entries(entries).map(([name, value]) => [`${UI}/${name}`, value]))

describe('a config of a workspace package, in an app without a tsconfig.json', () => {
  it.each(ROWS)(
    'leads to the file Turbopack takes, beside the one webpack takes by the app config, when it $what',
    ({ files, links, taken }) => {
      const project = appWith(
        { 'jsconfig.json': APP_CONFIG, ...inPackage(files) },
        links && Object.fromEntries(Object.entries(links).map(([at, to]) => [`${UI}/${at}`, to])),
      )
      expect(kitFrom(project, `${UI}/index.js`)).toEqual(sorted(KIT.app, taken))
    },
  )

  it('leads to the installed package Turbopack takes when no directory above the file has one', () => {
    const project = appWith({ 'jsconfig.json': APP_CONFIG })
    expect(kitFrom(project, `${UI}/index.js`)).toEqual(sorted(KIT.app, KIT.installed))
  })

  it('leads to the package webpack takes over the baseUrl of the app', () => {
    const project = appWith({
      'jsconfig.json': JSON.stringify({ compilerOptions: { baseUrl: './src' } }),
      'src/kit.js': '',
      [`${UI}/tsconfig.json`]: OWN_CONFIG,
    })
    expect(kitFrom(project, `${UI}/index.js`)).toEqual(sorted(KIT.installed, KIT.own))
  })

  it('leads to the package webpack takes over that baseUrl when tsconfigPath names no file', () => {
    const project = appWith({
      'jsconfig.json': JSON.stringify({ compilerOptions: { baseUrl: './src' } }),
      'src/kit.js': '',
    })
    expect(kitFrom(project, `${UI}/index.js`, 'gone.json')).toEqual([KIT.installed])
  })

  it('has a call in a file no bundler takes left alone', async () => {
    const project = appWith({
      'jsconfig.json': APP_CONFIG,
      'app/page.jsx': `import '../${UI}/index.js'\n\nexport default function Page() {\n  return null\n}\n`,
      [KIT.app]: moduleSource('kit.js', ['flex']),
      [KIT.installed]: moduleSource('kit.js', ['block']),
      [KIT.own]: "import { cx } from '@navecss/core/cx'\n\nexport const look = (x) => cx(x)\n",
      [`${UI}/tsconfig.json`]: extending(['./base.json']),
      [`${UI}/base.json`]: OWN_CONFIG,
    })
    const { atoms, record } = await runAndRead(project)
    expect(atoms).toEqual(['block', 'flex'])
    expect(record.problems).toEqual([])
  })

  it.each([
    ['is not JSON', { 'tsconfig.json': '{ "compilerOptions": ' }],
    [
      'extends a file that is not there',
      { 'tsconfig.json': pathsTo({ kit: ['./own/kit.js'] }, { extends: './gone.json' }) },
    ],
    [
      'extends a file that is not JSON',
      { 'tsconfig.json': extending('./base.json'), 'base.json': '{ "compilerOptions": ' },
    ],
  ])('stops no webpack build, which never opens it, when it %s', (_what, files) => {
    const project = appWith({ 'jsconfig.json': APP_CONFIG, ...inPackage(files) })
    expect(kitFrom(project, `${UI}/index.js`)).toContain(KIT.app)
    expect(createResolver(project.dir, ['production']).configProblems).toEqual([])
  })
})

describe('a config of the app that both bundlers read for a workspace package', () => {
  it.each([
    ['tsconfig.json', undefined],
    [NAMED, NAMED],
  ])('leads to the file each takes when it is %s', (name, tsconfigPath) => {
    const own = { [`${UI}/tsconfig.json`]: OWN_CONFIG }
    const list = appWith({ [name]: extending(['./base.json']), 'base.json': APP_CONFIG, ...own })
    expect(kitFrom(list, `${UI}/index.js`, tsconfigPath)).toEqual(sorted(KIT.app, KIT.installed))

    const merged = appWith({
      [name]: pathsTo({ '@own/*': ['./own/*'] }, { extends: './base.json' }),
      'base.json': APP_CONFIG,
      ...own,
    })
    expect(kitFrom(merged, `${UI}/index.js`, tsconfigPath)).toEqual(sorted(KIT.app, KIT.installed))
  })

  it.each([
    ['tsconfig.json', undefined],
    [NAMED, NAMED],
  ])(
    'is no problem when it is %s and only one of them cannot read what it extends',
    (name, tsconfigPath) => {
      const problemsOf = (project: Project): unknown =>
        createResolver(project.dir, ['production'], emptyInputs(), { tsconfigPath }).configProblems
      // Turbopack passes over the list, and webpack stops on it.
      const list = appWith({ [name]: extending(['./gone.json']) })
      expect(problemsOf(list)).toEqual([])
      expect(kitFrom(list, `${UI}/index.js`, tsconfigPath)).toEqual([KIT.installed])

      // Webpack reads `more.json` beside the link, and Turbopack finds none beside the file.
      const linked = appWith(
        {
          [name]: extending('./base.json'),
          'shared/next.json': extending('./more.json'),
          'more.json': APP_CONFIG,
        },
        { 'base.json': 'shared/next.json' },
      )
      expect(problemsOf(linked)).toEqual([])
      expect(kitFrom(linked, `${UI}/index.js`, tsconfigPath)).toEqual([KIT.app])
    },
  )
})

describe('a config at the top of a monorepo that sends a package to its source', () => {
  const SOURCE = `${UI}/src/index.js`
  const BUILT = `${UI}/dist/index.cjs`

  it.each([
    { version: '16.5.1', read: 'the source only', files: [SOURCE] },
    { version: '16.2.12', read: 'the source only', files: [SOURCE] },
    { version: '16.2.11', read: 'its built file too, which webpack takes', files: [BUILT, SOURCE] },
    { version: undefined, read: 'both when no next is found', files: [BUILT, SOURCE] },
  ])('has $read, in Next.js $version', ({ version, files }) => {
    const project = appWith(
      {
        'tsconfig.json': extending('../../tsconfig.base.json'),
        '../../tsconfig.base.json': pathsTo({ '@acme/ui': ['./packages/ui/src/index.js'] }),
        [`${UI}/package.json`]: JSON.stringify({
          name: '@acme/ui',
          exports: { '.': './dist/index.cjs' },
        }),
        [SOURCE]: '',
        [BUILT]: '',
        ...(version !== undefined && {
          'node_modules/next/package.json': JSON.stringify({ name: 'next', version }),
        }),
      },
      { 'node_modules/@acme/ui': '../../../../packages/ui' },
    )
    const resolver = createResolver(project.dir, ['production'])
    const found = resolver.resolve(path.join(project.dir, 'app/page.jsx'), '@acme/ui', false).files
    expect(sorted(...found.map((file) => path.relative(project.dir, file)))).toEqual(files)
  })
})

const moduleOf = (atom: string): string =>
  `import { cx } from '@navecss/core/cx'\n\nexport const value = cx('${atom}')\n`

/**
 * An app whose page uses a workspace package that imports `kit`, which has `flex` in the app's own
 * directory, `grid` in the package's and `block` in the installed package.
 */
function appUsingPackage(
  files: Record<string, string>,
  links: Record<string, string> = {},
): Project {
  return appWith(
    {
      'app/page.jsx': [
        `import { value } from '../${UI}/index.js'`,
        'export default function Page() {',
        '  return <div className={value} />',
        '}',
      ].join('\n'),
      [`${UI}/index.js`]: "export { value } from 'kit'\n",
      [KIT.app]: moduleOf('flex'),
      [KIT.own]: moduleOf('grid'),
      [KIT.linked]: moduleOf('grid'),
      [KIT.installed]: moduleOf('block'),
      ...files,
    },
    links,
  )
}

interface Edit {
  readonly what: string
  readonly files: Record<string, string>
  readonly links?: Record<string, string>
  readonly tsconfigPath?: string
  readonly edited: Record<string, string>
  /**
   * What the check names as changed.
   */
  readonly named: string
  readonly atoms: { readonly after: readonly string[]; readonly before: readonly string[] }
}

const CFG = 'node_modules/cfg'
const TO_NOTHING = pathsTo({})

const EDITS: readonly Edit[] = [
  {
    what: 'a config only Turbopack reaches, from the config of the package',
    files: {
      'jsconfig.json': APP_CONFIG,
      [`${UI}/tsconfig.json`]: extending('./base.json'),
      [`${UI}/base.json`]: TO_NOTHING,
    },
    edited: { [`${UI}/base.json`]: OWN_CONFIG },
    named: 'packages/ui/base.json',
    atoms: { before: ['block', 'flex'], after: ['flex', 'grid'] },
  },
  {
    what: 'a config only Turbopack reaches, from the jsconfig.json of the app',
    files: { 'jsconfig.json': extending('./base.json'), 'base.json': TO_NOTHING },
    edited: { 'base.json': APP_CONFIG },
    named: 'base.json',
    // The package has no config, so nothing the app's extends moves its import.
    atoms: { before: ['block'], after: ['block'] },
  },
  ...[undefined, NAMED].flatMap((tsconfigPath): Edit[] => {
    const name = tsconfigPath ?? 'tsconfig.json'
    const named = tsconfigPath === undefined ? {} : { tsconfigPath }
    return [
      {
        ...named,
        what: `a config only webpack reaches, from a list in ${name}`,
        files: { [name]: extending(['./base.json']), 'base.json': TO_NOTHING },
        edited: { 'base.json': APP_CONFIG },
        named: 'base.json',
        atoms: { before: ['block'], after: ['block', 'flex'] },
      },
      {
        ...named,
        what: `a config only Turbopack reaches, through a symbolic link ${name} extends`,
        files: {
          [name]: extending('./base.json'),
          'shared/next.json': extending('./more.json'),
          'more.json': TO_NOTHING,
          'shared/more.json': TO_NOTHING,
        },
        links: { 'base.json': 'shared/next.json' },
        edited: { 'shared/more.json': pathsTo({ kit: ['../kit.js'] }) },
        named: 'shared/more.json',
        atoms: { before: ['block'], after: ['block', 'flex'] },
      },
    ]
  }),
]

describe('an edit after a build to a config only one bundler follows', () => {
  it.each(EDITS)(
    'stops the check of that build, for $what',
    async ({ files, links, tsconfigPath, edited, named, atoms }) => {
      const project = appUsingPackage(files, links)
      const run = async (): Promise<readonly string[]> => {
        const result = await runAtomic(project, [], {
          options: {},
          ...(tsconfigPath !== undefined && { tsconfigPath }),
        })
        writeBuildOutput(project, result.css)
        return recordOf(project).atoms
      }
      listen()
      expect(await run()).toEqual(atoms.before)
      expect(await runCheck(project)).toEqual(NOTHING)

      project.write(edited)

      const { error, errors } = await runCheck(project)
      expect(error).toBeInstanceOf(Error)
      expect(errors[0]).toContain(`${named} changed after`)
      expect(await run()).toEqual(atoms.after)
    },
  )
})

/**
 * What the read of a project's configs depends on, relative to the app: where packages were looked
 * for, and the `package.json` files that say which config a package gives.
 */
function packagesNoted(
  project: Project,
  tsconfigPath?: string,
): { readonly links: string[]; readonly manifests: string[] } {
  const inputs = emptyInputs()
  const resolver = createResolver(project.dir, ['production'], inputs, { tsconfigPath })
  resolver.resolve(path.join(project.dir, UI, 'index.js'), './own/kit.js', false)
  const relative = (files: Iterable<string>): string[] =>
    [...files].map((file) => path.relative(project.dir, file))
  return { links: relative(inputs.links), manifests: relative(inputs.configManifests) }
}

describe('a package that a config extends through a symbolic link', () => {
  const manifest = JSON.stringify({ name: 'cfg' })

  it.each([
    ['tsconfig.json', undefined],
    [NAMED, NAMED],
  ])(
    'is watched where each bundler looks for it, from %s: beside the link and beside the file',
    (name, tsconfigPath) => {
      const project = appWith(
        {
          [name]: extending('./base.json'),
          'shared/next.json': extending('cfg'),
          [`${CFG}/package.json`]: manifest,
          [`${CFG}/tsconfig.json`]: TO_NOTHING,
          [`shared/${CFG}/package.json`]: manifest,
          [`shared/${CFG}/tsconfig.json`]: TO_NOTHING,
        },
        { 'base.json': 'shared/next.json' },
      )
      const { links, manifests } = packagesNoted(project, tsconfigPath)
      expect(links).toEqual(expect.arrayContaining([CFG, `shared/${CFG}`]))
      expect(manifests).toEqual(
        expect.arrayContaining([`${CFG}/package.json`, `shared/${CFG}/package.json`]),
      )
    },
  )

  it('is watched where Turbopack looks for it, from the config of a workspace package', () => {
    const project = appWith(
      {
        'jsconfig.json': APP_CONFIG,
        [`${UI}/tsconfig.json`]: extending('./base.json'),
        [`${UI}/shared/next.json`]: extending('cfg'),
        [`${UI}/shared/${CFG}/package.json`]: manifest,
        [`${UI}/shared/${CFG}/tsconfig.json`]: TO_NOTHING,
      },
      { [`${UI}/base.json`]: 'shared/next.json' },
    )
    const { links, manifests } = packagesNoted(project)
    expect(links).toContain(`${UI}/shared/${CFG}`)
    expect(manifests).toContain(`${UI}/shared/${CFG}/package.json`)
  })

  it.each([
    ['only a tsconfig.json', 'tsconfig.json', undefined, {}],
    ['only a tsconfig.json', NAMED, NAMED, {}],
    ['a main that is not there', 'tsconfig.json', undefined, { main: './gone.json' }],
  ])(
    'is the one further up with a main, for Turbopack, when the nearest has %s, from %s',
    (_what, name, tsconfigPath, nearest) => {
      const project = appWith(
        {
          [name]: extending('./base.json'),
          'shared/next.json': extending('cfg'),
          [`shared/${CFG}/package.json`]: JSON.stringify({ name: 'cfg', ...nearest }),
          [`shared/${CFG}/tsconfig.json`]: TO_NOTHING,
          [`${CFG}/package.json`]: JSON.stringify({ name: 'cfg', main: './m.json' }),
          [`${CFG}/m.json`]: pathsTo({ kit: ['../../kit.js'] }),
          [`${CFG}/tsconfig.json`]: TO_NOTHING,
        },
        { 'base.json': 'shared/next.json' },
      )
      expect(kitFrom(project, `${UI}/index.js`, tsconfigPath)).toContain(KIT.app)
    },
  )

  it('gives Turbopack its index.json before its tsconfig.json', () => {
    const project = appWith({
      'tsconfig.json': extending('cfg'),
      [`${CFG}/package.json`]: manifest,
      [`${CFG}/index.json`]: pathsTo({ kit: ['../../kit.js'] }),
      [`${CFG}/tsconfig.json`]: TO_NOTHING,
    })
    expect(kitFrom(project, `${UI}/index.js`)).toEqual(sorted(KIT.app, KIT.installed))
  })

  it('gives Turbopack its tsconfig.json when its tsconfig field names another file', () => {
    const project = appWith({
      'tsconfig.json': extending('cfg'),
      [`${CFG}/package.json`]: JSON.stringify({ name: 'cfg', tsconfig: './strict.json' }),
      [`${CFG}/strict.json`]: TO_NOTHING,
      [`${CFG}/tsconfig.json`]: pathsTo({ kit: ['../../kit.js'] }),
    })
    expect(kitFrom(project, `${UI}/index.js`)).toEqual(sorted(KIT.app, KIT.installed))
  })

  it('is watched in each place up to the one a bundler takes', () => {
    const project = appWith({
      'tsconfig.json': extending('./deep/base.json'),
      'deep/base.json': extending('cfg'),
      [`deep/${CFG}/package.json`]: manifest,
      [`${CFG}/package.json`]: JSON.stringify({ name: 'cfg', main: './m.json' }),
      [`${CFG}/m.json`]: TO_NOTHING,
    })
    const { links, manifests } = packagesNoted(project)
    expect(links).toEqual(expect.arrayContaining([`deep/${CFG}`, CFG]))
    expect(manifests).toEqual(
      expect.arrayContaining([`deep/${CFG}/package.json`, `${CFG}/package.json`]),
    )
  })

  it('stops the check of a build made before the one beside the file was upgraded', async () => {
    const project = appUsingPackage(
      {
        'tsconfig.json': extending('./base.json'),
        'shared/next.json': extending('cfg'),
        [`${CFG}/package.json`]: manifest,
        [`${CFG}/tsconfig.json`]: TO_NOTHING,
        'store/one/package.json': manifest,
        'store/one/tsconfig.json': TO_NOTHING,
        'store/two/package.json': manifest,
        'store/two/tsconfig.json': pathsTo({ kit: ['../../kit.js'] }),
      },
      { 'base.json': 'shared/next.json', [`shared/${CFG}`]: '../../store/one' },
    )
    listen()
    const result = await runAtomic(project, [], { options: {} })
    writeBuildOutput(project, result.css)
    expect(await runCheck(project)).toEqual(NOTHING)

    const link = path.join(project.dir, `shared/${CFG}`)
    rmSync(link)
    symlinkSync('../../store/two', link)

    const { error, errors } = await runCheck(project)
    expect(error).toBeInstanceOf(Error)
    expect(errors[0]).toContain(`shared/${CFG} changed after`)
  })
})
