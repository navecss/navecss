/**
 * Each rule for a project whose links loop, taken out or bent in a scratch copy of the source, and
 * the rows of the looping link tests that catch it. A row that no copy can red would hold nothing.
 */
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { WebpackRow } from './helpers/looping-webpack-rows.ts'

import { HANDOFF_VARIABLE } from '../src/handoff.ts'
import { TURBOPACK_MUTANTS } from './helpers/looping-mutants.ts'
import { declaredFor, expectedOf, TURBOPACK_ROWS } from './helpers/looping-rows.ts'
import { WEBPACK_MUTANTS } from './helpers/looping-webpack-mutants.ts'
import { WEBPACK_ROWS } from './helpers/looping-webpack-rows.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'
import { loadSourceVariant, removeSourceVariants } from './helpers/source-variant.ts'

registerIsolation()

// `withNave()` sets it; the isolation above puts it back as it was.
beforeEach(() => {
  vi.stubEnv(HANDOFF_VARIABLE, undefined)
})

afterAll(removeSourceVariants)

/**
 * Whether the two values differ, by the comparison the rows make.
 */
function isDifferent(actual: unknown, wanted: unknown): boolean {
  try {
    expect(actual).toEqual(wanted)
    return false
  } catch {
    return true
  }
}

describe('what Turbopack is given', () => {
  const expected = TURBOPACK_ROWS.map((row) => expectedOf(row))

  it.each(TURBOPACK_MUTANTS)(
    'AC-nextjs-used-atoms-48: $name, $what, reds its rows',
    async ({ edits, reds }) => {
      const { directory } = await loadSourceVariant(edits)
      const red = TURBOPACK_ROWS.filter((row, at) =>
        isDifferent(declaredFor(row, directory), expected[at]),
      )

      expect(red.map(({ row }) => row)).toEqual(reds)
    },
  )
})

describe('what the wrapper does for webpack', () => {
  it.each(WEBPACK_MUTANTS)(
    'AC-nextjs-used-atoms-48: $name, $what, reds its rows',
    async ({ edits, reds }) => {
      const { withNave } = await loadSourceVariant(edits)
      const red = Object.entries<WebpackRow>(WEBPACK_ROWS).filter(([, { expected, run }]) =>
        isDifferent(run(withNave), expected),
      )

      expect(red.map(([row]) => row)).toEqual(reds)
    },
  )
})
