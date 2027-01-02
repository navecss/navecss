/**
 * Placing atoms in place changes where a body goes, never what a body is: `resolve()` returns for
 * every atom of that release what it returned before, for a token atom its one declaration, the atomic layer's contract snapshot and `cx()` are
 * unchanged (their own tests pass untouched), and no atom is added or lost.
 */
import { describe, expect, it } from 'vitest'

import { atoms } from '../../src/atoms.ts'
import { resolve } from '../../src/directive/resolve.ts'
import { RESOLVED_AT_PREVIOUS_RELEASE } from '../fixtures/resolve-before-native-order.ts'
import { TOKEN_ATOM_ROWS } from '../fixtures/token-atoms-table.ts'

/**
 * The committed result, with the token atoms, which came later.
 */
const EXPECTED: Record<string, unknown> = {
  ...RESOLVED_AT_PREVIOUS_RELEASE,
  ...Object.fromEntries(
    TOKEN_ATOM_ROWS.map(([name, , prop, value]) => [
      name,
      { declarations: [{ prop, value }], blocks: [] },
    ]),
  ),
}

/**
 * Compares two names, for sorting.
 */
function byText(a: string, b: string): number {
  return a.localeCompare(b)
}

describe('AC-native-apply-order-09 — every atom body is what it was', () => {
  const { resolved } = resolve(Object.keys(atoms))

  it('resolves every built-in atom to the committed result', () => {
    expect(structuredClone(resolved)).toEqual(EXPECTED)
  })

  it('holds one entry for each built-in atom', () => {
    expect(Object.keys(EXPECTED).toSorted(byText)).toEqual(Object.keys(atoms).toSorted(byText))
  })

  it('reds when one declaration of one atom changes (control)', () => {
    const scratch = structuredClone(resolved) as unknown as Record<
      string,
      { declarations: { prop: string; value: string }[] }
    >
    scratch.flex!.declarations[0]!.value = 'grid'

    expect(scratch).not.toEqual(EXPECTED)
  })
})
