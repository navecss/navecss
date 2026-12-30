/**
 * `typescript.tsconfigPath` in `next.config` names the config Next.js reads in place of the
 * project's `tsconfig.json`. `withNave()` hands it over, and the plugin reads the aliases from it.
 */
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Project } from './helpers/project.ts'

import { HANDOFF_VARIABLE, readHandoff } from '../src/handoff.ts'
import { withNave } from '../src/index.ts'
import { emptyInputs } from '../src/resolution-inputs.ts'
import { createResolver } from '../src/resolve.ts'
import { moduleSource, runAndRead, scratchProjects } from './helpers/graph-fixture.ts'

const make = scratchProjects()

/**
 * A config that sends `@/*` to `target`.
 */
const aliasTo = (target: string): string =>
  JSON.stringify({ compilerOptions: { paths: { '@/*': [`${target}/*`] } } })

function filesOf(project: Project, tsconfigPath: string): string[] {
  const resolver = createResolver(project.dir, ['production'], emptyInputs(), { tsconfigPath })
  const { files } = resolver.resolve(path.join(project.dir, 'app/page.tsx'), '@/x', false)
  return files.map((file) => path.relative(project.dir, file).split(path.sep).join('/'))
}

const MODULES = { 'a/x.ts': '', 'b/x.ts': '', 'cfg/b/x.ts': '' }

describe('the config typescript.tsconfigPath names', () => {
  it('is read in place of tsconfig.json', () => {
    const project = make({
      ...MODULES,
      'tsconfig.json': aliasTo('./a'),
      'tsconfig.build.json': aliasTo('./b'),
    })
    expect(filesOf(project, 'tsconfig.build.json')).toEqual(['b/x.ts'])
    expect(filesOf(project, './tsconfig.build.json')).toEqual(['b/x.ts'])
  })

  it('is read in place of jsconfig.json', () => {
    const project = make({
      ...MODULES,
      'jsconfig.json': aliasTo('./a'),
      'tsconfig.build.json': aliasTo('./b'),
    })
    expect(filesOf(project, 'tsconfig.build.json')).toEqual(['b/x.ts'])
  })

  it('has its targets start from its own directory', () => {
    const project = make({ ...MODULES, 'cfg/tsconfig.json': aliasTo('./b') })
    expect(filesOf(project, 'cfg/tsconfig.json')).toEqual(['cfg/b/x.ts'])
  })

  it('leaves jsconfig.json, and never tsconfig.json, when it is not there', () => {
    const project = make({
      ...MODULES,
      'tsconfig.json': aliasTo('./a'),
      'jsconfig.json': aliasTo('./b'),
    })
    expect(filesOf(project, 'gone.json')).toEqual(['b/x.ts'])
  })

  it('is the one a config problem names', () => {
    const project = make({ 'tsconfig.build.json': '{ "compilerOptions": ' })
    const resolver = createResolver(project.dir, ['production'], emptyInputs(), {
      tsconfigPath: 'tsconfig.build.json',
    })
    expect(resolver.configProblems.map((problem) => problem.file)).toEqual(['tsconfig.build.json'])
  })
})

/**
 * An app whose two configs send `@/*` to different directories, imported from a page and a
 * stylesheet.
 */
const app = (): Project =>
  make({
    'tsconfig.json': aliasTo('./a'),
    'tsconfig.build.json': aliasTo('./b'),
    'a/card.tsx': moduleSource('a/card.tsx', ['grid']),
    'b/card.tsx': moduleSource('b/card.tsx', ['flex']),
    'a/sheet.css': '',
    'b/sheet.css': '',
    'app/main.css': "@import '@/sheet.css';\n",
    'app/page.tsx': moduleSource('app/page.tsx', [], "import '@/card'\nimport './main.css'\n"),
  })

describe('the plugin, handed typescript.tsconfigPath', () => {
  it('keeps the atoms of the file behind its alias, and records the config', async () => {
    const { atoms, record } = await runAndRead(app(), { tsconfigPath: 'tsconfig.build.json' })
    expect(atoms).toContain('flex')
    expect(atoms).not.toContain('grid')
    expect(Object.keys(record.files)).toContain('tsconfig.build.json')
    expect(Object.keys(record.files)).not.toContain('tsconfig.json')
  })

  it('follows its alias from a stylesheet', async () => {
    const { record } = await runAndRead(app(), { tsconfigPath: 'tsconfig.build.json' })
    expect(record.stylesheets).toContain('b/sheet.css')
    expect(record.stylesheets).not.toContain('a/sheet.css')
  })

  it('reads tsconfig.json when it is handed none', async () => {
    const { atoms, record } = await runAndRead(app())
    expect(atoms).toContain('grid')
    expect(atoms).not.toContain('flex')
    expect(record.stylesheets).toContain('a/sheet.css')
  })
})

describe('withNave()', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('hands over the path', () => {
    vi.stubEnv(HANDOFF_VARIABLE, '')
    withNave({ typescript: { tsconfigPath: 'cfg/tsconfig.json' } })
    expect(readHandoff()?.tsconfigPath).toBe('cfg/tsconfig.json')
  })

  it.each([
    { name: 'sets none', config: { typescript: {} } },
    { name: 'has no typescript key', config: {} },
  ])('hands over no path for a config that $name', ({ config }) => {
    vi.stubEnv(HANDOFF_VARIABLE, '')
    withNave(config)
    expect(readHandoff()).not.toHaveProperty('tsconfigPath')
  })

  // eslint-disable-next-line unicorn/no-null -- a config can hold it, and Next.js accepts it
  it.each(['', null])(
    'hands over none for %j, which Next.js reads as unset, from the wrapper and from webpack',
    (value) => {
      vi.stubEnv(HANDOFF_VARIABLE, '')
      const wrapped = withNave({ typescript: { tsconfigPath: value } }) as unknown as {
        webpack: (config: unknown, context: { dir: string }) => unknown
      }
      expect(readHandoff()).not.toHaveProperty('tsconfigPath')
      wrapped.webpack({}, { dir: '/work/apps/web' })
      expect(readHandoff()).not.toHaveProperty('tsconfigPath')
    },
  )

  it('is refused in a hand-off when it is not text', () => {
    vi.stubEnv(HANDOFF_VARIABLE, '{"options":{},"dir":"/a","distDir":".next","tsconfigPath":3}')
    expect(() => readHandoff()).toThrow(HANDOFF_VARIABLE)
  })

  it("hands it over from webpack's callback too", () => {
    vi.stubEnv(HANDOFF_VARIABLE, '')
    const wrapped = withNave({ typescript: { tsconfigPath: 'cfg/tsconfig.json' } }) as unknown as {
      webpack: (config: unknown, context: { dir: string }) => unknown
    }
    wrapped.webpack({}, { dir: '/work/apps/web' })
    expect(readHandoff()).toMatchObject({
      dir: '/work/apps/web',
      tsconfigPath: 'cfg/tsconfig.json',
    })
  })
})
