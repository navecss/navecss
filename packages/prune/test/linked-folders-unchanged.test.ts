/**
 * A project with no linked folder in `app/` or `pages/`, or as one of them: it is read, recorded
 * and declared to the bundler as it was before linked folders were read. What each project gave
 * then is in `fixtures/no-linked-folder.json`, which is not to be written again from newer code.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import type { Everything } from './helpers/linked-folders-unchanged.ts'

import { everythingOf, UNCHANGED_ROWS } from './helpers/linked-folders-unchanged.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'

registerIsolation()

const before = JSON.parse(
  readFileSync(new URL('fixtures/no-linked-folder.json', import.meta.url), 'utf8'),
) as Readonly<Record<string, Everything>>

describe('a project with no linked folder', () => {
  it.each(Object.entries(UNCHANGED_ROWS).map(([letter, row]) => ({ ...row, letter })))(
    'AC-layer-order-default-45: row $letter: $what: the problems, atoms, record and messages are what they were',
    async (row) => {
      expect(await everythingOf(row)).toEqual(before[row.letter])
    },
  )
})
