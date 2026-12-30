/**
 * What the plugin declares to the bundler of a linked folder: every file and folder by its real
 * path alone, and once. Given two paths to one folder, Turbopack on Linux tells only one of them
 * about an edit in it, and a running `next dev` would keep serving the page as it was.
 */
import { describe, expect, it } from 'vitest'

import {
  CODE,
  declaredBy,
  declaredProject,
  FOLDERS,
  LINKED_SRC,
  NESTED_LINKS,
  OTHER_FOLDERS,
  throughLinks,
} from './helpers/linked-folders-messages.ts'
import { linkedProject } from './helpers/linked-folders.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'

registerIsolation()

describe('what is in a linked folder is declared by its real path only', () => {
  it('AC-layer-order-default-44: to Turbopack, each file and each folder, no two messages the same', async () => {
    const declared = await declaredBy(declaredProject(), 'turbopack')

    expect(throughLinks(declared)).toEqual([])
    expect(declared.files).toEqual([...new Set(declared.files)])
    expect(declared.files.filter((file) => file.endsWith('.jsx'))).toEqual(CODE)
    // Each folder pages are looked for in holds no `.well-known`, which is then declared too.
    const wellKnown = FOLDERS.filter((line) => line.endsWith(' **/*')).map((line) =>
      line.replace(' ', '/.well-known '),
    )
    expect(declared.directories.toSorted((a, b) => a.localeCompare(b))).toEqual(
      [...FOLDERS, ...wellKnown].toSorted((a, b) => a.localeCompare(b)),
    )
  })

  it('AC-layer-order-default-44: to webpack, which reads a folder at every depth, each folder once and no file in one', async () => {
    const declared = await declaredBy(declaredProject(), 'webpack')

    expect(throughLinks(declared)).toEqual([])
    expect(declared.files.filter((file) => CODE.includes(file))).toEqual([])
    expect(declared.directories).toEqual(FOLDERS)
  })

  it.each([
    ['`src/` is the link', LINKED_SRC, ['real/src/app **/*', 'real/src/pages **/*']],
    ['a linked folder is inside a linked folder', NESTED_LINKS, ['sa/a **/*', 'sb/b **/*']],
  ])(
    'AC-layer-order-default-44: %s: nothing is declared through either bundler by a path through a link',
    async (_what, shape, folders) => {
      for (const bundler of ['turbopack', 'webpack'] as const) {
        const project = linkedProject(shape)
        const declared = await declaredBy(project, bundler, undefined, OTHER_FOLDERS)

        expect(throughLinks(declared, Object.keys(shape.links))).toEqual([])
        expect(declared.directories).toEqual(expect.arrayContaining(folders))
      }
    },
  )
})
