/**
 * An entry file that is a symbolic link to a file: a page, a layout, a file in `pages/`, `proxy`.
 * Both bundlers read it at its real path, so its imports resolve from that folder; they resolve
 * from each link's folder too, so nothing that shipped before goes missing. The file is read once,
 * under its real path; a link to a file whose name the graph does not read is read at the link.
 */
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Reading } from './helpers/linked-entries.ts'
import type { Project } from './helpers/project.ts'

import { writeBuildOutput } from './helpers/build-output.ts'
import { installNext, UNRESOLVED_TEXT } from './helpers/graph-fixture.ts'
import { listen, NOTHING, runCheck } from './helpers/hook-run.ts'
import { graphOf, readingOf, rendering, unreadable } from './helpers/linked-entries.ts'
import { makeProject, registerIsolation } from './helpers/plugin-fixtures.ts'
import { runAtomic } from './helpers/plugin-run.ts'
import { recordOf } from './helpers/project.ts'
import { link } from './helpers/symlinks.ts'

registerIsolation()

const PAGE = 'app/linked/page.jsx'
const TARGET = 'shared/linked.jsx'

const found = (reading: Partial<Reading>): Reading => ({
  atoms: [],
  pagesDynamicPackages: [],
  problems: [],
  stylesheets: [],
  ...reading,
})

/**
 * A package that lists `@navecss/core`, with the files of `more`.
 */
function navePackage(name: string, more: Record<string, string>): Record<string, string> {
  return {
    'package.json': JSON.stringify({
      dependencies: { '@navecss/core': '*' },
      main: 'index.js',
      name,
      type: 'module',
      version: '1.0.0',
    }),
    ...more,
  }
}

describe('a linked entry’s imports are read from the real file’s folder', () => {
  it('AC-layer-order-default-32: row a: a stylesheet, a module, a package and a paths alias are all found', async () => {
    const project = makeProject({
      'lib/alias.jsx': rendering('block'),
      'shared/part.jsx': rendering('gap'),
      'shared/s.css': '.s {\n  color: red;\n}\n',
      [TARGET]: rendering(
        'grid',
        "import './s.css'",
        "import './part'",
        "import '@/lib/alias'",
        "import 'dep'",
      ),
    })
    project.install('dep', navePackage('dep', { 'index.js': rendering('flex') }))
    link(project.dir, PAGE, TARGET)

    expect(await readingOf(project)).toEqual(
      found({ atoms: ['block', 'flex', 'gap', 'grid'], stylesheets: ['shared/s.css'] }),
    )
  })

  it('AC-layer-order-default-32: row b: a module beside the target and one beside the link are both read', async () => {
    const project = makeProject({
      'app/linked/part.jsx': rendering('block'),
      'shared/part.jsx': rendering('gap'),
      [TARGET]: rendering('grid', "import './part'"),
    })
    link(project.dir, PAGE, TARGET)

    expect(await readingOf(project)).toEqual(found({ atoms: ['block', 'gap', 'grid'] }))
  })

  it('AC-layer-order-default-32: row c: an import in neither folder is one problem, named by the real path', async () => {
    const project = makeProject({ [TARGET]: rendering('grid', "import './nowhere'") })
    link(project.dir, PAGE, TARGET)

    expect(await readingOf(project)).toEqual(
      found({ atoms: ['grid'], problems: [`${TARGET} | ${UNRESOLVED_TEXT}`] }),
    )
  })

  it('AC-layer-order-default-32: row d: a target another page imports too is read once, and its problem named by the real path', async () => {
    const project = makeProject({
      'app/other/page.jsx': rendering('flex', "import '../../shared/linked'"),
      [TARGET]: unreadable(),
    })
    link(project.dir, PAGE, TARGET)
    const { atoms, problems } = await readingOf(project)

    expect(atoms).toEqual(['flex'])
    expect(problems).toEqual([expect.stringMatching(/^shared\/linked\.jsx \| /u)])
    const graph = await graphOf(project)
    expect(graph.files.has(path.join(project.dir, PAGE))).toBe(false)
  })

  it.each(['shared/view', 'shared/view.es6'])(
    'AC-layer-order-default-32: row e: a page linked to %s, which a bundler builds, keeps its atoms',
    async (target) => {
      const project = makeProject({ [target]: rendering('grid') })
      link(project.dir, 'app/linked/page.js', target)

      expect(await readingOf(project)).toEqual(found({ atoms: ['grid'] }))
    },
  )

  it('AC-layer-order-default-32: row f: a chain of two links is read at the file at its end', async () => {
    const project = makeProject({
      'shared/part.jsx': rendering('gap'),
      [TARGET]: rendering('grid', "import './part'"),
    })
    link(project.dir, 'mid/page.jsx', TARGET)
    link(project.dir, PAGE, 'mid/page.jsx')

    expect(await readingOf(project)).toEqual(found({ atoms: ['gap', 'grid'] }))
  })

  it('AC-layer-order-default-32: row g: a linked page whose alias a broken tsconfig may set is one problem, the config', async () => {
    const project = makeProject({
      'tsconfig.json': '{ broken',
      [TARGET]: rendering('grid', "import '@/lib/x'"),
    })
    link(project.dir, PAGE, TARGET)

    const { problems } = await readingOf(project)

    expect(problems).toEqual([expect.stringMatching(/^tsconfig\.json \| /u)])
  })
})

/**
 * What reading a project below another directory finds, with a package `acme` that gives out `cx`
 * and that `keepFor` lists, once `place` has written its page.
 */
async function readingWithAcme(place: (project: Project) => void): Promise<Reading> {
  const project = makeProject({}, 'apps/web')
  const index = "export { cx } from '@navecss/core/cx'\nexport const size = 'grid'\n"
  project.install('acme', navePackage('acme', { 'index.js': index }))
  place(project)
  return readingOf(project, { keepFor: { acme: ['flex'] } })
}

describe('a linked entry’s imports are still read from each link’s folder', () => {
  it('AC-layer-order-default-33: row a: a target with no node_modules above it still finds next and react', async () => {
    const project = makeProject({}, 'apps/web')
    installNext(project)
    project.install('react', {
      'index.js': 'module.exports = {}\n',
      'package.json': JSON.stringify({ name: 'react', version: '19.0.0' }),
    })
    // pnpm runs the tests with a `NODE_PATH` that holds `next` and `react`, and the resolver reads
    // it, so only a package of the app's own shows where the import was looked for.
    project.install('of-the-app', { 'index.js': 'module.exports = {}\n' })
    const target = '../../shared/linked.jsx'
    project.write({
      [target]: rendering('grid', "import 'next/dynamic'", "import 'react'", "import 'of-the-app'"),
    })
    link(project.dir, PAGE, target)

    expect(await readingOf(project)).toEqual(found({ atoms: ['grid'] }))
  })

  it.each([
    ['its cx', 'cx', 1],
    ['another name', 'size', 0],
  ])(
    'AC-layer-order-default-33: a target with no node_modules above it that takes %s from a package keepFor lists reads as a real page does',
    async (_what, name, problems) => {
      const page = `import { ${name} } from 'acme'\n\nexport default function Shown() {\n  return <div title={String(${name})} />\n}\n`
      const target = '../../shared/linked.jsx'
      const real = await readingWithAcme((project) => project.write({ [PAGE]: page }))
      const linked = await readingWithAcme((project) => {
        project.write({ [target]: page })
        link(project.dir, PAGE, target)
      })

      expect(real.problems).toHaveLength(problems)
      expect(linked).toEqual(real)
    },
  )

  it('AC-layer-order-default-33: row b: a module only beside the link is read', async () => {
    const project = makeProject({
      'app/linked/part.jsx': rendering('gap'),
      [TARGET]: rendering('grid', "import './part'"),
    })
    link(project.dir, PAGE, TARGET)

    expect(await readingOf(project)).toEqual(found({ atoms: ['gap', 'grid'] }))
  })

  it('AC-layer-order-default-33: row c: two pages linked to one file each keep the module beside them', async () => {
    const project = makeProject({
      'app/one/part.jsx': rendering('gap'),
      'app/two/part.jsx': rendering('block'),
      [TARGET]: rendering('grid', "import './part'"),
    })
    link(project.dir, 'app/one/page.jsx', TARGET)
    link(project.dir, 'app/two/page.jsx', TARGET)

    expect(await readingOf(project)).toEqual(found({ atoms: ['block', 'gap', 'grid'] }))
  })

  it('AC-layer-order-default-33: row d: the module beside the link is read although the target has one of that name', async () => {
    const project = makeProject({
      'app/linked/part.jsx': rendering('block'),
      'shared/part.jsx': rendering('gap'),
      [TARGET]: rendering('grid', "import './part'"),
    })
    link(project.dir, PAGE, TARGET)

    const { atoms } = await readingOf(project)

    expect(atoms).toContain('block')
  })
})

describe('every kind of entry is followed', () => {
  it('AC-layer-order-default-34: row a: a file in pages/', async () => {
    const project = makeProject({
      'shared/part.jsx': rendering('gap'),
      [TARGET]: rendering('grid', "import './part'"),
    })
    link(project.dir, 'pages/linked.jsx', TARGET)

    expect(await readingOf(project)).toEqual(found({ atoms: ['gap', 'grid'] }))
  })

  it('AC-layer-order-default-34: row b: a file in pages/ stays an entry of the Pages Router, so a package it reaches is reported as with a real file', async () => {
    const dynamic = navePackage('dyn', {
      'index.js':
        "import { cx } from '@navecss/core/cx'\n\nexport const look = cx.dynamic('grid')\n",
    })
    const page = rendering('flex', "import 'dyn'")
    const linked = makeProject({ [TARGET]: page })
    const real = makeProject({ 'pages/linked.jsx': page })
    for (const project of [linked, real]) project.install('dyn', dynamic)
    link(linked.dir, 'pages/linked.jsx', TARGET)
    const options = { keep: ['grid'], keepFor: { dyn: ['grid'] } }
    const reading = await readingOf(linked, options)

    expect(reading.pagesDynamicPackages).toEqual(['dyn'])
    expect(reading).toEqual(await readingOf(real, options))
  })

  it('AC-layer-order-default-34: row c: a root file whose relative import is only beside the target', async () => {
    const project = makeProject({
      'config/proxy.js': "import './rules'\n\nexport function proxy() {}\n",
      'config/rules.js': rendering('gap'),
    })
    link(project.dir, 'proxy.js', 'config/proxy.js')

    expect(await readingOf(project)).toEqual(found({ atoms: ['gap'] }))
  })

  it('AC-layer-order-default-34: row d: a target in node_modules is that package’s code, and keepFor stands in for it', async () => {
    const project = makeProject({})
    project.install(
      'acme',
      navePackage('acme', { 'page.js': unreadable("import './part.js'"), 'part.js': unreadable() }),
    )
    link(project.dir, 'app/linked/page.js', 'node_modules/acme/page.js')
    const { problems } = await readingOf(project)

    expect(problems).toEqual([
      expect.stringMatching(/^node_modules\/acme\/page\.js \| package acme \| /u),
      expect.stringMatching(/^node_modules\/acme\/part\.js \| package acme \| /u),
    ])
    const listed = await readingOf(project, { keepFor: { acme: ['grid'] } })

    expect(listed.problems).toEqual([])
  })
})

/**
 * Runs the plugin over the project and writes the CSS it left as the build's output.
 */
async function built(project: Project): Promise<void> {
  listen()
  const result = await runAtomic(project, [], { options: {} })
  writeBuildOutput(project, result.css)
}

/**
 * An app whose page is a link to the first of two files with the same text.
 */
function movable(): Project {
  const project = makeProject({
    [TARGET]: rendering('grid'),
    'other/linked.jsx': rendering('grid'),
  })
  link(project.dir, PAGE, TARGET)
  return project
}

describe('what the build read of a linked entry', () => {
  it('AC-layer-order-default-35: a link moved to a file with the same text stops the build, naming the link', async () => {
    const project = movable()
    await built(project)

    expect(recordOf(project).atoms).toEqual(['grid'])
    expect(await runCheck(project)).toEqual(NOTHING)

    link(project.dir, PAGE, 'other/linked.jsx')
    const printed = await runCheck(project)

    expect(printed.error).toBeInstanceOf(Error)
    expect(printed.errors[0]).toContain(`withNave(): ${PAGE} changed after`)
  })

  it('AC-layer-order-default-35: an edit to the target, or beside it, stops the build, naming the file', async () => {
    const project = makeProject({
      'shared/part.jsx': rendering('gap'),
      [TARGET]: rendering('grid', "import './part'"),
    })
    link(project.dir, PAGE, TARGET)
    await built(project)

    expect(await runCheck(project)).toEqual(NOTHING)

    project.write({ 'shared/part.jsx': rendering('block') })

    const beside = await runCheck(project)
    expect(beside.errors[0]).toContain('withNave(): shared/part.jsx changed')

    await built(project)
    project.write({ [TARGET]: rendering('flex') })

    const target = await runCheck(project)
    expect(target.errors[0]).toContain(`withNave(): ${TARGET} changed after`)
  })
})

describe('a link that leads to no file is read as before', () => {
  it('a link that leads nowhere is one problem, named by the link', async () => {
    const project = makeProject({})
    link(project.dir, PAGE, 'shared/gone.jsx')

    const { problems } = await readingOf(project)

    expect(problems).toEqual([expect.stringMatching(/^app\/linked\/page\.jsx \| .*ENOENT/u)])
  })

  it('a link with an entry’s name that leads to a folder is one problem, named by the link', async () => {
    const project = makeProject({})
    const folder = path.join(project.dir, 'shared/folder')
    mkdirSync(folder, { recursive: true })
    writeFileSync(path.join(folder, 'index.jsx'), rendering('grid'))
    mkdirSync(path.join(project.dir, 'app/linked'), { recursive: true })
    symlinkSync(folder, path.join(project.dir, PAGE))

    const { problems } = await readingOf(project)

    expect(problems).toEqual([expect.stringMatching(/^app\/linked\/page\.jsx \| .*EISDIR/u)])
  })
})
