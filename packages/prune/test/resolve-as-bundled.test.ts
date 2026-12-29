/**
 * The files the plugin reads for an import: which extension is tried first, what a specifier written
 * with an extension names, and where an absolute one starts. The rules come from `next build` on
 * Next.js 16.5.1, with Turbopack and with webpack: where the two agree on a file, it is read.
 */
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Project } from './helpers/project.ts'

import { emptyInputs } from '../src/resolution-inputs.ts'
import { createResolver } from '../src/resolve.ts'
import { scratchProjects } from './helpers/graph-fixture.ts'

const make = scratchProjects()

/**
 * A project whose `@/*` alias names its own directory, with an empty module at each of `modules`.
 */
function projectWith(modules: readonly string[], files: Record<string, string> = {}): Project {
  return make({ ...Object.fromEntries(modules.map((name) => [name, ''])), ...files })
}

function filesOf(project: Project, specifier: string, from = 'app/page.tsx'): string[] {
  const resolver = createResolver(project.dir, ['production'])
  const { files } = resolver.resolve(path.join(project.dir, from), specifier, false)
  return files
    .map((file) => path.relative(project.dir, file).split(path.sep).join('/'))
    .toSorted((a, b) => a.localeCompare(b))
}

describe('a specifier with no extension', () => {
  // Where the bundlers disagree (`.js` beside `.ts`, `.tsx` or `.jsx`; `.mjs` beside those), these
  // rows hold what the plugin reads, not what both take.
  it.each([
    { taken: 'tsx', beside: ['js', 'jsx', 'mjs', 'mts', 'cts', 'cjs', 'json'] },
    { taken: 'ts', beside: ['js', 'jsx', 'mts', 'cts', 'cjs', 'json'] },
    { taken: 'js', beside: ['jsx', 'mjs', 'cjs', 'json'] },
    { taken: 'jsx', beside: ['mjs', 'cjs', 'json'] },
    { taken: 'mjs', beside: ['cjs', 'json'] },
  ])('names the .$taken file alone beside $beside', ({ taken, beside }) => {
    for (const other of beside) {
      const project = projectWith([`ui/x.${taken}`, `ui/x.${other}`])
      expect(filesOf(project, '@/ui/x'), other).toEqual([`ui/x.${taken}`])
      expect(filesOf(project, '../ui/x'), other).toEqual([`ui/x.${taken}`])
    }
  })

  // A bundler's list of extensions can be changed. In these pairs the order with TypeScript files
  // first picks another file than the default one, so both are read.
  it.each([
    { first: 'tsx', second: 'ts' },
    { first: 'js', second: 'mts' },
    { first: 'js', second: 'cts' },
    { first: 'jsx', second: 'mts' },
    { first: 'jsx', second: 'cts' },
    { first: 'mjs', second: 'mts' },
    { first: 'mjs', second: 'cts' },
    { first: 'json', second: 'mts' },
    { first: 'json', second: 'cts' },
    { first: 'json', second: 'cjs' },
  ])('names both the .$first and the .$second file', ({ first, second }) => {
    const project = projectWith([`ui/x.${first}`, `ui/x.${second}`])
    const both = [`ui/x.${first}`, `ui/x.${second}`].toSorted((a, b) => a.localeCompare(b))
    expect(filesOf(project, '@/ui/x')).toEqual(both)
    expect(filesOf(project, '../ui/x')).toEqual(both)
  })

  it('names the index files of a directory by the same rule', () => {
    const project = projectWith(['ui/index.ts', 'ui/index.tsx'])
    expect(filesOf(project, '@/ui')).toEqual(['ui/index.ts', 'ui/index.tsx'])
  })

  it('names a .mts file at an earlier alias target and the later target both bundlers take', () => {
    const project = projectWith(['a/x.mts', 'b/x.ts'], {
      'tsconfig.json': JSON.stringify({
        compilerOptions: { paths: { '@/*': ['./a/*', './b/*'] } },
      }),
    })
    expect(filesOf(project, '@/x')).toEqual(['a/x.mts', 'b/x.ts'])
  })
})

describe('a specifier written with a JavaScript extension', () => {
  it.each([
    { written: 'js', beside: 'ts' },
    { written: 'js', beside: 'tsx' },
    { written: 'jsx', beside: 'tsx' },
    { written: 'mjs', beside: 'mts' },
    { written: 'cjs', beside: 'cts' },
  ])(
    'names the .$written file, and the .$beside file webpack can be set to take is read too',
    ({ written, beside }) => {
      const project = projectWith([`ui/x.${written}`, `ui/x.${beside}`])
      const both = [`ui/x.${written}`, `ui/x.${beside}`]
      expect(filesOf(project, `@/ui/x.${written}`)).toEqual(both)
      expect(filesOf(project, `../ui/x.${written}`)).toEqual(both)
    },
  )

  it('names the TypeScript file when it is the only one', () => {
    expect(filesOf(projectWith(['ui/x.ts']), '@/ui/x.js')).toEqual(['ui/x.ts'])
  })

  it('names the JavaScript file in a dependency, by a path, main or exports', () => {
    const project = projectWith([])
    const modules = { 'in.js': '', 'in.ts': '' }
    project.install('by-main', {
      ...modules,
      'package.json': JSON.stringify({ name: 'by-main', main: './in.js' }),
    })
    project.install('by-exports', {
      ...modules,
      'package.json': JSON.stringify({ name: 'by-exports', exports: './in.js' }),
    })
    expect(filesOf(project, './in.js', 'node_modules/by-main/index.js')).toContain(
      'node_modules/by-main/in.js',
    )
    expect(filesOf(project, 'by-main')).toContain('node_modules/by-main/in.js')
    expect(filesOf(project, 'by-exports')).toContain('node_modules/by-exports/in.js')
  })

  it('counts the problems of both files', () => {
    const project = projectWith(['ui/x.js', 'ui/x.ts'])
    const resolver = createResolver(project.dir, ['production'])
    const { files, filesInMode } = resolver.resolve(
      path.join(project.dir, 'app/page.tsx'),
      '@/ui/x.js',
      false,
    )
    expect(filesInMode).toEqual(files)
    expect(files).toHaveLength(2)
  })
})

describe('an absolute specifier', () => {
  it.each([
    { specifier: '/card', file: 'card.js' },
    { specifier: '/card.js', file: 'card.js' },
    { specifier: '/ui/card', file: 'ui/card.tsx' },
    { specifier: '/ui', file: 'ui/index.js' },
    { specifier: '/ui/', file: 'ui/index.js' },
    { specifier: '/card?raw', file: 'card.js' },
    { specifier: '/styles/a.css', file: 'styles/a.css' },
  ])('$specifier names $file in the project', ({ specifier, file }) => {
    expect(filesOf(projectWith([file]), specifier)).toEqual([file])
  })

  it('names a file in the project from a dependency', () => {
    const project = projectWith(['card.js', 'node_modules/dep/index.js'])
    expect(filesOf(project, '/card', 'node_modules/dep/index.js')).toEqual(['card.js'])
  })

  it('names a file in the project when the target of its alias is not there', () => {
    const project = projectWith(['card.js'], {
      'tsconfig.json': JSON.stringify({ compilerOptions: { paths: { '/*': ['./gone/*'] } } }),
    })
    expect(filesOf(project, '/card')).toEqual(['card.js'])
  })

  it('names the file in the project ahead of the file at the same path on the disk', () => {
    const onDisk = projectWith(['card.js'])
    const inProject = `${onDisk.dir.slice(1)}/card.js`
    const project = projectWith([inProject])
    expect(filesOf(project, `${onDisk.dir}/card.js`)).toEqual([inProject])
  })

  it('has its place on the disk watched', () => {
    const elsewhere = projectWith([])
    const inputs = emptyInputs()
    const project = projectWith([])
    const resolver = createResolver(project.dir, ['production'], inputs)
    resolver.resolve(path.join(project.dir, 'app/page.tsx'), `${elsewhere.dir}/later`, false)
    expect(inputs.stems.values().toArray()).toContainEqual({
      directory: elsewhere.dir,
      stem: 'later',
    })
  })

  it('is not looked for above the project', () => {
    const project = projectWith([])
    expect(filesOf(project, `/${path.basename(project.dir)}/package.json`)).toEqual([])
  })

  it.each([
    { importer: 'the project', from: 'app/page.tsx' },
    { importer: 'a dependency', from: 'node_modules/dep/index.js' },
  ])('from $importer has its place in the project watched', ({ from }) => {
    const project = projectWith([])
    const inputs = emptyInputs()
    const resolver = createResolver(project.dir, ['production'], inputs)
    resolver.resolve(path.join(project.dir, from), '/ui/card', false)
    const watched = inputs.stems
      .values()
      .map(({ directory, stem }) => `${path.relative(project.dir, directory)}:${stem}`)
      .toArray()
    expect(watched).toContain('ui:card')
  })
})

describe('a specifier that opens with # or ?', () => {
  it.each(['#later', '?later'])('%s is not read as an empty name before a query', (specifier) => {
    const project = projectWith([], {
      'tsconfig.json': JSON.stringify({ compilerOptions: { paths: { '*': ['./src/*'] } } }),
    })
    const inputs = emptyInputs()
    const resolver = createResolver(project.dir, ['production'], inputs)
    resolver.resolve(path.join(project.dir, 'app/page.tsx'), specifier, false)
    const watched = inputs.stems.values().toArray()
    expect(watched).not.toContainEqual({ directory: project.dir, stem: 'src' })
  })
})
