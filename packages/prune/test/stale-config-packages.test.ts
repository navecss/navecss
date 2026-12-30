/**
 * How a config or a stylesheet was found is recorded too: the link and the `package.json` of a
 * package a config extends, and the targets of an alias a stylesheet `@import` could have taken. A
 * change to one after the plugin ran stops the build, naming what changed.
 */
import { rmSync, symlinkSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Handoff } from '../src/handoff.ts'
import type { Project } from './helpers/project.ts'

import { writeBuildOutput } from './helpers/build-output.ts'
import { listen, NOTHING, runCheck } from './helpers/hook-run.ts'
import { makeProject, registerIsolation } from './helpers/plugin-fixtures.ts'
import { runAtomic } from './helpers/plugin-run.ts'
import { recordOf } from './helpers/project.ts'

registerIsolation()

const PAGE =
  "import { value } from '@/card'\n\nexport default function Page() {\n  return <div className={value} />\n}\n"

const moduleOf = (atom: string): string =>
  `import { cx } from '@navecss/core/cx'\n\nexport const value = cx('${atom}')\n`

const aliasTo = (...targets: string[]): string =>
  JSON.stringify({ compilerOptions: { paths: { '@/*': targets } } })

/**
 * Runs the plugin over the project and writes the CSS it left as the build's output.
 */
async function built(project: Project): Promise<void> {
  listen()
  const result = await runAtomic(project, [], { options: {} })
  writeBuildOutput(project, result.css)
}

/**
 * The first line the check printed, which names what changed.
 */
async function stoppedWith(project: Project): Promise<string> {
  const printed = await runCheck(project)
  expect(printed.error).toBeInstanceOf(Error)
  return printed.errors[0] ?? ''
}

/**
 * Puts a link to `target` at `node_modules/cfg`, in place of the one there.
 */
function linkPackage(project: Project, target: string): void {
  const link = path.join(project.dir, 'node_modules/cfg')
  rmSync(link, { force: true })
  symlinkSync(path.join(project.dir, target), link, 'dir')
}

/**
 * A project whose `tsconfig.json` extends `extended`, with a card in `a/` and one in `b/`, and the
 * package `cfg` linked from `store/one`.
 */
function projectExtending(extended: string, files: Record<string, string>): Project {
  const project = makeProject({
    'tsconfig.json': JSON.stringify({ extends: extended }),
    'a/card.ts': moduleOf('flex'),
    'b/card.ts': moduleOf('grid'),
    'app/page.tsx': PAGE,
    ...files,
  })
  linkPackage(project, 'store/one')
  return project
}

const TO_A = aliasTo('../../a/*')
const TO_B = aliasTo('../../b/*')

/**
 * The `package.json` of a package whose `exports` give `cfg/strict` as `file`.
 */
const manifestNaming = (file: string): string =>
  JSON.stringify({ name: 'cfg', exports: { './strict': file } })

const manifestsAmong = (files: string[]): string[] =>
  files
    .filter((file) => file.endsWith('cfg/package.json'))
    .toSorted((one, other) => one.localeCompare(other))

/**
 * The `package.json` files a run of the plugin declares to the bundler and records, relative to
 * the project, for a config package kept in `home` and linked from `node_modules`.
 */
async function manifestsOf(
  home: string,
  extra: Partial<Handoff>,
): Promise<{ readonly declared: string[]; readonly recorded: string[] }> {
  const project = projectExtending('cfg', {
    [`${home}/package.json`]: JSON.stringify({ name: 'cfg', main: './a.json' }),
    [`${home}/a.json`]: TO_A,
  })
  linkPackage(project, home)
  const { messages } = await runAtomic(project, [], { options: {}, ...extra })
  const declared = messages
    .filter(({ type }) => type === 'dependency')
    .map(({ file }) => path.relative(project.dir, file as string))
  return {
    declared: manifestsAmong(declared),
    recorded: manifestsAmong(Object.keys(recordOf(project).files)),
  }
}

// Directories below a dot-named one, which webpack is told of although it is given the project's.
const WORKSPACE = '.packages/cfg'
const INSTALLED = 'node_modules/.pnpm/cfg@1.0.0/node_modules/cfg'

describe('a package a config extends', () => {
  // On Linux, a file declared by its path through a link takes the page's own events away.
  it.each(['phase-development-server', 'phase-production-build'])(
    'has the package.json of a workspace package declared by its real path alone in %s',
    async (phase) => {
      const manifests = [`${WORKSPACE}/package.json`]
      const found = await manifestsOf(WORKSPACE, { phase })
      expect(found).toEqual({ declared: manifests, recorded: manifests })
    },
  )

  // An upgrade moves the link, which is seen only in what the path through it holds.
  it.each(['phase-development-server', 'phase-production-build'])(
    'has the package.json of an installed package declared through its link too in %s',
    async (phase) => {
      const manifests = [`${INSTALLED}/package.json`, 'node_modules/cfg/package.json']
      const found = await manifestsOf(INSTALLED, { phase })
      expect(found).toEqual({ declared: manifests, recorded: manifests })
    },
  )

  it.each([
    ['declared to next build', 'phase-production-build', [`${WORKSPACE}/package.json`]],
    ['recorded and not declared to next dev', 'phase-development-server', []],
  ])('has its package.json %s on webpack', async (_name, phase, declared) => {
    const found = await manifestsOf(WORKSPACE, { phase, isBundlerDir: true })
    expect(found).toEqual({ declared, recorded: [`${WORKSPACE}/package.json`] })
  })

  it.each(['cfg', 'cfg/tsconfig.json'])(
    'whose link moves to another version stops the build, for %s',
    async (extended) => {
      const manifest = JSON.stringify({ name: 'cfg' })
      const project = projectExtending(extended, {
        'store/one/package.json': manifest,
        'store/one/tsconfig.json': TO_A,
        'store/two/package.json': manifest,
        'store/two/tsconfig.json': TO_B,
      })
      await built(project)
      expect(recordOf(project).atoms).toEqual(['flex'])
      expect(await runCheck(project)).toEqual(NOTHING)

      linkPackage(project, 'store/two')

      expect(await stoppedWith(project)).toContain('withNave(): node_modules/cfg changed after')
      await built(project)
      expect(recordOf(project).atoms).toEqual(['grid'])
    },
  )

  it.each<[string, (name: string) => object]>([
    ['main', (name) => ({ main: name })],
    ['tsconfig', (name) => ({ tsconfig: name })],
    ['exports', (name) => ({ exports: { '.': name } })],
  ])('whose package.json names another file in %s stops the build', async (_field, fieldWith) => {
    const project = projectExtending('cfg', {
      'store/one/package.json': JSON.stringify(fieldWith('./a.json')),
      'store/one/a.json': TO_A,
      'store/one/b.json': TO_B,
    })
    await built(project)
    expect(recordOf(project).atoms).toEqual(['flex'])
    expect(await runCheck(project)).toEqual(NOTHING)

    project.write({ 'store/one/package.json': JSON.stringify(fieldWith('./b.json')) })

    expect(await stoppedWith(project)).toContain('store/one/package.json changed after')
  })

  it('that is given a package.json naming another file stops the build', async () => {
    const project = projectExtending('cfg', {
      'store/one/tsconfig.json': TO_A,
      'store/one/b.json': TO_B,
    })
    await built(project)
    expect(recordOf(project).atoms).toEqual(['flex'])
    expect(await runCheck(project)).toEqual(NOTHING)

    project.write({ 'store/one/package.json': JSON.stringify({ main: './b.json' }) })

    expect(await stoppedWith(project)).toContain('store/one/package.json changed after')
  })

  it('whose subdirectory has a package.json that names another file stops the build', async () => {
    const project = projectExtending('cfg/strict', {
      'store/one/package.json': JSON.stringify({ name: 'cfg' }),
      'store/one/strict/package.json': JSON.stringify({ main: '../a.json' }),
      'store/one/a.json': TO_A,
      'store/one/b.json': TO_B,
    })
    await built(project)
    expect(recordOf(project).atoms).toEqual(['flex'])

    project.write({ 'store/one/strict/package.json': JSON.stringify({ main: '../b.json' }) })

    expect(await stoppedWith(project)).toContain('store/one/strict/package.json changed after')
  })

  it('whose exports name another file for a subpath stops the build', async () => {
    const project = projectExtending('cfg/strict', {
      'store/one/package.json': manifestNaming('./a.json'),
      'store/one/a.json': TO_A,
      'store/one/b.json': TO_B,
    })
    await built(project)
    expect(recordOf(project).atoms).toEqual(['flex'])
    expect(await runCheck(project)).toEqual(NOTHING)

    project.write({ 'store/one/package.json': manifestNaming('./b.json') })

    expect(await stoppedWith(project)).toContain('store/one/package.json changed after')
  })

  it('whose nearer copy starts to offer the config stops the build', async () => {
    const project = projectExtending('./settings/base.json', {
      'settings/base.json': JSON.stringify({ extends: 'cfg/strict' }),
      'settings/node_modules/cfg/package.json': JSON.stringify({ name: 'cfg', exports: {} }),
      'settings/node_modules/cfg/b.json': aliasTo('../../../b/*'),
      'store/one/strict.json': TO_A,
    })
    await built(project)
    expect(recordOf(project)).toMatchObject({ atoms: ['flex'], problems: [] })
    expect(await runCheck(project)).toEqual(NOTHING)

    project.write({ 'settings/node_modules/cfg/package.json': manifestNaming('./b.json') })

    expect(await stoppedWith(project)).toContain('settings/node_modules/cfg/package.json changed')
    await built(project)
    expect(recordOf(project).atoms).toEqual(['grid'])
  })

  it('that another config extends is recorded in the same way', async () => {
    const manifest = JSON.stringify({ name: 'cfg' })
    const project = projectExtending('./base.json', {
      'base.json': JSON.stringify({ extends: 'cfg' }),
      'store/one/package.json': manifest,
      'store/one/tsconfig.json': TO_A,
      'store/two/package.json': manifest,
      'store/two/tsconfig.json': TO_B,
    })
    await built(project)

    linkPackage(project, 'store/two')

    expect(await stoppedWith(project)).toContain('withNave(): node_modules/cfg changed after')
  })

  it('that is installed after the plugin ran without it stops the build', async () => {
    const aliased = JSON.parse(aliasTo('./a/*')) as object
    const project = makeProject({
      'jsconfig.json': JSON.stringify({ extends: 'cfg', ...aliased }),
      'a/card.ts': moduleOf('flex'),
      'app/page.tsx': PAGE,
    })
    rmSync(path.join(project.dir, 'tsconfig.json'))
    await built(project)
    expect(await runCheck(project)).toEqual(NOTHING)

    project.install('cfg', { 'tsconfig.json': aliasTo('./b/*') })

    expect(await stoppedWith(project)).toContain('withNave(): node_modules/cfg changed after')
  })
})

const SHEET = '.card { color: red }\n'

/**
 * A project whose page's stylesheet imports `url`.
 */
const projectImporting = (url: string, files: Record<string, string>): Project =>
  makeProject({
    'tsconfig.json': aliasTo('./a/*', './b/*'),
    'app/page.tsx': `import './page.css'\n${moduleOf('flex')}`,
    'app/page.css': `@import '${url}';\n`,
    ...files,
  })

describe('a stylesheet a stylesheet imports', () => {
  it.each([
    {
      where: 'at an earlier target of its alias',
      url: '@/card.css',
      first: 'b/card.css',
      second: 'a/card.css',
      named: 'a/',
    },
    {
      where: 'beside the sheet, for a bare name',
      url: 'card.css',
      first: 'node_modules/card.css',
      second: 'app/card.css',
      named: 'app/',
    },
  ])('and that then appears $where stops the build', async ({ url, first, second, named }) => {
    const project = projectImporting(url, { [first]: SHEET })
    await built(project)
    expect(recordOf(project).stylesheets).toContain(first)
    expect(await runCheck(project)).toEqual(NOTHING)

    project.write({ [second]: SHEET })

    expect(await stoppedWith(project)).toContain(`withNave(): ${named} changed after`)
    await built(project)
    expect(recordOf(project).stylesheets).toContain(second)
  })

  it('from a package whose link moves to another version stops the build', async () => {
    const project = projectImporting('cfg/card.css', {
      'store/one/card.css': SHEET,
      'store/two/card.css': SHEET,
    })
    linkPackage(project, 'store/one')
    await built(project)
    expect(await runCheck(project)).toEqual(NOTHING)

    linkPackage(project, 'store/two')

    expect(await stoppedWith(project)).toContain('withNave(): node_modules/cfg changed after')
  })
})
