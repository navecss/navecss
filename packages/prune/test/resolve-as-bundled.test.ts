/**
 * The file an import names when both of Next.js's bundlers agree on it: which extension is tried
 * first, what a specifier written with an extension names, and where an absolute one starts. Each
 * row was measured on `next build`, with Turbopack and with webpack, on Next.js 16.5.1.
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
  it.each([
    { taken: 'tsx', beside: ['ts', 'jsx', 'mts', 'cts', 'cjs', 'json'] },
    { taken: 'ts', beside: ['jsx', 'mts', 'cts', 'cjs', 'json'] },
    { taken: 'js', beside: ['mjs', 'mts', 'cts', 'cjs', 'json'] },
    { taken: 'jsx', beside: ['mts', 'cts', 'cjs', 'json'] },
    { taken: 'mjs', beside: ['mts', 'cts', 'cjs', 'json'] },
    { taken: 'json', beside: ['mts', 'cts', 'cjs'] },
  ])('names the .$taken file beside $beside', ({ taken, beside }) => {
    for (const other of beside) {
      const project = projectWith([`ui/x.${taken}`, `ui/x.${other}`])
      expect(filesOf(project, '@/ui/x'), other).toEqual([`ui/x.${taken}`])
      expect(filesOf(project, '../ui/x'), other).toEqual([`ui/x.${taken}`])
    }
  })

  it('names the index file of a directory by the same order', () => {
    const project = projectWith(['ui/index.ts', 'ui/index.tsx'])
    expect(filesOf(project, '@/ui')).toEqual(['ui/index.tsx'])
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
