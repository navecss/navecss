/**
 * The order of the atoms in `atomic.css`: where two atoms set related properties, the declaration
 * that sets fewer longhands comes later, so the narrower one wins whatever the order in `cx()`.
 * Core's own property table says what is related and how many longhands a property sets.
 */
import postcss, { type Container, type Rule } from 'postcss'
import { afterAll, describe, expect, it } from 'vitest'

import {
  isLogicalPhysicalPair,
  longhandsOf,
  propertiesRelate,
} from '../src/directive/property-relations.ts'
import { TOKEN_ATOM_ROWS } from './fixtures/token-atoms-table.ts'
import { readText } from './helpers/token-atoms.ts'
import { appFiles, buildUsed, makeUsedApp } from './helpers/used-atoms-app.ts'

const ATOMIC_CSS = readText('packages/core/dist/atomic.css')
const TOKEN_CLASSES = TOKEN_ATOM_ROWS.map(([, className]) => className)
const EXCEPTIONS = new Set(['nave-sr-only-focusable border-width', 'nave-sr-only border-width'])

interface Declared {
  readonly atom: string
  readonly prop: string
}

const classOf = ({ selector }: Rule): string => selector.slice(1)

/**
 * The atoms' rules of a stylesheet, in order.
 */
function atomRules(css: string): Rule[] {
  const rules: Rule[] = []
  postcss.parse(css).walkAtRules('layer', (layer) => {
    layer.each((node) => {
      if (node.type === 'rule' && node.selector.startsWith('.nave-')) rules.push(node)
    })
  })
  return rules
}

/**
 * Every declaration of an atom that is not in one of its pseudo-class blocks.
 */
function declaredBy(rule: Rule): Declared[] {
  const found: Declared[] = []
  const walk = (container: Container): void => {
    container.each((node) => {
      if (node.type === 'decl') found.push({ atom: classOf(rule), prop: node.prop })
      else if (node.type === 'atrule' || (node.type === 'rule' && node.selector === '&')) walk(node)
    })
  }
  walk(rule)
  return found
}

/**
 * Whether two properties relate only as a logical and a physical name for one side.
 */
function isAcrossOnly(first: string, second: string): boolean {
  const later = longhandsOf(second)
  return (
    isLogicalPhysicalPair(first, second) &&
    longhandsOf(first).every((name) => !later.includes(name))
  )
}

const isInWrongOrder = (first: Declared, second: Declared): boolean =>
  longhandsOf(first.prop).length < longhandsOf(second.prop).length &&
  !(second.prop === 'border' && EXCEPTIONS.has(`${first.atom} ${first.prop}`))

/**
 * The pairs in the wrong order, and how many were compared.
 */
function orderOf(css: string): { acrossOnly: number; compared: number; wrong: string[] } {
  const declared = atomRules(css).flatMap((rule) => declaredBy(rule))
  const pairs = declared.flatMap((first, index) =>
    declared
      .slice(index + 1)
      .filter(({ atom, prop }) => atom !== first.atom && propertiesRelate(first.prop, prop))
      .map((second) => ({ first, second })),
  )
  return {
    acrossOnly: pairs.filter(({ first, second }) => isAcrossOnly(first.prop, second.prop)).length,
    compared: pairs.length,
    wrong: pairs
      .filter(({ first, second }) => isInWrongOrder(first, second))
      .map(
        ({ first, second }) => `${first.atom} ${first.prop} before ${second.atom} ${second.prop}`,
      ),
  }
}

const classesIn = (css: string): string[] => atomRules(css).map((rule) => classOf(rule))

/**
 * `css` with the rules for `padding-inline` in front of the ones for `padding`.
 */
function inlineFirst(css: string): string {
  const root = postcss.parse(css)
  const rules = new Map<string, Rule>()
  root.walkRules(/^\.nave-padding-/, (rule) => {
    rules.set(classOf(rule), rule)
  })
  const first = rules.get('nave-padding-content-xs')!
  for (const [name, rule] of rules) {
    if (name.startsWith('nave-padding-inline-')) first.before(rule)
  }
  return root.toString()
}

describe('AC-token-atoms-07: the narrower of two related declarations comes later', () => {
  it('AC-token-atoms-07: every pair of the built stylesheet, with its one named exception', () => {
    const { acrossOnly, compared, wrong } = orderOf(ATOMIC_CSS)

    expect(compared).toBeGreaterThan(0)
    expect(acrossOnly).toBeGreaterThan(0)
    expect(wrong).toEqual([])
  })

  it('AC-token-atoms-07: the token atoms follow the 48 in the reviewed order, so gap comes before its steps', () => {
    const classes = classesIn(ATOMIC_CSS)

    expect(classes.slice(48)).toEqual(TOKEN_CLASSES)
    expect(classes.indexOf('nave-gap')).toBeLessThan(classes.indexOf('nave-gap-content-xs'))
  })

  it('AC-token-atoms-07: a stylesheet with padding-inline before padding is found, and the pair named', () => {
    expect(orderOf(inlineFirst(ATOMIC_CSS)).wrong).toContain(
      'nave-padding-inline-content-xs padding-inline before nave-padding-content-xs padding',
    )
  })
})

const USED = [
  'paddingBlockContentSm',
  'gapLayoutMd',
  'paddingContentLg',
  'gap',
  'fontSize2xl',
  'flex',
]
const app = makeUsedApp(
  appFiles({
    'src/used.js': `import { cx } from '@navecss/core/cx'\ndocument.body.className = cx(${USED.map((name) => `'${name}'`).join(', ')})\n`,
  }),
)

afterAll(() => {
  app.dispose()
})

describe('AC-token-atoms-07: a build that ships some atoms keeps their order', () => {
  it('AC-token-atoms-07: the Vite plugin’s stylesheet has the used atoms in the order of atomic.css', async () => {
    const { css, error } = await buildUsed(app)
    const shipped: string[] = css.match(/(?<=\.)nave-[\w-]+(?=\s*\{)/g) ?? []

    expect(error).toBeUndefined()
    expect(shipped).toHaveLength(USED.length)
    expect(shipped).toEqual(classesIn(ATOMIC_CSS).filter((name) => shipped.includes(name)))
  })
})
