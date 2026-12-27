/**
 * Where the project's config sends an import: the plugin applies `paths` and `baseUrl` itself, so
 * each row holds one rule of how Next.js 16.5.1 reads them. A row whose bundlers disagree says
 * which one it follows.
 */
import { rmSync, symlinkSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Project } from './helpers/project.ts'

import { emptyInputs } from '../src/resolution-inputs.ts'
import { createResolver } from '../src/resolve.ts'
import { runAndRead, scratchProjects } from './helpers/graph-fixture.ts'
import { createProject } from './helpers/project.ts'

const make = scratchProjects()

const ALIAS = { compilerOptions: { paths: { '@/*': ['./*'] } } }

function resolverOf(project: Project): ReturnType<typeof createResolver> {
  return createResolver(project.dir, ['production'])
}

function filesOf(project: Project, specifier: string, from = 'app/page.tsx'): string[] {
  const { files } = resolverOf(project).resolve(path.join(project.dir, from), specifier, false)
  return files.map((file) => path.relative(project.dir, file).split(path.sep).join('/'))
}

/**
 * A project with `config` as its `tsconfig.json` and an empty module at each of `modules`.
 */
function projectWith(
  config: object | string,
  modules: readonly string[],
  files: Record<string, object | string> = {},
): Project {
  const texts = Object.entries({ 'tsconfig.json': config, ...files }).map(([name, value]) => [
    name,
    typeof value === 'string' ? value : JSON.stringify(value),
  ])
  return make({
    ...Object.fromEntries(modules.map((name) => [name, ''])),
    ...(Object.fromEntries(texts) as Record<string, string>),
  })
}

/**
 * Puts a symbolic link to `target` in place of the config `name`.
 */
function linkConfig(project: Project, name: string, target: string): void {
  rmSync(path.join(project.dir, name), { force: true })
  symlinkSync(target, path.join(project.dir, name))
}

const pathsOf = (paths: Record<string, string[]>, more: object = {}): object => ({
  compilerOptions: { paths, ...more },
})

/**
 * The text of a config whose `@/*` alias names the directory `up` from it.
 */
const aliasUp = (up: string): string => JSON.stringify(pathsOf({ '@/*': [`${up}/*`] }))

describe('AC-nextjs-used-atoms-04: the paths entry that governs a specifier', () => {
  it('is the one with the longest text before its star, wherever it is in the list', () => {
    const config = pathsOf({ '*': ['./any/*'], '@/*': ['./*'], '@/ui/*': ['./special/*'] })
    const project = projectWith(config, ['any/@/ui/x.ts', 'ui/x.ts', 'special/x.ts'])
    expect(filesOf(project, '@/ui/x')).toEqual(['special/x.ts'])
  })

  it('is the only one tried', () => {
    const config = pathsOf({ '@/*': ['./*'], '@/ui/*': ['./special/*'] })
    expect(filesOf(projectWith(config, ['ui/x.ts']), '@/ui/x')).toEqual([])
  })

  it('is the one that equals the specifier before any with a star, as on webpack', () => {
    const config = pathsOf({ 'lib*': ['./star'], lib: ['./exact'] })
    expect(filesOf(projectWith(config, ['star.ts', 'exact.ts']), 'lib')).toEqual(['exact.ts'])
  })

  it('can begin with a dot', () => {
    const project = projectWith(pathsOf({ '.app/*': ['./src/*'] }), ['src/x.ts'])
    expect(filesOf(project, '.app/x')).toEqual(['src/x.ts'])
  })

  it('can begin with #', () => {
    const project = projectWith(pathsOf({ '#/*': ['./src/*'] }), ['src/x.ts'])
    expect(filesOf(project, '#/x')).toEqual(['src/x.ts'])
  })

  it('is found for a specifier with a query', () => {
    const project = projectWith(pathsOf({ lib: ['./src/lib'] }), ['src/lib.ts'])
    expect(filesOf(project, 'lib?raw')).toEqual(['src/lib.ts'])
  })

  it('is not looked for in a dependency', () => {
    const project = projectWith(pathsOf({ '@/*': ['./*'] }), ['x.ts', 'node_modules/kit/index.js'])
    expect(filesOf(project, '@/x', 'node_modules/kit/index.js')).toEqual([])
    expect(filesOf(project, '@/x')).toEqual(['x.ts'])
  })

  it('is the first of several with as long a text before the star', () => {
    const config = pathsOf({ '@/*': ['./first/*'], '@/*x': ['./second/*'] })
    const project = projectWith(config, ['first/ax.ts', 'second/a.ts'])
    expect(filesOf(project, '@/ax')).toEqual(['first/ax.ts'])
  })

  it('is chosen by the text before its star, not by the length of the pattern', () => {
    const config = pathsOf({ '*-very-long-suffix': ['./long/*'], '@/*': ['./short/*'] })
    const project = projectWith(config, ['short/a-very-long-suffix.ts', 'long/@/a.ts'])
    expect(filesOf(project, '@/a-very-long-suffix')).toEqual(['short/a-very-long-suffix.ts'])
  })

  it('is looked up with the part after # left out of the name', () => {
    const project = projectWith(pathsOf({ lib: ['./src/lib'] }), ['src/lib.ts'])
    expect(filesOf(project, 'lib#x')).toEqual(['src/lib.ts'])
  })

  it.each([
    { specifier: './x', from: 'app/page.tsx', file: 'app/x.ts' },
    { specifier: '../x', from: 'app/sub/page.tsx', file: 'app/x.ts' },
    { specifier: '.', from: 'app/page.tsx', file: 'app/index.ts' },
  ])('is not looked for by the relative specifier $specifier', ({ specifier, from, file }) => {
    const modules = ['app/x.ts', 'app/index.ts', 'src/x.ts', 'src/index.ts', 'x.ts']
    const project = projectWith(pathsOf({ '*': ['./src/*'] }), modules)
    expect(filesOf(project, specifier, from)).toEqual([file])
  })
})

describe('AC-nextjs-used-atoms-04: an absolute specifier, which only Turbopack sends to an alias', () => {
  it.each([
    { pattern: '/lib/*', target: './src/*', specifier: '/lib/card', file: 'src/card.ts' },
    { pattern: '/lib', target: './src/card', specifier: '/lib', file: 'src/card.ts' },
    { pattern: '*', target: './src/*', specifier: '/x', file: 'src/x.ts' },
  ])('follows the $pattern alias', ({ pattern, target, specifier, file }) => {
    const project = projectWith(pathsOf({ [pattern]: [target] }), [file])
    expect(filesOf(project, specifier)).toEqual([file])
  })

  it('is not looked for under baseUrl', () => {
    const project = projectWith({ compilerOptions: { baseUrl: './src' } }, ['src/x.ts'])
    expect(filesOf(project, '/x')).toEqual([])
  })

  it('is tried as written when no alias target is there', () => {
    const project = projectWith(pathsOf({ '*': ['./gone/*'] }), ['x.ts'])
    expect(filesOf(project, path.join(project.dir, 'x'))).toEqual(['x.ts'])
  })

  it('has the targets of its alias watched', () => {
    const config = pathsOf({ '/lib/*': ['./a/*', './b/*'] })
    const project = projectWith(config, ['b/card.ts'])
    const inputs = emptyInputs()
    const resolver = createResolver(project.dir, ['production'], inputs)
    resolver.resolve(path.join(project.dir, 'app/page.tsx'), '/lib/card', false)
    const watched = inputs.stems
      .values()
      .map(({ directory }) => directory)
      .toArray()
    expect(watched).toContain(path.join(project.dir, 'a'))
  })

  it('may be set by a config that cannot be read, unlike a relative one', () => {
    const project = projectWith({ extends: './gone' }, [])
    const from = path.join(project.dir, 'app/page.tsx')
    const isCausedByConfig = (specifier: string): boolean =>
      resolverOf(project).resolve(from, specifier, false).isConfigCause
    expect(isCausedByConfig('/lib/card')).toBe(true)
    expect(isCausedByConfig('./card')).toBe(false)
  })
})

describe('AC-nextjs-used-atoms-04: the targets of a paths entry', () => {
  it('take a source file ahead of a declaration file listed first', () => {
    const config = pathsOf({ lib: ['./types/lib.d.ts', './src/lib'] })
    const project = projectWith(config, ['types/lib.d.ts', 'src/lib.ts'])
    expect(filesOf(project, 'lib')).toEqual(['src/lib.ts'])
  })

  it.each([
    { where: 'as written', paths: { 'models/*': ['./types/*.d.ts'] } },
    { where: 'after a source target', paths: { 'models/*': ['./types/*.d.ts', './gone/*'] } },
  ])('give a declaration file when it is all there is, listed $where', ({ paths }) => {
    const project = projectWith(pathsOf(paths), ['types/user.d.ts'])
    expect(filesOf(project, 'models/user')).toEqual(['types/user.d.ts'])
  })

  it('give a package of that name before a declaration file', () => {
    const config = pathsOf({ lib: ['./types/lib.d.ts'] })
    const project = projectWith(config, ['types/lib.d.ts', 'node_modules/lib/index.js'])
    expect(filesOf(project, 'lib')).toEqual(['node_modules/lib/index.js'])
  })

  it.each(['./src/lib.ts', './a.d.b/lib'])('keep %s, which is no declaration file', (target) => {
    const file = target.endsWith('.ts') ? target.slice(2) : `${target.slice(2)}.ts`
    const project = projectWith(pathsOf({ lib: [target] }), [file, 'node_modules/lib/index.js'])
    expect(filesOf(project, 'lib')).toEqual([file])
  })

  it('are read only from a list, and only the strings in it', () => {
    const asString = projectWith({ compilerOptions: { paths: { lib: './src/lib' } } }, [
      'src/lib.ts',
    ])
    expect(filesOf(asString, 'lib')).toEqual([])
    const withNull = projectWith({ compilerOptions: { paths: { '@/*': [false, './*'] } } }, [
      'x.ts',
    ])
    expect(filesOf(withNull, '@/x')).toEqual(['x.ts'])
  })

  it.each([
    { form: 'a star', paths: { '@/*': ['./lib/*/'] }, specifier: '@/ui' },
    { form: 'an exact key', paths: { '@ui': ['./lib/ui/'] }, specifier: '@ui' },
    { form: '${configDir}', paths: { '@ui': ['${configDir}/lib/ui/'] }, specifier: '@ui' },
    { form: 'a .. target', paths: { '@ui': ['./lib/sub/../ui/'] }, specifier: '@ui' },
  ])('name a directory when they end in a slash, with $form', ({ paths, specifier }) => {
    const project = projectWith(pathsOf(paths), ['lib/ui.ts', 'lib/ui/index.ts'])
    expect(filesOf(project, specifier)).toEqual(['lib/ui/index.ts'])
  })

  it.each([
    { specifier: '@/one', file: 'lib/one.ts' },
    { specifier: '@/f.js', file: 'lib/f.js' },
    { specifier: '@/ui/index.js', file: 'lib/ui/index.js' },
  ])(
    'give the file $file when it is what is left and they end in a slash',
    ({ specifier, file }) => {
      const project = projectWith(pathsOf({ '@/*': ['./lib/*/'] }), [file])
      expect(filesOf(project, specifier)).toEqual([file])
    },
  )

  it.each([
    { after: 'a later target', paths: { lib: ['./ui/', './other'] }, file: 'other.ts' },
    {
      after: 'the package of that name',
      paths: { lib: ['./ui/'] },
      file: 'node_modules/lib/index.js',
    },
  ])('give the file only after $after, when they end in a slash', ({ paths, file }) => {
    const project = projectWith(pathsOf(paths), ['ui.ts', file])
    expect(filesOf(project, 'lib')).toEqual([file])
  })

  it.each([
    { target: './', from: 'app/page.tsx' },
    { target: './', from: 'page.tsx' },
    { target: '/', from: 'app/page.tsx' },
  ])('can be $target alone, for an import in $from', ({ target, from }) => {
    const config = pathsOf({ root: [target] })
    const project = projectWith(config, ['index.ts'])
    expect(filesOf(project, 'root', from)).toEqual(target === '/' ? [] : ['index.ts'])
  })

  it('that end in a slash have both the directory and the files beside it watched', () => {
    const project = projectWith(pathsOf({ '@/*': ['./lib/*/'] }), ['lib/ui/readme.txt'])
    const inputs = emptyInputs()
    const resolver = createResolver(project.dir, ['production'], inputs)
    resolver.resolve(path.join(project.dir, 'app/page.tsx'), '@/ui', false)
    const watched = inputs.stems
      .values()
      .map(({ directory, stem }) => `${path.relative(project.dir, directory)}:${stem}`)
      .toArray()
    expect(watched).toEqual(expect.arrayContaining(['lib:ui', 'lib/ui:index']))
  })

  it('come before baseUrl, and are relative to it', () => {
    const config = pathsOf({ 'ui/*': ['./a/*'] }, { baseUrl: './src' })
    const project = projectWith(config, ['src/a/x.ts', 'src/ui/x.ts'])
    expect(filesOf(project, 'ui/x')).toEqual(['src/a/x.ts'])
  })

  it('come before the package of the same name, which is tried when they are gone', () => {
    const config = pathsOf({ kit: ['./local/kit'] })
    const aliased = projectWith(config, ['local/kit.ts', 'node_modules/kit/index.js'])
    expect(filesOf(aliased, 'kit')).toEqual(['local/kit.ts'])
    const gone = projectWith(config, ['node_modules/kit/index.js'])
    expect(filesOf(gone, 'kit')).toEqual(['node_modules/kit/index.js'])
  })

  it('name a directory for a specifier that ends in a slash, as on Turbopack', () => {
    const project = projectWith(pathsOf({ '@/*': ['./*'] }), ['ui.ts', 'ui/index.ts'])
    expect(filesOf(project, '@/ui/')).toEqual(['ui/index.ts'])
    expect(filesOf(project, '@/ui')).toEqual(['ui.ts'])
  })

  it('are followed by baseUrl, then by the specifier as written', () => {
    const config = pathsOf({ 'ui/*': ['./gone/*'] }, { baseUrl: './src' })
    const project = projectWith(config, ['src/ui/x.ts', 'node_modules/kit/index.js'])
    expect(filesOf(project, 'ui/x')).toEqual(['src/ui/x.ts'])
    expect(filesOf(project, 'kit')).toEqual(['node_modules/kit/index.js'])
  })

  it.each(['with # in it', 'with ? in it'])('are found in a project directory %s', (name) => {
    const project = createProject({ 'ui/x.ts': '', 'tsconfig.json': JSON.stringify(ALIAS) }, name)
    try {
      expect(filesOf(project, '@/ui/x')).toEqual(['ui/x.ts'])
    } finally {
      project.remove()
    }
  })
})

describe('AC-nextjs-used-atoms-04: the options an extends chain leaves in effect', () => {
  it('come from the last config of a list that sets them', () => {
    const project = projectWith({ extends: ['./a.json', './b.json'] }, ['a/x.ts', 'b/x.ts'], {
      'a.json': pathsOf({ '@/*': ['./a/*'] }),
      'b.json': pathsOf({ '@/*': ['./b/*'] }),
    })
    expect(filesOf(project, '@/x')).toEqual(['b/x.ts'])
  })

  it('come from a config that two configs of a list extend, in the order of the list', () => {
    const project = projectWith({ extends: ['./a.json', './b.json'] }, ['a/x.ts', 'c/x.ts'], {
      'a.json': { extends: './c.json', ...pathsOf({ '@/*': ['./a/*'] }) },
      'b.json': { extends: './c.json' },
      'c.json': pathsOf({ '@/*': ['./c/*'] }),
    })
    expect(filesOf(project, '@/x')).toEqual(['c/x.ts'])
  })

  it('keep the paths of an extended config when the project sets null, as on Turbopack', () => {
    const config = '{ "extends": "./base.json", "compilerOptions": { "paths": null } }'
    const project = projectWith(config, ['x.ts'], { 'base.json': ALIAS })
    expect(filesOf(project, '@/x')).toEqual(['x.ts'])
  })

  it('are read from a circular chain once', () => {
    const project = projectWith({ extends: './base.json', ...ALIAS }, ['x.ts'], {
      'base.json': { extends: './tsconfig.json' },
    })
    expect(filesOf(project, '@/x')).toEqual(['x.ts'])
    expect(resolverOf(project).configProblems).toEqual([])
  })

  it.each([
    {
      option: 'paths',
      own: pathsOf({ '@/*': ['./own/*'] }),
      base: pathsOf({ '@/*': ['./base/*'] }),
    },
    {
      option: 'baseUrl',
      own: { compilerOptions: { baseUrl: './own' } },
      base: { compilerOptions: { baseUrl: './base' } },
    },
  ])('take $option from the project over the one it extends', ({ option, own, base }) => {
    const project = projectWith({ extends: './base.json', ...own }, ['own/x.ts', 'base/x.ts'], {
      'base.json': base,
    })
    expect(filesOf(project, option === 'paths' ? '@/x' : 'x')).toEqual(['own/x.ts'])
  })

  it.each([
    { baseUrl: '${configDir}/src', file: 'src/x.ts' },
    { baseUrl: './src', file: 'cfg/src/x.ts' },
  ])('read baseUrl $baseUrl of an extended config from the right place', ({ baseUrl, file }) => {
    const project = projectWith({ extends: './cfg/base.json' }, ['src/x.ts', 'cfg/src/x.ts'], {
      'cfg/base.json': { compilerOptions: { baseUrl } },
    })
    expect(filesOf(project, 'x')).toEqual([file])
  })

  it('come from the file as named before the one with .json', () => {
    const project = projectWith({ extends: './base' }, ['a/x.ts', 'b/x.ts'], {
      base: pathsOf({ '@/*': ['./a/*'] }),
      'base.json': pathsOf({ '@/*': ['./b/*'] }),
    })
    expect(filesOf(project, '@/x')).toEqual(['a/x.ts'])
  })

  it.each([
    { name: 'missing', files: { 'a.json': { extends: './gone.json' } }, at: 'a.json' },
    {
      name: 'not JSON',
      files: { 'a.json': { extends: './b.json' }, 'b.json': '{ ' },
      at: 'b.json',
    },
    { name: 'missing, second in a list', files: { 'a.json': {} }, at: 'tsconfig.json' },
    {
      name: 'not JSON, second in a list',
      files: { 'a.json': {}, 'gone.json': '{ ' },
      at: 'gone.json',
    },
  ])('report a config further down the chain that is $name', ({ name, files, at }) => {
    const extended = name.endsWith('second in a list') ? ['./a.json', './gone.json'] : './a.json'
    const problems = resolverOf(projectWith({ extends: extended }, [], files)).configProblems
    expect(problems.map((problem) => problem.file)).toEqual([at])
  })

  it('leave a dependency out of what a broken config explains', () => {
    const project = projectWith({ extends: './gone' }, ['node_modules/kit/index.js'])
    const from = path.join(project.dir, 'node_modules/kit/index.js')
    expect(resolverOf(project).resolve(from, 'missing', false).isConfigCause).toBe(false)
  })

  it.each([
    ['a config that is null', 'null'],
    ['an extends that lists a number', '{ "extends": [5] }'],
    ['references that are a string', '{ "references": "./lib" }'],
    ['a reference that is null', '{ "references": [null] }'],
    ['a baseUrl that is an object', '{ "compilerOptions": { "baseUrl": {} } }'],
  ])('read %s without a problem', (_case, text) => {
    const project = projectWith(text, ['x.ts'])
    expect(resolverOf(project).configProblems).toEqual([])
    expect(filesOf(project, '../x')).toEqual(['x.ts'])
  })

  it('note the files an extends could name, so creating one is seen', () => {
    const project = projectWith({ extends: './base' }, [], { 'base/tsconfig.json': {} })
    const inputs = emptyInputs()
    createResolver(project.dir, ['production'], inputs)
    expect(inputs.files).toContain(path.join(project.dir, 'base.json'))
  })

  it('watch the fallback targets of an alias that begins with a dot', () => {
    const project = projectWith(pathsOf({ '.app/*': ['./a/*', './b/*'] }), ['b/x.ts'])
    const inputs = emptyInputs()
    const resolver = createResolver(project.dir, ['production'], inputs)
    resolver.resolve(path.join(project.dir, 'app/page.tsx'), '.app/x', false)
    const watched = inputs.stems
      .values()
      .map(({ directory }) => directory)
      .toArray()
    expect(watched).toContain(path.join(project.dir, 'a'))
  })

  it('are relative to the project when its own config is a symbolic link', () => {
    const project = projectWith('', ['x.ts', 'shared/x.ts'], { 'shared/next.json': ALIAS })
    linkConfig(project, 'tsconfig.json', 'shared/next.json')
    expect(filesOf(project, '@/x')).toEqual(['x.ts'])
  })

  it('are relative to the linked file when an extended config is one, as on Turbopack', () => {
    const project = projectWith({ extends: './base.json' }, ['x.ts', 'shared/x.ts'], {
      'shared/next.json': ALIAS,
    })
    linkConfig(project, 'base.json', 'shared/next.json')
    expect(filesOf(project, '@/x')).toEqual(['shared/x.ts'])
  })
})

describe('AC-nextjs-used-atoms-04: the options Next.js does not read', () => {
  it('a referenced project does not change what an alias means in its files', () => {
    const config = { ...ALIAS, references: [{ path: './lib' }] }
    const project = projectWith(config, ['x.ts', 'lib/src/x.ts'], {
      'lib/tsconfig.json': pathsOf({ '@/*': ['./src/*'] }),
    })
    expect(filesOf(project, '@/x', 'lib/a.ts')).toEqual(['x.ts'])
  })

  it('a referenced config beside the project config leaves its aliases in place', () => {
    const config = { ...ALIAS, references: [{ path: './tsconfig.node.json' }] }
    const project = projectWith(config, ['x.ts'], { 'tsconfig.node.json': {} })
    expect(filesOf(project, '@/x')).toEqual(['x.ts'])
  })

  it('a referenced config that is missing or not JSON is no problem', () => {
    const config = { ...ALIAS, references: [{ path: './gone' }, { path: './bad.json' }] }
    const project = projectWith(config, ['x.ts'], { 'bad.json': '{ "compilerOptions": ' })
    expect(resolverOf(project).configProblems).toEqual([])
    expect(filesOf(project, '@/x')).toEqual(['x.ts'])
  })

  it('rootDirs does not join two directories', () => {
    const config = { compilerOptions: { rootDirs: ['.', './generated'] } }
    expect(filesOf(projectWith(config, ['generated/ui/x.ts']), '../ui/x')).toEqual([])
  })
})

describe('AC-nextjs-used-atoms-04: a config that holds no option is read, not reported', () => {
  it.each([
    ['empty', ''],
    ['white space', ' \n\t\n'],
    ['a comment', '// nothing yet\n'],
    ['a byte order mark', '\u{FEFF}'],
    ['an empty object', '{}'],
  ])('%s, as the project config and as an extended one', (_case, text) => {
    const alone = projectWith(text, ['ui/x.ts'])
    expect(resolverOf(alone).configProblems).toEqual([])
    expect(filesOf(alone, '../ui/x')).toEqual(['ui/x.ts'])

    const extending = projectWith({ extends: './base', ...ALIAS }, ['ui/x.ts'], {
      'base.json': text,
    })
    expect(resolverOf(extending).configProblems).toEqual([])
    expect(filesOf(extending, '@/ui/x')).toEqual(['ui/x.ts'])
  })
})

describe('AC-nextjs-used-atoms-04: the file an extends names', () => {
  it.each([
    {
      by: 'its tsconfig.json, whatever its main',
      value: 'cfg',
      manifest: { main: './index.js' },
      file: 'tsconfig.json',
    },
    { by: 'its main', value: 'cfg', manifest: { main: './base.json' }, file: 'base.json' },
    {
      by: 'its tsconfig field',
      value: 'cfg',
      manifest: { tsconfig: './next.json' },
      file: 'next.json',
    },
    { by: 'a path with no extension', value: 'cfg/next', manifest: {}, file: 'next.json' },
    {
      by: 'its exports',
      value: 'cfg/next',
      manifest: { exports: { './next': './base.json' } },
      file: 'base.json',
    },
  ])('is, for a package, the one named by $by', ({ value, manifest, file }) => {
    const project = projectWith({ extends: value }, ['x.ts'])
    project.install('cfg', {
      'package.json': JSON.stringify({ name: 'cfg', version: '1.0.0', ...manifest }),
      'index.js': '',
      [file]: aliasUp('../..'),
    })
    expect(resolverOf(project).configProblems).toEqual([])
    expect(filesOf(project, '@/x')).toEqual(['x.ts'])
  })

  it('is found for a package installed after an earlier read did not find it', () => {
    const project = projectWith({ extends: 'cfg' }, ['x.ts'])
    expect(resolverOf(project).configProblems).toHaveLength(1)
    project.install('cfg', {
      'package.json': '{ "name": "cfg" }',
      'tsconfig.json': aliasUp('../..'),
    })
    expect(resolverOf(project).configProblems).toEqual([])
    expect(filesOf(project, '@/x')).toEqual(['x.ts'])
  })

  // A lenient reading: both bundlers refuse a directory here, so their build stops by itself.
  it('is read from the tsconfig.json of a directory with no file of that name beside it', () => {
    const project = projectWith({ extends: './cfg' }, ['x.ts'], {
      'cfg/tsconfig.json': aliasUp('..'),
    })
    expect(resolverOf(project).configProblems).toEqual([])
    expect(filesOf(project, '@/x')).toEqual(['x.ts'])
  })
})

describe('AC-nextjs-used-atoms-04: white space that TypeScript reads and JSON does not', () => {
  const spaces =
    '\v\f\u{85}\u{A0}\u{1680}\u{2000}\u{200B}\u{2028}\u{2029}\u{202F}\u{205F}\u{3000}\u{FEFF}'

  it.each([...spaces].map((space) => ({ code: space.codePointAt(0)!.toString(16), space })))(
    'is white space between tokens: U+$code',
    ({ space }) => {
      const text = `{${space}"compilerOptions":${space}{ "paths": { "@/*": ["./*",${space}] } } }`
      const project = projectWith(text, ['x.ts'])
      expect(resolverOf(project).configProblems).toEqual([])
      expect(filesOf(project, '@/x')).toEqual(['x.ts'])
    },
  )

  it('stays as written inside a string, after an escaped quote too', () => {
    const config = pathsOf({ '@/*': ['./a"\u{A0}b/*'] })
    expect(filesOf(projectWith(config, ['a"\u{A0}b/x.ts']), '@/x')).toEqual(['a"\u{A0}b/x.ts'])
  })
})

describe('AC-nextjs-used-atoms-04: where a comment in a config ends', () => {
  it.each([
    ['a line feed', '\n'],
    ['a carriage return', '\r'],
    ['a carriage return and a line feed', '\r\n'],
    ['a line separator', '\u{2028}'],
    ['a paragraph separator', '\u{2029}'],
  ])('a line comment ends at %s', (_name, end) => {
    const options = '"compilerOptions": { "paths": { "@/*": ["./*"] } }'
    const text = ['// first', '{', '// second', options, '}'].join(end)
    const project = projectWith(text, ['x.ts'])
    expect(resolverOf(project).configProblems).toEqual([])
    expect(filesOf(project, '@/x')).toEqual(['x.ts'])
  })

  const OPEN = `${JSON.stringify(ALIAS)} /* open`

  it.each([
    { where: 'the project config', config: OPEN, files: {}, at: 'tsconfig.json' },
    {
      where: 'an extended config',
      config: { extends: './base.json' },
      files: { 'base.json': OPEN },
      at: 'base.json',
    },
    { where: 'a file that holds nothing else', config: '/* open', files: {}, at: 'tsconfig.json' },
  ])('a block comment left open makes $where unreadable', ({ config, files, at }) => {
    const problems = resolverOf(projectWith(config, [], files)).configProblems
    expect(problems).toEqual([
      expect.objectContaining({
        file: at,
        text: expect.stringContaining('could not be read as JSON') as unknown,
      }),
    ])
  })
})

describe('AC-nextjs-used-atoms-04: a stylesheet reads the same aliases', () => {
  it('an @import through an alias of an extended config beside a directory of that name is followed', async () => {
    const project = projectWith({ extends: './base' }, [], {
      'base.json': ALIAS,
      'base/readme.txt': 'notes\n',
      'app/page.tsx': "import './page.css'\n\nexport default function Page() {\n  return null\n}\n",
      'app/page.css': "@import '@/styles/card.css';\n",
      'styles/card.css': '.card { color: red }\n',
    })
    const { record } = await runAndRead(project)
    expect(Object.keys(record.files)).toContain('styles/card.css')
  })
})

/**
 * The stylesheets the record holds for a page whose sheet imports `url`.
 */
async function stylesheetsOf(
  url: string,
  paths: Record<string, string[]>,
  files: Record<string, string>,
): Promise<string[]> {
  const project = projectWith(pathsOf(paths), [], {
    'app/page.tsx': "import './page.css'\n\nexport default function Page() {\n  return null\n}\n",
    'app/page.css': `@import '${url}';\n`,
    ...files,
  })
  const { record } = await runAndRead(project)
  return Object.keys(record.files).filter((file) => file.endsWith('.css'))
}

describe('AC-nextjs-used-atoms-04: what a stylesheet @import reaches', () => {
  const CARD = '.card { color: red }\n'

  it('follows a later target of an alias', async () => {
    const found = await stylesheetsOf(
      '@/card.css',
      { '@/*': ['./a/*', './b/*'] },
      { 'b/card.css': CARD },
    )
    expect(found).toContain('b/card.css')
  })

  it('follows an alias before the package of the same name', async () => {
    const found = await stylesheetsOf(
      'kit/sheet.css',
      { 'kit/sheet.css': ['./local.css'] },
      { 'local.css': CARD, 'node_modules/kit/sheet.css': CARD },
    )
    expect(found).toContain('local.css')
    expect(found).not.toContain('node_modules/kit/sheet.css')
  })

  it('follows a bare file name to the file beside the sheet', async () => {
    const found = await stylesheetsOf('a.css', {}, { 'app/a.css': CARD })
    expect(found).toContain('app/a.css')
  })
})
