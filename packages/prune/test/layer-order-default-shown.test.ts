/**
 * Which of the entries that share a file Next.js shows with a page, told from their paths, and each
 * clause of the rule taken out or bent in a scratch copy, with the row of the table that catches it.
 */
import { afterAll, describe, expect, it } from 'vitest'

import { shownWith } from '../src/layer-order-shown.ts'
import { PATH_MUTANTS, PATHS } from './helpers/shown-paths.ts'
import { loadStrictVariant, removeStrictVariants } from './layer-order-strict-synth-variant.ts'

afterAll(removeStrictVariants)

const inOrder = (entries: readonly string[]): string[] =>
  entries.toSorted((a, b) => a.localeCompare(b))

describe('the entries of a shared file that a page shows', () => {
  it.each(Object.entries(PATHS))(
    'AC-layer-order-default-37: %s',
    (_name, { entries, page, shown, sharing }) => {
      expect(inOrder(shownWith(sharing, page, entries))).toEqual(inOrder(shown))
    },
  )
})

describe('a clause of the rule taken out or bent', () => {
  it.each(PATH_MUTANTS)('AC-layer-order-default-37: %s', async (_name, mutation, row) => {
    const variant = await loadStrictVariant({ 'layer-order-shown': [mutation] })
    const { entries, page, shown, sharing } = PATHS[row]!

    expect(inOrder(variant.shownWith(sharing, page, entries))).not.toEqual(inOrder(shown))
  })
})
