/**
 * The entry files are looked for in every folder Next.js takes routes from, whatever its name: one
 * that starts with a dot and one named `node_modules` too. Only a private folder of `app/`, whose
 * name starts with `_`, is left out.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import type { Everything } from './helpers/linked-folders-unchanged.ts'

import { graphOf, readingOf, rendering } from './helpers/linked-entries.ts'
import { everythingOf, UNCHANGED_ROWS, withoutAllowed } from './helpers/linked-folders-unchanged.ts'
import { makeProject, registerIsolation } from './helpers/plugin-fixtures.ts'
import {
  ROUTED_ATOMS,
  ROUTED_FILES,
  routedFiles,
  UNREADABLE_FILES,
} from './helpers/routed-folders.ts'

registerIsolation()

const LAYOUT = { 'app/layout.jsx': rendering('flex') }

describe('a folder Next.js takes routes from is read whatever its name', () => {
  it.each(
    Object.entries(ROUTED_FILES)
      .filter(([letter]) => letter !== 'i')
      .map(([letter, row]) => ({ ...row, letter })),
  )('AC-nextjs-used-atoms-46: row $letter: $file is read', async ({ atom, file, text }) => {
    const { atoms, problems } = await readingOf(makeProject({ [file]: text }))

    expect(atoms).toEqual([atom])
    expect(problems).toEqual([])
  })

  it('AC-nextjs-used-atoms-46: row i: a private folder in a dot folder of app/ is not', async () => {
    const { file, text } = ROUTED_FILES.i!
    const { atoms } = await readingOf(makeProject({ ...LAYOUT, [file]: text }))

    expect(atoms).toEqual(['flex'])
  })

  it.each(['', 'src/'] as const)(
    'AC-nextjs-used-atoms-46: with every row there, under "%s", the atoms are those of rows a to h',
    async (base) => {
      const { atoms, problems } = await readingOf(makeProject(routedFiles(base)))

      expect(atoms).toEqual(ROUTED_ATOMS)
      expect(problems).toEqual([])
    },
  )

  it.each(Object.entries(UNREADABLE_FILES))(
    'AC-nextjs-used-atoms-46: a call the build cannot read in %s is a problem of that file, at its line and column',
    async (file, { at, text }) => {
      const { problems } = await graphOf(makeProject({ [file]: text }))

      expect(problems.map((one) => [one.file, `${one.line}:${one.column}`])).toEqual([[file, at]])
    },
  )
})

describe('a project with no such folder', () => {
  const before = JSON.parse(
    readFileSync(new URL('fixtures/no-linked-folder.json', import.meta.url), 'utf8'),
  ) as Readonly<Record<string, Everything>>

  it('AC-nextjs-used-atoms-46: is read, recorded and declared as it was', async () => {
    const was = before.a!

    expect(withoutAllowed(await everythingOf(UNCHANGED_ROWS.a!), was)).toEqual(was)
  })
})
