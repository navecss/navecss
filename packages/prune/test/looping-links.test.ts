/**
 * What the plugin declares and records for a project with a symbolic link that leads back to a
 * folder it is in, or links that lead to each other's folders. Turbopack stops a build at such a
 * link in a directory it is given, so it is given the files an import could resolve to there by
 * name. Webpack is given what it is given without the link; `looping-links-webpack.test.ts` holds
 * what the wrapper does for it. The messages of a project are compared with those of the same
 * project without the links that loop.
 */
import { lstatSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { LoopingProject } from './helpers/looping-links.ts'
import type { Bundler } from './helpers/looping-messages.ts'
import type { Project } from './helpers/project.ts'

import { writeBuildOutput } from './helpers/build-output.ts'
import { checkLink, linkToFolder } from './helpers/folder-links.ts'
import { runCheck } from './helpers/hook-run.ts'
import { rendering } from './helpers/linked-entries.ts'
import {
  DECLARED_PROJECTS,
  LOOPING_PROJECTS,
  withCard,
  withoutLoops,
} from './helpers/looping-links.ts'
import { declaredIn, loopingProject, messagesOf } from './helpers/looping-messages.ts'
import { declaredFor, expectedOf, TURBOPACK_ROWS } from './helpers/looping-rows.ts'
import { makeProject, registerIsolation } from './helpers/plugin-fixtures.ts'
import { runAtomic } from './helpers/plugin-run.ts'
import { recordOf } from './helpers/project.ts'

registerIsolation()

describe('the helper that makes the links', () => {
  it('AC-nextjs-used-atoms-47: throws when the target of a link is empty', () => {
    const { dir } = makeProject({ 'components/card.jsx': '' })

    expect(() => linkToFolder(dir, 'components/back', '')).toThrow('has an empty target')
    expect(lstatSync(path.join(dir, 'components/back'), { throwIfNoEntry: false })).toBeUndefined()
  })

  it('AC-nextjs-used-atoms-47: throws when the target of a link leads to no folder', () => {
    const { dir } = makeProject({ 'components/card.jsx': '' })

    for (const target of ['gone', 'components/card.jsx']) {
      expect(() => linkToFolder(dir, 'components/back', target)).toThrow('leads to no folder')
    }
  })

  it('AC-nextjs-used-atoms-47: makes a link that leads to the folder it is given', () => {
    const { dir } = makeProject({ 'components/card.jsx': '', 'other/note.txt': '' })
    linkToFolder(dir, 'components/back', 'components')

    expect(() => checkLink(dir, 'components/back', 'components')).not.toThrow()
    expect(() => checkLink(dir, 'components/back', 'other')).toThrow('is not a link to the folder')
  })
})

describe('what Turbopack is given', () => {
  it.each(TURBOPACK_ROWS)(
    'AC-nextjs-used-atoms-48: row $row: a directory it would stop in is not declared, or not at every depth, and the files an import could resolve to are named',
    (row) => {
      expect(declaredFor(row)).toEqual(expectedOf(row))
    },
  )

  it('AC-nextjs-used-atoms-48: row h: with a file beside the card imported too, no directory is declared twice', () => {
    const { h } = LOOPING_PROJECTS
    const project = loopingProject({
      ...h,
      files: {
        ...h.files,
        'app/page.jsx': withCard('flex', './side'),
        'app/side.jsx': rendering('gap'),
      },
    })
    const { directories } = declaredIn(project, { bundler: 'turbopack' })

    expect(directories).toContain('app *')
    expect(directories).toEqual([...new Set(directories)])
  })

  it('AC-nextjs-used-atoms-48: row o: a folder has a name the import could resolve to', () => {
    const { dir } = loopingProject(LOOPING_PROJECTS.o)

    expect(statSync(path.join(dir, 'components/card.js')).isDirectory()).toBe(true)
  })

  it('AC-nextjs-used-atoms-48: row o: nor is a link to a folder named as a file', () => {
    const project = loopingProject(LOOPING_PROJECTS.o)
    linkToFolder(project.dir, 'components/card.ts', 'app')

    expect(declaredIn(project, { bundler: 'turbopack' }).files).not.toContain('components/card.ts')
  })

  it('AC-nextjs-used-atoms-48: row s: nothing in a folder outside the root is named', () => {
    const { m } = LOOPING_PROJECTS
    const choice = { bundler: 'turbopack', root: '.' } as const
    const looping = declaredIn(loopingProject(m), choice)
    const without = declaredIn(loopingProject(withoutLoops(m)), choice)

    expect(looping).toEqual(without)
    expect(
      [...looping.files, ...looping.directories].filter((line) => line.includes('..')),
    ).toEqual([])
  })
})

/**
 * The messages webpack gets for the project, in their order, without the path of its top.
 */
function webpackLines(row: LoopingProject): string[] {
  const project = loopingProject(row)
  const top = path.resolve(project.dir, '../../..')
  return messagesOf(project, { bundler: 'webpack' }).map((message) =>
    JSON.stringify(message).replaceAll(top, ''),
  )
}

describe('what webpack is given', () => {
  const rows = Object.entries({ ...LOOPING_PROJECTS, ...DECLARED_PROJECTS })

  it.each(rows)(
    'AC-nextjs-used-atoms-48: row %s: the messages are those without the link that loops, in their order',
    (_row, tested) => {
      expect(webpackLines(tested)).toEqual(webpackLines(withoutLoops(tested)))
    },
  )
})

/**
 * A change after the run, with what the check says differs.
 */
type Change = readonly [
  what: string,
  files: Readonly<Record<string, string>>,
  names: readonly string[],
]

const RECORDED = [
  { letter: 'a', row: LOOPING_PROJECTS.a, folder: 'components', card: '../../components/card' },
  { letter: 'h', row: LOOPING_PROJECTS.h, folder: 'app/_p', card: '../_p/card' },
].flatMap(({ card, folder, letter, row }) => {
  const changes: readonly Change[] = [
    ['nothing', {}, []],
    [
      'the component beside the link edited',
      { [`${folder}/card.jsx`]: rendering('hidden') },
      [`${folder}/card.jsx`],
    ],
    ['card.tsx added beside it', { [`${folder}/card.tsx`]: rendering('hidden') }, [`${folder}/`]],
    ['a page added', { 'app/more/page.jsx': withCard('hidden', card) }, ['app/']],
  ]
  return (['turbopack', 'webpack'] as const).map((bundler) => ({ bundler, changes, letter, row }))
})

/**
 * The project after a build on the bundler.
 */
async function built(row: LoopingProject, bundler: Bundler): Promise<Project> {
  const project = loopingProject(row)
  const root = path.dirname(path.dirname(project.dir))
  const run = { root, ...(bundler === 'webpack' && { isBundlerDir: true }) }
  const { css } = await runAtomic(project, [], run)
  writeBuildOutput(project, css)
  return project
}

describe('the record the check of the build reads', () => {
  it.each(RECORDED)(
    'AC-nextjs-used-atoms-48: project $letter on $bundler: the check stops the build after each change and names what differs, and passes with none',
    async ({ bundler, changes, row }) => {
      for (const [what, files, names] of changes) {
        const project = await built(row, bundler)
        project.write({ ...files })
        const printed = await runCheck(project)

        const named = printed.errors.map((line) => /: (\S+) changed after/u.exec(line)?.[1])
        expect(named, what).toEqual(names)
        expect(printed.error === undefined, what).toBe(names.length === 0)
      }
    },
  )

  it.each(RECORDED)(
    'AC-nextjs-used-atoms-48: project $letter on $bundler: the record is the one without the link that loops',
    async ({ bundler, row }) => {
      const looping = await built(row, bundler)
      const without = await built(withoutLoops(row), bundler)

      expect(recordOf(looping)).toEqual(recordOf(without))
    },
  )
})
