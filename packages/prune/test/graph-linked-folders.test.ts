/**
 * A folder of `app/` or `pages/` that is a symbolic link to a folder, or one of those that is
 * itself a link. Next.js serves what is in it as it does a real folder, so it is read as one: the
 * name of the link is the one judged, each file is read once at its real path, and its imports are
 * looked for in the real folder and in the link's place.
 */
import { describe, expect, it } from 'vitest'

import { writeBuildOutput } from './helpers/build-output.ts'
import { runCheck } from './helpers/hook-run.ts'
import { rendering } from './helpers/linked-entries.ts'
import {
  IMPORT_ROWS,
  LINKED_FILE_ROW,
  PACKAGE_ROW,
  TWIN_ROWS,
} from './helpers/linked-folders-rows.ts'
import { folderReading, linkedProject, twinProject } from './helpers/linked-folders.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'
import { runAtomic } from './helpers/plugin-run.ts'
import { recordOf } from './helpers/project.ts'

registerIsolation()

describe('a linked folder is read as the folder it leads to', () => {
  it.each(Object.entries(TWIN_ROWS).map(([letter, row]) => ({ ...row, letter })))(
    'AC-layer-order-default-39: row $letter: $what: the entries and the atoms are those of real folders',
    async (row) => {
      const linked = await folderReading(linkedProject(row), row.options)

      expect(linked).toEqual(await folderReading(twinProject(row), row.options))
      expect(linked.atoms).toEqual(row.atoms)
      expect(linked.problems).toEqual([])
    },
  )

  it('AC-layer-order-default-39: row m: a linked file in a linked folder brings the module beside its real target', async () => {
    const { atoms, problems } = await folderReading(linkedProject(LINKED_FILE_ROW))

    expect(atoms).toEqual(['flex', 'gap', 'grid'])
    expect(problems).toEqual([])
  })

  it('AC-layer-order-default-39: a link that leads nowhere in a linked folder is one problem, named by its real path', async () => {
    const { atoms, problems } = await folderReading(
      linkedProject({
        files: { 'shared/shop/in/page.jsx': rendering('grid') },
        links: { 'shared/shop/page.jsx': 'nowhere.jsx', 'app/shop': 'shared/shop' },
      }),
    )

    expect(atoms).toEqual(['grid'])
    expect(problems).toEqual([expect.stringMatching(/^shared\/shop\/page\.jsx \| .*ENOENT/u)])
  })

  it('AC-layer-order-default-39: row o: the build’s warning about MDX names the page by its real path', async () => {
    const project = linkedProject(TWIN_ROWS.o!)
    const pageExtensions = ['jsx', 'mdx']
    const { css } = await runAtomic(project, [], { pageExtensions })
    writeBuildOutput(project, css)
    const printed = await runCheck(project, {}, { pageExtensions })

    expect(printed.error).toBeUndefined()
    expect(printed.warnings).toEqual([expect.stringContaining('these files or the modules')])
    expect(printed.warnings[0]).toContain('import: shared/shop/page.mdx.')
  })
})

describe('what the code in a linked folder imports', () => {
  const rows = Object.entries(IMPORT_ROWS).flatMap(([letter, list]) =>
    list.map((row) => ({ ...row, letter })),
  )

  it.each(rows)('AC-layer-order-default-41: row $letter: $what', async (row) => {
    const { atoms, problems } = await folderReading(linkedProject(row))

    expect({ atoms, problems }).toEqual(row.found)
  })

  it('AC-layer-order-default-41: row e: a problem in a folder of a package is that package’s', async () => {
    const { problems } = await folderReading(linkedProject(PACKAGE_ROW))

    expect(problems).toEqual([
      expect.stringMatching(/^node_modules\/acme\/shop\/page\.js \| package acme \| /u),
    ])
  })

  it('AC-layer-order-default-41: row e: the build stops with the package’s keepFor line, and passes with the listed atoms once it is set', async () => {
    const project = linkedProject(PACKAGE_ROW)
    const unlisted = await runAtomic(project)
    writeBuildOutput(project, unlisted.css)
    const stopped = await runCheck(project)

    expect(stopped.errors[0]).toContain("keepFor: { 'acme': ['<atom>'] }")

    const options = { keepFor: { acme: ['grid'] } } as const
    const listed = await runAtomic(project, [], { options })
    writeBuildOutput(project, listed.css)
    const passed = await runCheck(project, options)

    expect(passed.error).toBeUndefined()
    expect(recordOf(project).problems).toEqual([])
    expect(recordOf(project).atoms).toEqual(['flex', 'grid'])
  })
})
