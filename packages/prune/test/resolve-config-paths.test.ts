/**
 * Where the project's config sends an import: the plugin applies `paths` and `baseUrl` itself, so
 * each row holds one rule of how Next.js 16.5.1 reads them. A row whose bundlers disagree says
 * which one it follows.
 */
import { rmSync, symlinkSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Project } from './helpers/project.ts'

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

  it('is the one that equals the specifier before any with a star', () => {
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
})

describe('AC-nextjs-used-atoms-04: the targets of a paths entry', () => {
  it('leave out a declaration file, which holds no code to bundle', () => {
    const config = pathsOf({ lib: ['./types/lib.d.ts', './src/lib'] })
    const project = projectWith(config, ['types/lib.d.ts', 'src/lib.ts'])
    expect(filesOf(project, 'lib')).toEqual(['src/lib.ts'])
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

  it('keep the paths of an extended config when the project sets null', () => {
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

  it('is the tsconfig.json of a directory with no file of that name beside it', () => {
    const project = projectWith({ extends: './cfg' }, ['x.ts'], {
      'cfg/tsconfig.json': aliasUp('..'),
    })
    expect(resolverOf(project).configProblems).toEqual([])
    expect(filesOf(project, '@/x')).toEqual(['x.ts'])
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
