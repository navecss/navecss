/**
 * The build's check after a change in or of a linked folder: what the plugin read is recorded, the
 * list of a folder's entries and the place of each entry by the path through the link, and a file
 * by its real path, so a build whose code changed after the plugin ran is stopped.
 */
import { describe, expect, it } from 'vitest'

import type { Printed } from './helpers/hook-run.ts'
import type { Project } from './helpers/project.ts'

import { writeBuildOutput } from './helpers/build-output.ts'
import { NOTHING, runCheck } from './helpers/hook-run.ts'
import { changeable, CHANGES, looping, UNSEEN_CHANGES } from './helpers/linked-folders-changes.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'
import { runAtomic } from './helpers/plugin-run.ts'
import { link } from './helpers/symlinks.ts'

registerIsolation()

/**
 * What the check prints after the change to a built project.
 */
async function printedAfter(
  apply: (project: Project) => void,
  project = changeable(),
): Promise<Printed> {
  const { css } = await runAtomic(project)
  writeBuildOutput(project, css)
  apply(project)
  return runCheck(project)
}

describe('a change in or of a linked folder after the plugin ran', () => {
  it.each(CHANGES)(
    'AC-layer-order-default-43: $what: the build stops and names $names',
    async ({ apply, names }) => {
      const printed = await printedAfter(apply)

      expect(printed.error).toBeInstanceOf(Error)
      expect(printed.errors).toEqual([expect.stringContaining(`: ${names} changed after`)])
    },
  )

  it('AC-layer-order-default-43: a link that led back to its own folder moved to one with a page: the build stops and names the folder that holds the link', async () => {
    const moved = await printedAfter(
      (project) => link(project.dir, 'pages/view/back', 'views/one'),
      looping(),
    )

    expect(moved.error).toBeInstanceOf(Error)
    expect(moved.errors).toEqual([expect.stringContaining(': pages/view/ changed after')])
  })

  it.each(UNSEEN_CHANGES)(
    'AC-layer-order-default-43: control: $what: the build passes',
    async ({ apply }) => {
      expect(await printedAfter(apply)).toEqual(NOTHING)
    },
  )
})
