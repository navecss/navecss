/**
 * A symbolic link that leads back to a folder it is in. Following it would never end, and it holds
 * no file that folder does not, so it is left out: the search for the entries and the one for an
 * App Router page both end, and a linked folder beside it is read.
 */
import { describe, expect, it } from 'vitest'

import { foundPage, LOOP_ROWS, walkedEntries } from './helpers/linked-folders-loops.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'

registerIsolation()

describe('a link that leads back to a folder it is in', () => {
  const rows = Object.entries(LOOP_ROWS).map(([letter, row]) => ({ ...row, letter }))

  it.each(rows)(
    'AC-layer-order-default-40: row $letter: $what: the search for entries ends, with each file once',
    (row) => {
      expect(walkedEntries(row)).toEqual(row.entries)
    },
  )

  it.each(rows)(
    'AC-layer-order-default-40: row $letter: $what: the search for a page ends, and finds the one in the linked folder',
    (row) => {
      expect(foundPage(row)).toBe(true)
    },
  )
})
