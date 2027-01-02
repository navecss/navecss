/**
 * Every token of the families the atoms cover has been decided on: an atom reads it, or it is
 * listed with the reason it has none. A new token fails here until somebody decides, and it never
 * becomes an atom by itself.
 */
import { describe, expect, it } from 'vitest'

import { TOKENS_WITHOUT_AN_ATOM } from './fixtures/tokens-without-an-atom.ts'
import { ALL_ATOMS, readsIn, readText, TOKEN_ATOMS } from './helpers/token-atoms.ts'

const TOKENS_CSS = readText('packages/tokens/dist/tokens.css')
const FAMILIES = [
  'spacing',
  'font-size',
  'font-weight',
  'color',
  'shadow',
  'border-width',
  'size',
] as const

const READ = new Set(Object.values(ALL_ATOMS).flatMap((atom) => readsIn(JSON.stringify(atom))))

const declaredIn = (css: string, family: string): string[] => [
  ...new Set(css.match(new RegExp(String.raw`(?<![\w-])--nave-${family}-[\w-]+(?=\s*:)`, 'g'))),
]

const undecidedIn = (css: string): string[] =>
  FAMILIES.flatMap((family) => declaredIn(css, family)).filter(
    (name) => !READ.has(name) && !Object.hasOwn(TOKENS_WITHOUT_AN_ATOM, name),
  )

describe('AC-token-atoms-05: every token in a covered family has an atom or a reason', () => {
  it('AC-token-atoms-05: no family is empty, and none of its tokens is undecided', () => {
    for (const family of FAMILIES) {
      expect(declaredIn(TOKENS_CSS, family).length, family).toBeGreaterThan(0)
    }
    expect(undecidedIn(TOKENS_CSS)).toEqual([])
  })

  it('AC-token-atoms-05: every token on the list is declared', () => {
    const declared = new Set(FAMILIES.flatMap((family) => declaredIn(TOKENS_CSS, family)))

    expect(Object.keys(TOKENS_WITHOUT_AN_ATOM).filter((name) => !declared.has(name))).toEqual([])
  })

  it('AC-token-atoms-05: a new color and a new spacing are both reported, and neither makes an atom', () => {
    const added = ['--nave-spacing-content-huge', '--nave-color-surface-new']
    const css = `${TOKENS_CSS}\n:root { ${added.map((name) => `${name}: initial;`).join(' ')} }`

    expect(undecidedIn(css)).toEqual(added)
    expect(Object.keys(TOKEN_ATOMS)).toHaveLength(60)
    expect(Object.keys(ALL_ATOMS).filter((name) => /huge|new/i.test(name))).toEqual([])
  })
})
