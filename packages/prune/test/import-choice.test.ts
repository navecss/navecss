/**
 * Imports that could be one of two files, where Turbopack and webpack choose differently, as
 * Next.js 16.5.1 builds show: two files that differ in their extension, two `paths` entries that
 * match, a file and a directory under `baseUrl`, a name Node also has, and an import in a package
 * `transpilePackages` names. The plugin reads the file each bundler takes.
 */
import { mkdirSync, rmSync, symlinkSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Project } from './helpers/project.ts'

import { HANDOFF_VARIABLE, readHandoff } from '../src/handoff.ts'
import { withNave } from '../src/index.ts'
import { emptyInputs } from '../src/resolution-inputs.ts'
import { createResolver } from '../src/resolve.ts'
import { moduleSource, runAndRead, scratchProjects } from './helpers/graph-fixture.ts'

const make = scratchProjects()

const sorted = (files: readonly string[]): string[] => files.toSorted((a, b) => a.localeCompare(b))

/**
 * A project with an empty module at each of `modules`, and `compilerOptions` in its config.
 */
function projectWith(modules: readonly string[], compilerOptions: object = {}): Project {
  return make({
    ...Object.fromEntries(modules.map((name) => [name, ''])),
    'tsconfig.json': JSON.stringify({ compilerOptions }),
  })
}

/**
 * The files `specifier` gives, written in `app/page.tsx`.
 */
function filesOf(project: Project, specifier: string): string[] {
  const { files } = createResolver(project.dir, ['production']).resolve(
    path.join(project.dir, 'app/page.tsx'),
    specifier,
    false,
  )
  return sorted(files.map((file) => path.relative(project.dir, file).split(path.sep).join('/')))
}

/**
 * The `paths` entries as listed, and the other way round.
 */
const inBothOrders = (
  entries: readonly (readonly [string, string[]])[],
): { order: string; paths: Record<string, string[]> }[] => [
  { order: 'as listed', paths: Object.fromEntries(entries) },
  { order: 'the other way round', paths: Object.fromEntries(entries.toReversed()) },
]

/**
 * A project whose page imports `package/index.js`, which imports `@x/card`: `grid` in the
 * project, where the alias of the config points, and `flex` in the package of that name.
 */
function projectWithPackage(name: string, configs: Record<string, object>): Project {
  const project = make({
    ...Object.fromEntries(
      Object.entries(configs).map(([file, config]) => [file, JSON.stringify(config)]),
    ),
    'app/page.tsx': moduleSource('app/page.tsx', ['block'], `import '${name}'\n`),
    'own/card.js': moduleSource('own/card.js', ['grid']),
  })
  if (!('tsconfig.json' in configs)) rmSync(path.join(project.dir, 'tsconfig.json'))
  project.install(name, {
    'package.json': JSON.stringify({ name }),
    'index.js': "import '@x/card'\n",
  })
  project.install('@x/card', {
    'package.json': JSON.stringify({ name: '@x/card' }),
    'index.js': moduleSource('index.js', ['flex']),
  })
  return project
}

describe('AC-nextjs-used-atoms-04: two files that differ in their extension', () => {
  const PAIRS = [
    { turbopack: 'tsx', webpack: 'js' },
    { turbopack: 'ts', webpack: 'js' },
    { turbopack: 'jsx', webpack: 'js' },
    { turbopack: 'tsx', webpack: 'mjs' },
    { turbopack: 'ts', webpack: 'mjs' },
    { turbopack: 'jsx', webpack: 'mjs' },
  ]
  const PLACES = [
    { place: 'a relative import', stem: 'ui/card', specifier: '../ui/card' },
    { place: 'an alias', stem: 'ui/card', specifier: '@/card' },
    { place: 'the index file of a directory', stem: 'ui/card/index', specifier: '../ui/card' },
    { place: 'a file in a package', stem: 'node_modules/kit/card', specifier: 'kit/card' },
  ]

  it.each(PLACES.flatMap((place) => PAIRS.map((pair) => ({ ...place, ...pair }))))(
    '$place gives the .$turbopack file Turbopack takes and the .$webpack file webpack takes',
    ({ stem, specifier, turbopack, webpack }) => {
      const files = [`${stem}.${turbopack}`, `${stem}.${webpack}`]
      const project = projectWith(files, { paths: { '@/*': ['./ui/*'] } })
      expect(filesOf(project, specifier)).toEqual(sorted(files))
    },
  )

  it.each([
    { taken: 'js', other: 'mjs' },
    { taken: 'tsx', other: 'jsx' },
    { taken: 'ts', other: 'jsx' },
    { taken: 'mjs', other: 'json' },
  ])('gives only the .$taken file beside a .$other file, which both take', ({ taken, other }) => {
    const project = projectWith([`ui/card.${taken}`, `ui/card.${other}`])
    expect(filesOf(project, '../ui/card')).toEqual([`ui/card.${taken}`])
  })

  it('gives both files of a later target when an earlier one has only a file neither tries', () => {
    const files = ['a/card.mts', 'b/card.js', 'b/card.jsx']
    const project = projectWith(files, { paths: { '@/*': ['./a/*', './b/*'] } })
    expect(filesOf(project, '@/card')).toEqual(files)
  })

  it('reports a cx() call it cannot read in either file', async () => {
    const unreadable =
      "import { cx } from '@navecss/core/cx'\nexport const value = (name) => cx(name)\n"
    const project = projectWith([])
    project.write({
      'app/page.tsx': moduleSource('app/page.tsx', ['block'], "import '../ui/card'\n"),
      'ui/card.js': unreadable,
      'ui/card.tsx': unreadable,
    })
    const { record } = await runAndRead(project)
    expect(sorted(record.problems.map(({ file }) => file))).toEqual(['ui/card.js', 'ui/card.tsx'])
  })
})

describe('AC-nextjs-used-atoms-04: an import that two paths entries match', () => {
  it.each(
    inBothOrders([
      ['@ui', ['./a/ui']],
      ['@ui*', ['./b/ui*']],
    ]),
  )(
    'gives the exact entry webpack takes and the wildcard with the same text Turbopack takes, $order',
    ({ paths }) => {
      const project = projectWith(['a/ui.ts', 'b/ui.ts', 'b/uix.ts'], { paths })
      expect(filesOf(project, '@ui')).toEqual(['a/ui.ts', 'b/ui.ts'])
      expect(filesOf(project, '@uix')).toEqual(['b/uix.ts'])
    },
  )

  it('gives the exact entry alone beside a wildcard with a shorter text before its star', () => {
    const paths = { 'lib/*': ['./b/*'], 'lib/x': ['./a/x'] }
    expect(filesOf(projectWith(['a/x.ts', 'b/x.ts'], { paths }), 'lib/x')).toEqual(['a/x.ts'])
  })

  it('gives the first entry webpack takes and the one with the longest end Turbopack takes', () => {
    const paths = { '@/*': ['./a/*'], '@/*x': ['./b/*'], '@/*/idx': ['./c/*'] }
    const project = projectWith(['a/k/idx.ts', 'b/k/id.ts', 'c/k.ts', 'a/y.ts'], { paths })
    expect(filesOf(project, '@/k/idx')).toEqual(['a/k/idx.ts', 'c/k.ts'])
    expect(filesOf(project, '@/y')).toEqual(['a/y.ts'])
  })

  it('gives the entry with the longest end alone when it is listed first, which both take', () => {
    const paths = { '@/*/idx': ['./b/*'], '@/*': ['./a/*'] }
    const project = projectWith(['a/k/idx.ts', 'b/k.ts'], { paths })
    expect(filesOf(project, '@/k/idx')).toEqual(['b/k.ts'])
  })

  it('gives the entry with the longest start alone, whatever its end, which both take', () => {
    const paths = { '@/*/z': ['./c/*'], '@/*': ['./a/*'], '@/x/*': ['./b/*'] }
    const project = projectWith(['a/x/z.ts', 'b/z.ts', 'c/x.ts'], { paths })
    expect(filesOf(project, '@/x/z')).toEqual(['b/z.ts'])
  })

  it('gives the file of the entry Turbopack takes when nothing is at the one webpack takes', () => {
    const paths = { '@/*': ['./a/*'], '@/*/idx': ['./b/*'] }
    expect(filesOf(projectWith(['b/k.ts'], { paths }), '@/k/idx')).toEqual(['b/k.ts'])
  })

  it('gives a wildcard whose star stands for nothing, and the package webpack takes instead', () => {
    const files = ['b/kit.ts', 'node_modules/kit/index.js']
    expect(filesOf(projectWith(files, { paths: { 'kit*': ['./b/kit*'] } }), 'kit')).toEqual(files)
  })

  it('gives the target without a star webpack takes when the star of the entry stands for nothing', () => {
    // Webpack leaves the star in the first target, where no file is.
    const files = ['b/kit.js', 'c/fb.js']
    const paths = { 'kit*': ['./b/kit*', './c/fb'] }
    const project = projectWith([...files, 'node_modules/kit/index.js'], { paths })
    expect(filesOf(project, 'kit')).toEqual(files)
  })

  it('gives that target when only webpack has the entry, and the package Turbopack takes', () => {
    // Turbopack passes over a list in `extends`.
    const files = ['c/fb.js', 'node_modules/kit/index.js']
    const project = projectWith(files)
    project.write({
      'tsconfig.json': JSON.stringify({ extends: ['./base.json'] }),
      'base.json': JSON.stringify({ compilerOptions: { paths: { 'kit*': ['./c/fb'] } } }),
    })
    expect(filesOf(project, 'kit')).toEqual(files)
  })

  it('passes over an entry neither bundler takes, given the paths each has in effect', async () => {
    // Turbopack adds the inherited entry, the longest start. Webpack has only the project's two, and
    // takes the first.
    const project = projectWith([])
    project.write({
      'tsconfig.json': JSON.stringify({
        extends: './base.json',
        compilerOptions: { paths: { 'a*': ['./x/m'], 'a*c': ['./y/m'] } },
      }),
      'base.json': JSON.stringify({ compilerOptions: { paths: { 'ab*': ['./z/m'] } } }),
      'app/page.tsx': moduleSource('app/page.tsx', ['block'], "import 'abc'\n"),
      'x/m.js': moduleSource('x/m.js', ['flex']),
      'y/m.js': "import { cx } from '@navecss/core/cx'\nexport const value = (name) => cx(name)\n",
      'z/m.js': moduleSource('z/m.js', ['grid']),
    })
    const { atoms, record } = await runAndRead(project)
    expect(atoms).toEqual(['block', 'flex', 'grid'])
    expect(record.problems).toEqual([])
  })
})

describe('AC-nextjs-used-atoms-04: a file and a directory of one name under baseUrl', () => {
  const UNDER_SRC = { baseUrl: './src' }

  it.each([
    { specifier: 'k', directory: 'src/k/index.js', file: 'src/k.js' },
    { specifier: '@o/k', directory: 'src/@o/k/index.js', file: 'src/@o/k.js' },
  ])(
    '$specifier gives the directory Turbopack takes and the file webpack takes',
    ({ specifier, directory, file }) => {
      const project = projectWith([directory, file], UNDER_SRC)
      expect(filesOf(project, specifier)).toEqual(sorted([directory, file]))
    },
  )

  it('gives the main file of the directory, and the file beside it', () => {
    const project = projectWith(['src/k.js', 'src/k/main.js'], UNDER_SRC)
    project.write({ 'src/k/package.json': JSON.stringify({ main: './main.js' }) })
    expect(filesOf(project, 'k')).toEqual(['src/k.js', 'src/k/main.js'])
  })

  it('gives the directory beside a package of that name', () => {
    const files = ['node_modules/k/index.js', 'src/k/index.js']
    const project = projectWith([...files, 'src/k.js'], UNDER_SRC)
    expect(filesOf(project, 'k')).toEqual(expect.arrayContaining(files))
  })

  it('gives the file alone when the directory has nothing an import of it can take', () => {
    const project = projectWith(['src/k.js', 'src/k/other.js'], UNDER_SRC)
    expect(filesOf(project, 'k')).toEqual(['src/k.js'])
  })

  it('has the package.json the directory does not have yet watched', () => {
    const project = projectWith(['src/k.js', 'src/k/main.js'], UNDER_SRC)
    const inputs = emptyInputs()
    createResolver(project.dir, ['production'], inputs).resolve(
      path.join(project.dir, 'app/page.tsx'),
      'k',
      false,
    )
    expect(inputs.files).toContain(path.join(project.dir, 'src/k/package.json'))
  })

  it.each([
    { way: 'baseUrl', specifier: 'comp', options: { baseUrl: './link' } },
    { way: 'a relative import', specifier: '../link/comp', options: {} },
    { way: 'an alias', specifier: '@/comp', options: { paths: { '@/*': ['./link/*'] } } },
    { way: 'a package', specifier: 'comp', options: {} },
  ])(
    'watches for the package.json of a linked directory where the link leads, through $way',
    ({ specifier, options }) => {
      const project = projectWith(['real/comp/index.js'], options)
      symlinkSync('real', path.join(project.dir, 'link'), 'dir')
      mkdirSync(path.join(project.dir, 'node_modules'), { recursive: true })
      symlinkSync('../real/comp', path.join(project.dir, 'node_modules/comp'), 'dir')
      const inputs = emptyInputs()
      createResolver(project.dir, ['production'], inputs).resolve(
        path.join(project.dir, 'app/page.tsx'),
        specifier,
        false,
      )
      const manifests = [...inputs.files]
        .filter((file) => file.endsWith('comp/package.json'))
        .map((file) => path.relative(project.dir, file))
      expect(manifests).toEqual([path.join('real', 'comp', 'package.json')])
    },
  )

  it('gives the file alone for a longer path, where both take it', () => {
    const project = projectWith(['src/s/k.js', 'src/s/k/index.js'], UNDER_SRC)
    expect(filesOf(project, 's/k')).toEqual(['src/s/k.js'])
  })

  it('gives the file alone through an alias, where both take it', () => {
    const project = projectWith(['src/k.js', 'src/k/index.js'], { paths: { '@/*': ['./src/*'] } })
    expect(filesOf(project, '@/k')).toEqual(['src/k.js'])
  })

  it.each([
    { specifier: 'y', file: 'src/y/exp.js' },
    { specifier: 'y/sub', file: 'src/y/subexp.js' },
  ])('$specifier gives the file the exports of the directory name', ({ specifier, file }) => {
    const project = projectWith(['src/y/exp.js', 'src/y/subexp.js'], UNDER_SRC)
    const exports = { '.': './exp.js', './sub': './subexp.js' }
    project.write({ 'src/y/package.json': JSON.stringify({ name: 'y', exports }) })
    expect(filesOf(project, specifier)).toEqual([file])
  })

  it('gives the file of the baseUrl of each directory that has a config of its own', () => {
    const files = ['one/k/e.js', 'sub/two/k/e.js']
    const project = projectWith(files)
    rmSync(path.join(project.dir, 'tsconfig.json'))
    const manifest = JSON.stringify({ exports: './e.js' })
    project.write({
      'jsconfig.json': JSON.stringify({ compilerOptions: { baseUrl: './one' } }),
      'sub/jsconfig.json': JSON.stringify({ compilerOptions: { baseUrl: './two' } }),
      'one/k/package.json': manifest,
      'sub/two/k/package.json': manifest,
    })
    const { resolve } = createResolver(project.dir, ['production'])
    const found = ['app/page.tsx', 'sub/a.js'].flatMap(
      (importer) => resolve(path.join(project.dir, importer), 'k', false).files,
    )
    expect(found).toEqual(expect.arrayContaining(files.map((file) => path.join(project.dir, file))))
  })

  it('keeps the fragment out of the name of the file', () => {
    const project = projectWith(['src/k.js', 'src/k/index.js'], UNDER_SRC)
    expect(filesOf(project, 'k?raw')).toEqual(['src/k.js', 'src/k/index.js'])
  })
})

describe('AC-nextjs-used-atoms-04: an import of a name Node also has', () => {
  const PAGE = moduleSource('app/page.tsx', ['block'], "import { handler } from 'events'\n")

  it.each([
    { way: 'a paths entry', options: { paths: { events: ['./src/events'] } } },
    { way: 'a wildcard paths entry', options: { paths: { 'e*': ['./src/e*'] } } },
    { way: 'baseUrl', options: { baseUrl: './src' } },
  ])('keeps the atoms of the file $way sends it to', async ({ options }) => {
    const project = projectWith([], options)
    project.write({
      'app/page.tsx': PAGE,
      'src/events.ts': moduleSource('src/events.ts', ['grid']),
    })
    const { atoms, record } = await runAndRead(project)
    expect(atoms).toEqual(['block', 'grid'])
    expect(record.problems).toEqual([])
  })

  it.each([
    {
      shape: 'a file and an index file',
      manifest: undefined,
      files: ['src/events.js', 'src/events/index.js'],
    },
    {
      shape: 'a file and the main file of a directory',
      manifest: { main: './a.js' },
      files: ['src/events.js', 'src/events/a.js'],
    },
    {
      shape: 'the file the exports of a directory name',
      manifest: { exports: './a.js' },
      files: ['src/events/a.js'],
    },
  ])('gives $shape under baseUrl', ({ manifest, files }) => {
    const project = projectWith(files, { baseUrl: './src' })
    if (manifest) project.write({ 'src/events/package.json': JSON.stringify(manifest) })
    expect(filesOf(project, 'events')).toEqual(files)
  })

  it('is no problem when the directory under baseUrl has nothing an import of it can take', async () => {
    const project = projectWith(['src/events/other.js'], { baseUrl: './src' })
    project.write({ 'app/page.tsx': PAGE })
    const { atoms, record } = await runAndRead(project)
    expect(atoms).toEqual(['block'])
    expect(record.problems).toEqual([])
  })

  it.each([
    { name: 'no config sends anywhere', options: {} },
    { name: 'a paths entry sends to no file', options: { paths: { events: ['./src/events'] } } },
  ])('is no problem when $name', async ({ options }) => {
    const project = projectWith([], options)
    project.write({ 'app/page.tsx': PAGE })
    const { atoms, record } = await runAndRead(project)
    expect(atoms).toEqual(['block'])
    expect(record.problems).toEqual([])
  })

  it('keeps the atoms of the file baseUrl gives when only webpack can build the project', async () => {
    // Turbopack stops on a `typescript.tsconfigPath` that names no file; webpack uses this config.
    const project = make({
      'jsconfig.json': JSON.stringify({ compilerOptions: { baseUrl: './src' } }),
      'app/page.tsx': PAGE,
      'src/events.js': moduleSource('src/events.js', ['grid']),
    })
    const { atoms } = await runAndRead(project, { tsconfigPath: 'gone.json' })
    expect(atoms).toEqual(['block', 'grid'])
  })

  it('has the place a paths entry sends it to watched', () => {
    const project = projectWith([], { paths: { events: ['./src/events'] } })
    const inputs = emptyInputs()
    createResolver(project.dir, ['production'], inputs).resolve(
      path.join(project.dir, 'app/page.tsx'),
      'events',
      false,
    )
    const stems = inputs.stems.values().toArray()
    expect(stems).toContainEqual({ directory: path.join(project.dir, 'src'), stem: 'events' })
  })
})

describe('AC-nextjs-used-atoms-04: an import in a package transpilePackages names', () => {
  const ALIASED = { compilerOptions: { paths: { '@x/*': ['./own/*'] } } }

  it.each(['ui', '@scope/ui'])(
    'keeps the atoms of both files for %s: Turbopack follows the alias and webpack does not',
    async (name) => {
      const project = projectWithPackage(name, { 'tsconfig.json': ALIASED })
      const { atoms } = await runAndRead(project, { transpilePackages: [name] })
      expect(atoms).toEqual(['block', 'flex', 'grid'])
    },
  )

  it('follows the alias in a jsconfig.json too', async () => {
    const project = projectWithPackage('ui', { 'jsconfig.json': ALIASED })
    const { atoms } = await runAndRead(project, { transpilePackages: ['ui'] })
    expect(atoms).toEqual(['block', 'flex', 'grid'])
  })

  it('follows the alias in the config of the package when the app has no tsconfig.json', async () => {
    const project = projectWithPackage('ui', { 'jsconfig.json': {} })
    project.install('ui', {
      'tsconfig.json': JSON.stringify({ compilerOptions: { paths: { '@x/*': ['./in/*'] } } }),
      'in/card.js': moduleSource('in/card.js', ['hidden']),
    })
    const { atoms } = await runAndRead(project, { transpilePackages: ['ui'] })
    expect(atoms).toEqual(['block', 'flex', 'hidden'])
  })

  it('follows the alias in a package inside one it names', async () => {
    const project = projectWithPackage('ui', { 'tsconfig.json': ALIASED })
    project.install('ui', { 'index.js': "import 'inner'\n" })
    project.install('ui/node_modules/inner', {
      'package.json': JSON.stringify({ name: 'inner' }),
      'index.js': "import '@x/card'\n",
    })
    const { atoms } = await runAndRead(project, { transpilePackages: ['ui'] })
    expect(atoms).toEqual(['block', 'flex', 'grid'])
  })

  it.each([{ transpilePackages: ['u'] }, { transpilePackages: ['other'] }, {}])(
    'reads the import as written in a package it does not name: %o',
    async (run) => {
      const project = projectWithPackage('ui', { 'tsconfig.json': ALIASED })
      const { atoms } = await runAndRead(project, run)
      expect(atoms).toEqual(['block', 'flex'])
    },
  )

  it('reads the import as written when only webpack can build the project', async () => {
    const project = projectWithPackage('ui', { 'jsconfig.json': ALIASED })
    const run = { transpilePackages: ['ui'], tsconfigPath: 'gone.json' }
    const { atoms } = await runAndRead(project, run)
    expect(atoms).toEqual(['block', 'flex'])
  })

  it('has the place the alias sends it to watched', () => {
    const project = projectWithPackage('ui', { 'tsconfig.json': ALIASED })
    rmSync(path.join(project.dir, 'own/card.js'))
    const inputs = emptyInputs()
    createResolver(project.dir, ['production'], inputs, { transpilePackages: ['ui'] }).resolve(
      path.join(project.dir, 'node_modules/ui/index.js'),
      '@x/card',
      false,
    )
    const stems = inputs.stems.values().toArray()
    expect(stems).toContainEqual({ directory: path.join(project.dir, 'own'), stem: 'card' })
  })
})

describe('the transpilePackages withNave() hands over', () => {
  afterEach(() => vi.unstubAllEnvs())

  // Next.js warns about an entry that is no text, as `[isLocal && 'ui']` gives, and builds.
  it.each([
    { set: ['ui', '@scope/kit'], handed: ['ui', '@scope/kit'] },
    { set: [false, 'ui'], handed: ['ui'] },
    { set: [false], handed: undefined },
    { set: undefined, handed: undefined },
  ])('is $handed for $set', ({ set, handed }) => {
    vi.stubEnv(HANDOFF_VARIABLE, '')
    withNave({ transpilePackages: set })
    expect(readHandoff()?.transpilePackages).toEqual(handed)
  })

  it('is refused when it is not a list of names', () => {
    const text = '{"options":{},"dir":"/a","distDir":".next","transpilePackages":[3]}'
    vi.stubEnv(HANDOFF_VARIABLE, text)
    expect(() => readHandoff()).toThrow('does not hold what withNave() sets')
  })
})
