/**
 * The colors that two atoms can put together: each text color on each background is a pair that
 * `tokens.json` declares for text, and no atom reads a color that needs another one beside it.
 */
import { describe, expect, it } from 'vitest'

import type { AtomDefinition } from '../src/atoms.ts'

import { compareText } from '../src/vite-problems.ts'
import { ALL_ATOMS, type AtomTable, readText } from './helpers/token-atoms.ts'

interface Pair {
  readonly against: string
  readonly class: string
}
type Adjacency = Readonly<Record<string, readonly Pair[] | string>>

const SOURCE = JSON.parse(readText('packages/tokens/tokens.json')) as {
  $extensions: { 'dev.navecss.theming': { adjacency: Adjacency } }
}
const ADJACENCY = SOURCE.$extensions['dev.navecss.theming'].adjacency

const key = (a: string, b: string): string => [a, b].toSorted(compareText).join(' + ')

/**
 * The pairs declared for text. A color is written as its custom property, without the prefix.
 */
function textPairs(adjacency: Adjacency): Set<string> {
  return new Set(
    Object.entries(adjacency).flatMap(([subject, partners]) =>
      typeof partners === 'string'
        ? []
        : partners
            .filter((pair) => pair.class === 'text')
            .map(({ against }) => key(subject.replaceAll('.', '-'), against.replaceAll('.', '-'))),
    ),
  )
}

/**
 * Every declaration of an atom, its states and its media and container blocks included.
 */
function declarationsOf(atom: AtomDefinition): [string, string][] {
  const blocks = [...Object.values(atom.media ?? {}), ...Object.values(atom.container ?? {})]
  return [
    atom.declarations,
    ...Object.values(atom.pseudos ?? {}),
    ...blocks.flatMap((block) => [block.declarations ?? {}, ...Object.values(block.pseudos ?? {})]),
  ].flatMap((declarations) => Object.entries(declarations))
}

const NOT_ALONE =
  /^(?:action-|feedback-|on-|surface-inverse$|content-disabled$|border-disabled$|border-focus$|backdrop-modal$)/
const colorIn = (value: string): string | undefined => /--nave-color-([\w-]+)/.exec(value)?.[1]

/**
 * What is wrong with the colors of `table`, and how many pairs were compared.
 */
function colorsOf(
  table: AtomTable,
  declared: ReadonlySet<string>,
): { readonly compared: number; readonly problems: string[] } {
  const read = Object.entries(table)
    .filter(([name]) => name !== 'disabledState')
    .flatMap(([name, atom]) =>
      declarationsOf(atom).map(([property, value]) => ({ color: colorIn(value), name, property })),
    )
    .filter(({ color }) => color !== undefined)
  const setting = (...properties: string[]): string[] =>
    read.filter((entry) => properties.includes(entry.property)).map(({ color }) => color!)
  const pairs = setting('color').flatMap((text) =>
    setting('background', 'background-color').map((surface) => key(text, surface)),
  )
  const outsideRing = read.filter(({ name }) => name !== 'focusRing')
  const problems = [
    ...pairs
      .filter((pair) => !declared.has(pair))
      .map((pair) => `${pair} is not declared for text`),
    ...outsideRing
      .filter(({ color }) => NOT_ALONE.test(color!))
      .map(({ color, name }) => `${name} reads ${color}`),
    ...outsideRing
      .filter(({ color, property }) => property.startsWith('border') && color !== 'border-default')
      .map(({ color, name }) => `${name} draws a border in ${color}`),
  ]
  if (pairs.length === 0) problems.push('no pair was compared')
  return { compared: pairs.length, problems }
}

describe('AC-token-atoms-12: every text color and background two atoms can combine is declared', () => {
  it('AC-token-atoms-12: each pair has the class text, and the only border color is border.default', () => {
    const { compared, problems } = colorsOf(ALL_ATOMS, textPairs(ADJACENCY))

    expect(problems).toEqual([])
    expect(compared).toBe(6)
  })

  it('AC-token-atoms-12: a pair declared for something other than text is found', () => {
    const changed = {
      ...ADJACENCY,
      'content.link': (ADJACENCY['content.link'] as Pair[]).map((pair) =>
        pair.against === 'surface.raised' ? { ...pair, class: 'non-text' } : pair,
      ),
    }

    expect(colorsOf(ALL_ATOMS, textPairs(changed)).problems).toEqual([
      'content-link + surface-raised is not declared for text',
    ])
  })

  it('AC-token-atoms-12: a fill with its own text color, and another border color, are found', () => {
    const fill = { declarations: { 'background-color': 'var(--nave-color-action-primary)' } }
    const edge = { declarations: { border: '1px solid var(--nave-color-border-strong)' } }
    const { problems } = colorsOf({ ...ALL_ATOMS, edge, fill }, textPairs(ADJACENCY))

    expect(problems).toContain('fill reads action-primary')
    expect(problems).toContain('edge draws a border in border-strong')
  })

  it('AC-token-atoms-12: an undeclared pair is found when the background is the shorthand', () => {
    const note = {
      declarations: {
        background: 'var(--nave-color-surface-sunken)',
        color: 'var(--nave-color-content-secondary)',
      },
    }

    expect(colorsOf({ ...ALL_ATOMS, note }, textPairs(ADJACENCY)).problems).toContain(
      'content-secondary + surface-sunken is not declared for text',
    )
  })

  it('AC-token-atoms-12: a run that compares nothing fails', () => {
    expect(colorsOf({}, textPairs(ADJACENCY)).problems).toEqual(['no pair was compared'])
  })
})
