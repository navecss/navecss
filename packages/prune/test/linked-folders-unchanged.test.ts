/**
 * A project with no linked folder in `app/` or `pages/`, or as one of them: it is read, recorded
 * and declared to the bundler as it was before linked folders were read. What each project gave
 * then is in `fixtures/no-linked-folder.json`, which is not to be written again from newer code.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import type { Everything } from './helpers/linked-folders-unchanged.ts'

import { nextNoManifest } from '../src/layer-order-texts.ts'
import { nextVersion } from '../src/next-version.ts'
import { writeBuildCss } from './helpers/build-output.ts'
import { runCheck } from './helpers/hook-run.ts'
import { rendering } from './helpers/linked-entries.ts'
import { everythingOf, UNCHANGED_ROWS, withoutAllowed } from './helpers/linked-folders-unchanged.ts'
import { makeProject, registerIsolation } from './helpers/plugin-fixtures.ts'
import { runAtomic } from './helpers/plugin-run.ts'

registerIsolation()

const before = JSON.parse(
  readFileSync(new URL('fixtures/no-linked-folder.json', import.meta.url), 'utf8'),
) as Readonly<Record<string, Everything>>

describe('a project with no linked folder', () => {
  it.each(Object.entries(UNCHANGED_ROWS).map(([letter, row]) => ({ ...row, letter })))(
    'AC-layer-order-default-45: row $letter: $what: the problems, atoms and record are what they were, and no message is gone',
    async (row) => {
      const was = before[row.letter]!

      expect(withoutAllowed(await everythingOf(row), was)).toEqual(was)
    },
  )

  it.each([
    ['a dot folder', 'app/.well-known/x/page.jsx'],
    ['a `node_modules` folder', 'app/node_modules/x/page.jsx'],
  ])(
    'AC-layer-order-default-45: row f: the only page is in %s, and the build wrote no page manifest: its atom ships, and the check says so',
    async (_place, page) => {
      const project = makeProject({
        'app/layout.jsx': rendering('flex'),
        [page]: rendering('grid'),
      })
      const { css } = await runAtomic(project)
      writeBuildCss(project, css)
      const { warnings } = await runCheck(project)

      expect(css).toContain('.nave-grid')
      expect(warnings).toEqual([nextNoManifest(nextVersion(project.dir))])
    },
  )
})
