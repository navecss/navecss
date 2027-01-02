/**
 * The atoms built on tokens, against their reviewed list: names, classes, values and order, each
 * usable in `@nave` and in `cx()`, and the atoms that were there before them as they were.
 */
import postcss from 'postcss'
import { describe, expect, it } from 'vitest'

import { type AtomName, toClassName } from '../src/atoms.ts'
import { cx } from '../src/cx.ts'
import { EARLIER_ATOMS, type EarlierAtom } from './fixtures/atoms-before-token-atoms.ts'
import { TOKEN_ATOM_ROWS, type TokenAtomRow } from './fixtures/token-atoms-table.ts'
import { viaPostcss, viaText } from './helpers/native-order.ts'
import { ALL_ATOMS, type AtomTable, readsIn, readText, TOKEN_ATOMS } from './helpers/token-atoms.ts'

const ATOMIC_CSS = readText('packages/core/dist/atomic.css')
const TOKENS_CSS = readText('packages/tokens/dist/tokens.css')

/**
 * The declarations of `css`'s rule for a selector, as written.
 */
function declarationsOf(css: string, selector: string): string[] {
  const found: string[] = []
  postcss.parse(css).walkRules(selector, (rule) => {
    rule.each((node) => {
      if (node.type === 'decl') found.push(`${node.prop}: ${node.value}`)
    })
  })
  return found
}

/**
 * Each atom of `table` that is not as its row says, by name, and the names in another order.
 */
function differencesFrom(rows: readonly TokenAtomRow[], table: AtomTable): string[] {
  const names = Object.keys(table)
  const wanted = rows.map(([name]) => name)
  const order = names.join(' ') === wanted.join(' ') ? [] : [`the names are ${names.join(' ')}`]
  const changed = rows
    .filter(([name, , property, value]) => {
      const expected = JSON.stringify({ declarations: { [property]: value } })
      return JSON.stringify(table[name]) !== expected
    })
    .map(([name]) => name)
  return [...order, ...changed]
}

describe('AC-token-atoms-01: the 60 atoms of the reviewed list', () => {
  it('AC-token-atoms-01: the source has those names, in that order, with those values', () => {
    expect(TOKEN_ATOM_ROWS).toHaveLength(60)
    expect(differencesFrom(TOKEN_ATOM_ROWS, TOKEN_ATOMS)).toEqual([])
  })

  it.each(TOKEN_ATOM_ROWS)(
    'AC-token-atoms-01: %s works in @nave, in cx() and in atomic.css',
    async (name, className, property, value) => {
      const source = `.x { @nave ${name}; }`
      const declaration = [`${property}: ${value}`]

      expect(declarationsOf(await viaPostcss(source), '.x')).toEqual(declaration)
      expect(declarationsOf(viaText(source), '.x')).toEqual(declaration)
      expect(cx(name as AtomName)).toBe(className)
      expect(declarationsOf(ATOMIC_CSS, `.${className}`)).toEqual(declaration)
    },
  )

  it('AC-token-atoms-01: every property they read is declared by the built tokens', () => {
    const read = new Set(
      Object.values(TOKEN_ATOMS).flatMap((atom) => readsIn(JSON.stringify(atom))),
    )

    expect(read.size).toBeGreaterThan(0)
    expect([...read].filter((name) => !TOKENS_CSS.includes(`${name}: `))).toEqual([])
  })

  it('AC-token-atoms-01: one value changed is found, and named', () => {
    const changed = {
      ...TOKEN_ATOMS,
      fontSizeSm: { declarations: { 'font-size': 'var(--nave-font-size-md)' } },
    }

    expect(differencesFrom(TOKEN_ATOM_ROWS, changed)).toEqual(['fontSizeSm'])
  })
})

/**
 * The earlier atoms that are not what the record says, by name; definitions compare key order too.
 */
function changedFrom(
  record: readonly EarlierAtom[],
  table: AtomTable,
  classOf: (name: string) => string,
): string[] {
  const names = Object.keys(table)
  return record
    .filter(
      ([name, className, definition], index) =>
        names[index] !== name ||
        classOf(name) !== className ||
        JSON.stringify(table[name]) !== definition,
    )
    .map(([name]) => name)
}

const classOf = (name: string): string => toClassName(name as AtomName)

describe('AC-token-atoms-02: the 48 atoms that were there do not change', () => {
  it('AC-token-atoms-02: name, class, order, declarations and variants are as recorded, and they come first', () => {
    expect(EARLIER_ATOMS).toHaveLength(48)
    expect(changedFrom(EARLIER_ATOMS, ALL_ATOMS, classOf)).toEqual([])
    expect(Object.keys(ALL_ATOMS).slice(48)).toEqual(TOKEN_ATOM_ROWS.map(([name]) => name))
  })

  it('AC-token-atoms-02: a class or a declaration that changed is found, and named', () => {
    const declared = { ...ALL_ATOMS, gap: { declarations: { gap: '1px' } } }

    expect(changedFrom(EARLIER_ATOMS, declared, classOf)).toEqual(['gap'])
    expect(
      changedFrom(EARLIER_ATOMS, ALL_ATOMS, (name) =>
        name === 'minW0' ? 'nave-min-w-0' : classOf(name),
      ),
    ).toEqual(['minW0'])
  })
})

const FAMILIES = ['spacing', 'color', 'font-size', 'font-weight', 'shadow', 'size'] as const

const camel = (kebab: string): string =>
  kebab.replaceAll(/-([a-z\d])/g, (_match, letter: string) => letter.toUpperCase())

/**
 * The name the rule gives an atom that sets one property to one token; nothing for another shape.
 */
function nameByRule(atom: AtomTable[string]): string | undefined {
  const [[property, value] = ['', ''], ...more] = Object.entries(atom.declarations)
  const token = /^var\(--nave-([\w-]+)\)$/.exec(value)?.[1]
  const family = FAMILIES.find((name) => token?.startsWith(`${name}-`))
  if (token === undefined || family === undefined || more.length > 0) return undefined
  return camel(`${property}-${token.slice(family.length + 1)}`)
}

/**
 * The atoms whose name is not the one the rule gives, and those the rule says nothing about.
 */
function namingOf(table: AtomTable): { readonly broken: string[]; readonly outside: string[] } {
  const named = Object.entries(table).map(([name, atom]) => [name, nameByRule(atom)] as const)
  return {
    broken: named
      .filter(([, rule]) => rule !== undefined)
      .filter(([name, rule]) => rule !== name)
      .map(([name]) => name),
    outside: named.filter(([, rule]) => rule === undefined).map(([name]) => name),
  }
}

describe('AC-token-atoms-03: how an atom is named', () => {
  it('AC-token-atoms-03: the property, then the token without its family, and four atoms named one at a time', () => {
    expect(namingOf(TOKEN_ATOMS)).toEqual({
      broken: [],
      outside: ['borderBlockStart', 'borderBlockEnd', 'marginInlineAuto', 'gridAutoFill'],
    })
  })

  it('AC-token-atoms-03: a short name such as pContentMd breaks the rule', () => {
    const short = { pContentMd: { declarations: { padding: 'var(--nave-spacing-content-md)' } } }

    expect(namingOf(short).broken).toEqual(['pContentMd'])
  })

  it('AC-token-atoms-03: digits before a letter start a word of the class, and no class of the 48 changes', () => {
    expect(['fontSize2xl', 'fontSize3xl', 'fontSize4xl'].map((name) => classOf(name))).toEqual([
      'nave-font-size-2xl',
      'nave-font-size-3xl',
      'nave-font-size-4xl',
    ])
    expect(['flexShrink0', 'minW0'].map((name) => classOf(name))).toEqual([
      'nave-flex-shrink0',
      'nave-min-w0',
    ])
  })

  it('AC-token-atoms-03: every class is its own', () => {
    const classes = Object.keys(ALL_ATOMS).map((name) => classOf(name))

    expect(new Set(classes).size).toBe(108)
  })

  it('AC-token-atoms-03: the README’s rule names the rounded atoms as its exception', () => {
    const rule = readText('packages/core/README.md')
      .split('\n\n')
      .find((paragraph) => paragraph.startsWith('**How atoms are named.**'))

    expect(rule?.replaceAll(/\s+/g, ' ')).toContain(
      'Corner radius is the exception: `rounded`, `roundedCard` and `roundedFull`.',
    )
  })
})
