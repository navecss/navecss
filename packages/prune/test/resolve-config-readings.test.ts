/**
 * A package `extends` can name two files: TypeScript's reading, which Next.js's webpack build uses,
 * and Turbopack's, which takes `main` or the `exports` entry under `require` or `node` first. When
 * the two differ the plugin follows both, since reading one file too many is safe.
 */
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Project } from './helpers/project.ts'

import { resolverConfigs } from '../src/config-chain.ts'
import { createResolver } from '../src/resolve.ts'
import { runAndRead, scratchProjects } from './helpers/graph-fixture.ts'

const make = scratchProjects()

/**
 * A config that sends `@/*` to the directory `name` of the project.
 */
const aliasTo = (name: string): string =>
  JSON.stringify({ compilerOptions: { paths: { '@/*': [`../../${name}/*`] } } })

const BROKEN = '{ "compilerOptions": '

/**
 * A project that extends the package `cfg`, holding `manifest` and `files`, with a module `x` in
 * `a` and in `b`.
 */
function extending(
  value: string | string[],
  manifest: object,
  files: Record<string, string>,
): Project {
  const project = make({
    'tsconfig.json': JSON.stringify({ extends: value }),
    'a/x.ts': '',
    'b/x.ts': '',
  })
  project.install('cfg', {
    'package.json': JSON.stringify({ name: 'cfg', version: '1.0.0', ...manifest }),
    ...files,
  })
  return project
}

function reading(project: Project): { files: string[]; problems: string[] } {
  const resolver = createResolver(project.dir, ['production'])
  const { files } = resolver.resolve(path.join(project.dir, 'app/page.tsx'), '@/x', false)
  return {
    files: files
      .map((file) => path.relative(project.dir, file).split(path.sep).join('/'))
      .toSorted((a, b) => a.localeCompare(b)),
    problems: resolver.configProblems.map((problem) => problem.file),
  }
}

const BOTH = { files: ['a/x.ts', 'b/x.ts'], problems: [] }
const only = (name: string): object => ({ files: [`${name}/x.ts`], problems: [] })

describe('AC-nextjs-used-atoms-04: a package extends the two bundlers read differently', () => {
  it.each([
    {
      name: 'main beside a tsconfig.json',
      value: 'cfg',
      manifest: { main: './a.json' },
      files: { 'a.json': aliasTo('a'), 'tsconfig.json': aliasTo('b') },
    },
    {
      name: 'an exports entry with a types condition',
      value: 'cfg/ts',
      manifest: { exports: { './ts': { types: './a.json', default: './b.json' } } },
      files: { 'a.json': aliasTo('a'), 'b.json': aliasTo('b') },
    },
  ])('follows both files of $name', ({ value, manifest, files }) => {
    expect(reading(extending(value, manifest, files))).toEqual(BOTH)
  })

  it('lists both files among the configs it watches', () => {
    const files = { 'a.json': aliasTo('a'), 'tsconfig.json': aliasTo('b') }
    const project = extending('cfg', { main: './a.json' }, files)
    const root = path.join(project.dir, 'node_modules/cfg')
    const read = resolverConfigs(project.dir).map(({ file }) => file)
    expect(read).toContain(path.join(root, 'a.json'))
    expect(read).toContain(path.join(root, 'tsconfig.json'))
  })

  it.each(['require', 'node', 'default'])('reads one file under the %s condition', (condition) => {
    const exported =
      condition === 'default'
        ? { default: './a.json' }
        : { [condition]: './a.json', default: './b.json' }
    const files = { 'a.json': aliasTo('a'), 'b.json': aliasTo('b') }
    const project = extending('cfg/ts', { exports: { './ts': exported } }, files)
    expect(reading(project)).toEqual(only('a'))
  })

  it('does not take the import condition, which neither reads', () => {
    const exported = { import: './a.json', require: './b.json' }
    const files = { 'a.json': aliasTo('a'), 'b.json': aliasTo('b') }
    const project = extending('cfg/ts', { exports: { './ts': exported } }, files)
    expect(reading(project)).toEqual(only('b'))
  })

  it.each([
    {
      name: 'main is a script',
      manifest: { main: './index.js' },
      files: { 'index.js': 'module.exports = {}\n', 'tsconfig.json': aliasTo('b') },
      expected: 'b',
    },
    {
      name: 'tsconfig.json is not JSON',
      manifest: { main: './a.json' },
      files: { 'a.json': aliasTo('a'), 'tsconfig.json': BROKEN },
      expected: 'a',
    },
    {
      name: 'main is not JSON',
      manifest: { main: './a.json' },
      files: { 'a.json': BROKEN, 'tsconfig.json': aliasTo('b') },
      expected: 'b',
    },
    {
      name: 'a tsconfig field is all there is',
      manifest: { tsconfig: './a.json' },
      files: { 'a.json': aliasTo('a') },
      expected: 'a',
    },
  ])('reads the file that works when $name, with no problem', ({ manifest, files, expected }) => {
    expect(reading(extending('cfg', manifest, files))).toEqual(only(expected))
  })

  it('follows both files of a tsconfig.json with a no-break space and main', () => {
    const spaced = aliasTo('b').replace(':', ':\u{A0}')
    const files = { 'a.json': aliasTo('a'), 'tsconfig.json': spaced }
    expect(reading(extending('cfg', { main: './a.json' }, files))).toEqual(BOTH)
  })

  it('follows both files of a package named by a config the project extends', () => {
    const files = { 'a.json': aliasTo('a'), 'tsconfig.json': aliasTo('b') }
    const project = extending('./l.json', { main: './a.json' }, files)
    project.write({ 'l.json': JSON.stringify({ extends: 'cfg' }) })
    expect(reading(project)).toEqual(BOTH)
  })

  it('follows the file webpack reads of a package named by a list, which Turbopack skips', () => {
    const files = { 'a.json': aliasTo('a'), 'tsconfig.json': aliasTo('b') }
    const project = extending(['./l.json', 'cfg'], { main: './a.json' }, files)
    project.write({ 'l.json': '{}' })
    expect(reading(project)).toEqual(only('b'))
  })

  it('still resolves a relative import when neither reading can read the package', () => {
    const files = { 'a.json': BROKEN, 'tsconfig.json': BROKEN }
    const project = extending('cfg', { main: './a.json' }, files)
    const resolver = createResolver(project.dir, ['production'])
    const from = path.join(project.dir, 'app/page.tsx')
    expect(resolver.resolve(from, '../a/x', false).files).toEqual([
      path.join(project.dir, 'a/x.ts'),
    ])
  })

  it('reports a package neither reading can read', () => {
    const files = { 'a.json': BROKEN, 'tsconfig.json': BROKEN }
    const project = extending('cfg', { main: './a.json' }, files)
    expect(reading(project).problems).toEqual(['node_modules/cfg/tsconfig.json'])
  })

  it('follows both for an @import in a stylesheet', async () => {
    const files = { 'a.json': aliasTo('a'), 'tsconfig.json': aliasTo('b') }
    const project = extending('cfg', { main: './a.json' }, files)
    project.write({
      'app/page.tsx': "import './page.css'\n\nexport default function Page() {\n  return null\n}\n",
      'app/page.css': "@import '@/card.css';\n",
      'a/card.css': '.a { color: red }\n',
      'b/card.css': '.b { color: red }\n',
    })
    const { record } = await runAndRead(project)
    expect(Object.keys(record.files)).toEqual(expect.arrayContaining(['a/card.css', 'b/card.css']))
  })
})
