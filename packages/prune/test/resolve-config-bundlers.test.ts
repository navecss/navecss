/**
 * The places Turbopack and webpack read one config differently, as Next.js 16.5.1 builds show: the
 * plugin reads the files of both. Each row names the file each bundler takes.
 */
import { rmSync, symlinkSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Project } from './helpers/project.ts'

import { createResolver } from '../src/resolve.ts'
import { moduleSource, runAndRead, scratchProjects } from './helpers/graph-fixture.ts'

const make = scratchProjects()

/**
 * A project with each of `configs`, an object as its JSON, and an empty module at each of `modules`. A
 * `tsconfig.json` is there only when `configs` holds one.
 */
function projectWith(
  configs: Record<string, object | string>,
  modules: readonly string[] = [],
): Project {
  const project = make({
    ...Object.fromEntries(modules.map((name) => [name, ''])),
    ...Object.fromEntries(
      Object.entries(configs).map(([name, config]) => [
        name,
        typeof config === 'string' ? config : JSON.stringify(config),
      ]),
    ),
  })
  if (!('tsconfig.json' in configs)) rmSync(path.join(project.dir, 'tsconfig.json'))
  return project
}

const pathsOf = (paths: Record<string, string[]>, more: object = {}): object => ({
  compilerOptions: { paths, ...more },
})

const baseUrlOf = (baseUrl: string): object => ({ compilerOptions: { baseUrl } })

function filesOf(project: Project, specifier: string, from = 'app/page.tsx'): string[] {
  const resolver = createResolver(project.dir, ['production'])
  const { files } = resolver.resolve(path.join(project.dir, from), specifier, false)
  return files
    .map((file) => path.relative(project.dir, file).split(path.sep).join('/'))
    .toSorted((a, b) => a.localeCompare(b))
}

function link(project: Project, name: string, target: string): void {
  rmSync(path.join(project.dir, name), { force: true })
  symlinkSync(target, path.join(project.dir, name))
}

describe('AC-nextjs-used-atoms-04: a bare import found under baseUrl and in node_modules', () => {
  const CONFIG = { 'tsconfig.json': baseUrlOf('./src') }

  it.each([
    { specifier: 'kit', turbopack: 'src/kit.ts', webpack: 'node_modules/kit/index.js' },
    { specifier: 'kit/sub', turbopack: 'src/kit/sub.ts', webpack: 'node_modules/kit/sub.js' },
  ])('$specifier gives both files', ({ specifier, turbopack, webpack }) => {
    const project = projectWith(CONFIG, [turbopack, webpack])
    expect(filesOf(project, specifier)).toEqual([webpack, turbopack])
  })

  it.each(['src/kit.ts', 'node_modules/kit/index.js'])('gives %s when it is alone', (file) => {
    expect(filesOf(projectWith(CONFIG, [file]), 'kit')).toEqual([file])
  })

  it('gives the file under baseUrl for an import in a dependency no package answers', () => {
    const files = ['src/inner.ts', 'node_modules/other/index.js']
    const project = projectWith(CONFIG, files)
    expect(filesOf(project, 'inner', 'node_modules/other/index.js')).toEqual(['src/inner.ts'])
  })

  it('gives the package only, for an import in a dependency that has both', () => {
    const files = ['src/kit.ts', 'node_modules/kit/index.js', 'node_modules/other/index.js']
    const project = projectWith(CONFIG, files)
    expect(filesOf(project, 'kit', 'node_modules/other/index.js')).toEqual([
      'node_modules/kit/index.js',
    ])
  })

  it('gives both files under baseUrl that a list of extensions can pick, and the package', () => {
    const files = ['node_modules/kit/index.js', 'src/kit.ts', 'src/kit.tsx']
    expect(filesOf(projectWith(CONFIG, files), 'kit')).toEqual(files)
  })

  it('gives the target of an alias only, which both take first', () => {
    const config = pathsOf({ kit: ['./own'] }, { baseUrl: './src' })
    const files = ['src/own.ts', 'src/kit.ts', 'node_modules/kit/index.js']
    expect(filesOf(projectWith({ 'tsconfig.json': config }, files), 'kit')).toEqual(['src/own.ts'])
  })

  it('keeps the atoms of both files, with no problem', async () => {
    const project = projectWith(CONFIG)
    project.write({
      'app/page.tsx': moduleSource('app/page.tsx', ['block'], "import 'kit'\n"),
      'src/kit.ts': moduleSource('src/kit.ts', ['flex']),
      'node_modules/kit/index.js': moduleSource('index.js', ['grid']),
    })
    const { atoms, record } = await runAndRead(project)
    expect(atoms).toEqual(['block', 'flex', 'grid'])
    expect(record.problems).toEqual([])
  })

  it('gives both stylesheets for an @import', async () => {
    const project = projectWith(CONFIG)
    project.write({
      'app/page.tsx': moduleSource('app/page.tsx', ['block'], "import './page.css'\n"),
      'app/page.css': "@import 'kit/card.css';\n",
      'src/kit/card.css': '.a { color: red }\n',
      'node_modules/kit/card.css': '.b { color: red }\n',
    })
    const { record } = await runAndRead(project)
    expect(record.stylesheets).toEqual(
      expect.arrayContaining(['node_modules/kit/card.css', 'src/kit/card.css']),
    )
  })
})

/**
 * A project config with the `paths` `own`, that extends one with the `paths` `base`.
 */
const extending = (
  own: Record<string, string[]>,
  base: Record<string, string[]>,
): Record<string, object> => ({
  'tsconfig.json': { extends: './cfg/base.json', ...pathsOf(own) },
  'cfg/base.json': pathsOf(base),
})

describe('AC-nextjs-used-atoms-04: paths in the project config and in the one it extends', () => {
  it('an inherited key resolves, which Turbopack keeps', () => {
    const project = projectWith(extending({ '@own/*': ['./own/*'] }, { '@base/*': ['./*'] }), [
      'own/x.ts',
      'cfg/x.ts',
    ])
    expect(filesOf(project, '@base/x')).toEqual(['cfg/x.ts'])
    expect(filesOf(project, '@own/x')).toEqual(['own/x.ts'])
  })

  it('an inherited key gives the package of that name too, which webpack takes', () => {
    const project = projectWith(extending({ '@own/*': ['./own/*'] }, { kit: ['./kit'] }), [
      'cfg/kit.ts',
      'node_modules/kit/index.js',
    ])
    expect(filesOf(project, 'kit')).toEqual(['cfg/kit.ts', 'node_modules/kit/index.js'])
  })

  it('a longer inherited key governs on Turbopack, and the own one on webpack', () => {
    const project = projectWith(extending({ '@/*': ['./own/*'] }, { '@/ui/*': ['./*'] }), [
      'own/ui/x.ts',
      'cfg/x.ts',
    ])
    expect(filesOf(project, '@/ui/x')).toEqual(['cfg/x.ts', 'own/ui/x.ts'])
  })

  it('a key both set has the targets of the project only, on both', () => {
    const project = projectWith(extending({ '@/*': ['./own/*'] }, { '@/*': ['./*'] }), ['cfg/x.ts'])
    expect(filesOf(project, '@/x')).toEqual([])
  })
})

describe('AC-nextjs-used-atoms-04: paths in one config and baseUrl in another', () => {
  it.each([
    {
      name: 'inherited paths, baseUrl in the project',
      own: baseUrlOf('./src'),
      base: pathsOf({ '@/*': ['./*'] }),
      turbopack: 'cfg/x.ts',
      webpack: 'src/x.ts',
    },
    {
      name: 'paths in the project, inherited baseUrl',
      own: pathsOf({ '@/*': ['./*'] }),
      base: baseUrlOf('./src'),
      turbopack: 'x.ts',
      webpack: 'cfg/src/x.ts',
    },
    {
      name: 'inherited paths and baseUrl, another baseUrl in the project',
      own: baseUrlOf('./src'),
      base: pathsOf({ '@/*': ['./*'] }, { baseUrl: './lib' }),
      turbopack: 'cfg/lib/x.ts',
      webpack: 'src/x.ts',
    },
  ])('gives the file of each bundler for $name', ({ own, base, turbopack, webpack }) => {
    const project = projectWith(
      { 'tsconfig.json': { extends: './cfg/base.json', ...own }, 'cfg/base.json': base },
      ['x.ts', 'src/x.ts', 'cfg/x.ts', 'cfg/src/x.ts', 'cfg/lib/x.ts'],
    )
    const expected = [turbopack, webpack].toSorted((a, b) => a.localeCompare(b))
    expect(filesOf(project, '@/x')).toEqual(expected)
  })
})

describe('AC-nextjs-used-atoms-04: an extended config that is a symbolic link', () => {
  it.each([
    { option: 'paths', config: pathsOf({ '@/*': ['./*'] }), specifier: '@/x' },
    { option: 'baseUrl', config: baseUrlOf('.'), specifier: 'x' },
  ])('has its $option read from the link and from its target', ({ config, specifier }) => {
    const project = projectWith(
      { 'tsconfig.json': { extends: './base.json' }, 'shared/next.json': config },
      ['x.ts', 'shared/x.ts'],
    )
    link(project, 'base.json', 'shared/next.json')
    expect(filesOf(project, specifier)).toEqual(['shared/x.ts', 'x.ts'])
  })

  it('has its paths read both ways when a directory on the way to it is the link', () => {
    const project = projectWith(
      {
        'tsconfig.json': { extends: './linked/next.json' },
        'deep/shared/next.json': pathsOf({ '@/*': ['../*'] }),
      },
      ['x.ts', 'deep/x.ts'],
    )
    link(project, 'linked', 'deep/shared')
    expect(filesOf(project, '@/x')).toEqual(['deep/x.ts', 'x.ts'])
  })

  it.each([
    { by: 'a path', value: './more.json', file: 'more.json', up: '.' },
    { by: 'a package', value: 'cfg', file: 'node_modules/cfg/tsconfig.json', up: '../..' },
  ])('has what it extends by $by looked for from both places', ({ value, file, up }) => {
    const project = projectWith(
      {
        'tsconfig.json': { extends: './base.json' },
        'shared/next.json': { extends: value },
        [file]: pathsOf({ '@/*': [`${up}/here/*`] }),
        [`shared/${file}`]: pathsOf({ '@/*': [`${up}/there/*`] }),
      },
      ['here/x.ts', 'shared/there/x.ts'],
    )
    if (value === 'cfg') {
      const manifest = JSON.stringify({ name: 'cfg', version: '1.0.0' })
      project.write({
        'node_modules/cfg/package.json': manifest,
        'shared/node_modules/cfg/package.json': manifest,
      })
    }
    link(project, 'base.json', 'shared/next.json')
    expect(filesOf(project, '@/x')).toEqual(['here/x.ts', 'shared/there/x.ts'])
  })

  it('is no problem when what it extends is there from one of the two places', () => {
    const project = projectWith(
      {
        'tsconfig.json': { extends: './base.json' },
        'shared/next.json': { extends: './more.json' },
        'shared/more.json': pathsOf({ '@/*': ['./*'] }),
      },
      ['shared/x.ts'],
    )
    link(project, 'base.json', 'shared/next.json')
    expect(createResolver(project.dir, ['production']).configProblems).toEqual([])
    expect(filesOf(project, '@/x')).toEqual(['shared/x.ts'])
  })

  it('that is the project config itself has what it extends looked for from the project', () => {
    const project = projectWith(
      {
        'shared/ts.json': { extends: './more.json' },
        'more.json': pathsOf({ '@/*': ['./here/*'] }),
        'shared/more.json': pathsOf({ '@/*': ['./there/*'] }),
      },
      ['here/x.ts', 'shared/there/x.ts'],
    )
    link(project, 'tsconfig.json', 'shared/ts.json')
    expect(filesOf(project, '@/x')).toEqual(['here/x.ts'])
  })
})

describe('AC-nextjs-used-atoms-04: a list of configs in extends, which Turbopack does not read', () => {
  const ALIASED = { 'a.json': pathsOf({ kit: ['./a/kit'] }) }
  const FILES = ['a/kit.ts', 'node_modules/kit/index.js']

  it.each([
    { where: 'the project config', configs: { 'tsconfig.json': { extends: ['./a.json'] } } },
    {
      where: 'a config it extends',
      configs: { 'tsconfig.json': { extends: './m.json' }, 'm.json': { extends: ['./a.json'] } },
    },
  ])('in $where gives the file of each bundler', ({ configs }) => {
    expect(filesOf(projectWith({ ...configs, ...ALIASED }, FILES), 'kit')).toEqual(FILES)
  })

  it('leaves the paths of the project where Turbopack starts them', () => {
    const project = projectWith(
      {
        'tsconfig.json': { extends: ['./a.json'], ...pathsOf({ '@/*': ['./own/*'] }) },
        'a.json': baseUrlOf('./src'),
      },
      ['own/x.ts', 'src/own/x.ts'],
    )
    expect(filesOf(project, '@/x')).toEqual(['own/x.ts', 'src/own/x.ts'])
  })

  it.each([
    { name: 'is not there', files: {} },
    { name: 'is not JSON', files: { 'b.json': '{ ' } },
  ])('is no problem when a file it names $name, since Turbopack builds', ({ files }) => {
    const own = { extends: ['./a.json', './b.json'], ...pathsOf({ '@/*': ['./*'] }) }
    const project = projectWith({ 'tsconfig.json': own, 'a.json': '{}', ...files }, ['x.ts'])
    expect(createResolver(project.dir, ['production']).configProblems).toEqual([])
    expect(filesOf(project, '@/x')).toEqual(['x.ts'])
  })
})

describe('AC-nextjs-used-atoms-04: an option set to null over an inherited one', () => {
  const FILES = ['a/kit.ts', 'node_modules/kit/index.js']

  it('that is paths is kept on Turbopack and removed on webpack', () => {
    const project = projectWith(
      {
        'tsconfig.json': '{ "extends": "./base.json", "compilerOptions": { "paths": null } }',
        'base.json': pathsOf({ kit: ['./a/kit'] }),
      },
      FILES,
    )
    expect(filesOf(project, 'kit')).toEqual(FILES)
  })

  it('that is baseUrl is kept on Turbopack', () => {
    const project = projectWith(
      {
        'tsconfig.json': '{ "extends": "./base.json", "compilerOptions": { "baseUrl": null } }',
        'base.json': baseUrlOf('./src'),
      },
      ['src/x.ts'],
    )
    expect(filesOf(project, 'x')).toEqual(['src/x.ts'])
  })

  it('that is baseUrl has inherited paths start from the project on webpack', () => {
    const project = projectWith(
      {
        'tsconfig.json': '{ "extends": "./cfg/base.json", "compilerOptions": { "baseUrl": null } }',
        'cfg/base.json': pathsOf({ '@/*': ['./*'] }, { baseUrl: './lib' }),
      },
      ['x.ts', 'cfg/x.ts', 'cfg/lib/x.ts'],
    )
    expect(filesOf(project, '@/x')).toEqual(['cfg/lib/x.ts', 'x.ts'])
  })
})

describe('AC-nextjs-used-atoms-04: an alias for an import that starts with a slash, which webpack does not follow', () => {
  it.each([
    { pattern: '/ui/*', target: './own/*', aliased: 'own/kit.ts' },
    { pattern: '*', target: './own/*', aliased: 'own/ui/kit.ts' },
  ])('$pattern gives the target and the file in the project', ({ pattern, target, aliased }) => {
    const config = { 'tsconfig.json': pathsOf({ [pattern]: [target] }) }
    const project = projectWith(config, [aliased, 'ui/kit.ts'])
    expect(filesOf(project, '/ui/kit')).toEqual([aliased, 'ui/kit.ts'])
  })

  it('gives the target alone when the project has no such file', () => {
    const config = { 'tsconfig.json': pathsOf({ '/ui/*': ['./own/*'] }) }
    expect(filesOf(projectWith(config, ['own/kit.ts']), '/ui/kit')).toEqual(['own/kit.ts'])
  })
})

describe('AC-nextjs-used-atoms-04: extends in a jsconfig.json, which webpack does not read', () => {
  it('gives the file of each bundler', () => {
    const files = ['cfg/kit.ts', 'node_modules/kit/index.js']
    const project = projectWith(
      {
        'jsconfig.json': { extends: './cfg/base.json' },
        'cfg/base.json': pathsOf({ kit: ['./kit'] }),
      },
      files,
    )
    expect(filesOf(project, 'kit')).toEqual(files)
  })

  it('is no problem when the file it names is not there, since webpack builds', () => {
    const own = { extends: './gone.json', ...pathsOf({ '@/*': ['./*'] }) }
    const project = projectWith({ 'jsconfig.json': own }, ['x.ts'])
    expect(createResolver(project.dir, ['production']).configProblems).toEqual([])
    expect(filesOf(project, '@/x')).toEqual(['x.ts'])
  })

  it('is read when typescript.tsconfigPath names that file', () => {
    const project = projectWith(
      {
        'jsconfig.json': { extends: ['./cfg/base.json'] },
        'cfg/base.json': pathsOf({ '@/*': ['./*'] }),
      },
      ['cfg/x.ts'],
    )
    const resolver = createResolver(project.dir, ['production'], undefined, {
      tsconfigPath: 'jsconfig.json',
    })
    const { files } = resolver.resolve(path.join(project.dir, 'app/page.tsx'), '@/x', false)
    expect(files).toEqual([path.join(project.dir, 'cfg/x.ts')])
  })
})
