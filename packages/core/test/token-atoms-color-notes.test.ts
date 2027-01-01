/**
 * What `ATOMS.md` says of the color atoms: what each token is for and what it is declared with.
 * All of it is read from the tokens, so a changed description or pair, or a new atom, changes the
 * file with no other edit.
 */
import { beforeAll, describe, expect, it } from 'vitest'

import type { ColorNoteSources } from '../scripts/color-atom-notes.ts'

import { generate, OUTPUT_PATH } from '../scripts/generate-atoms-doc.ts'
import { compareText } from '../src/vite-problems.ts'
import {
  COLOR_DESCRIPTIONS,
  DECLARED_WITH,
  NOT_A_BOUNDARY,
  NOT_ON_A_TOOLTIP,
} from './fixtures/token-atoms-texts.ts'
import { ALL_ATOMS, readText } from './helpers/token-atoms.ts'

type Adjacency = ColorNoteSources['adjacency']

const ADJACENCY = (
  JSON.parse(readText('packages/tokens/tokens.json')) as {
    $extensions: { 'dev.navecss.theming': { adjacency: Adjacency } }
  }
).$extensions['dev.navecss.theming'].adjacency

const PALETTE = JSON.parse(readText('packages/tokens/dist/palette-record.json')) as Record<
  string,
  { $description?: string }
>

interface Note {
  readonly partners: string
  readonly use: string
}

/**
 * The rows of the table of colors, by atom.
 */
function notesIn(markdown: string): Record<string, Note> {
  const lines = markdown.split('\n')
  const head = lines.findIndex((line) => /^\| Atom +\|.*\| Declared with +\|$/.test(line))
  if (head === -1) return {}
  const rows = lines.slice(head + 2)
  const end = rows.findIndex((line) => !line.startsWith('|'))
  return Object.fromEntries(
    rows.slice(0, end === -1 ? undefined : end).map((line) => {
      const [name, use, partners] = line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim())
      return [name!.replaceAll('`', ''), { partners: partners!, use: use! }]
    }),
  )
}

const partnersOf = (note: Note | undefined): string[] =>
  note?.partners.match(/(?<=`)[\w.-]+(?=`)/g) ?? []

/**
 * A color's dotted name and its custom property.
 */
const SLOTS = Object.fromEntries(
  Object.keys(PALETTE).map((key) => {
    const slot = key.replace(/^color\./, '').replace(/\.(?:light|dark)$/, '')
    return [`--nave-color-${slot.replaceAll('.', '-')}`, slot]
  }),
)

const descriptionOf = (slot: string): string | undefined =>
  PALETTE[`color.${slot}.light`]?.$description

/**
 * The colors `slot` is declared with for text, whichever of the two names the pair.
 */
function textPartners(slot: string): string[] {
  const declared = Object.entries(ADJACENCY).flatMap(([subject, pairs]) =>
    typeof pairs === 'string'
      ? []
      : pairs.filter((pair) => pair.class === 'text').map(({ against }) => [subject, against]),
  )
  return declared
    .filter((pair) => pair.includes(slot))
    .map(([subject, against]) => (subject === slot ? against! : subject!))
}

const COLOR_ATOMS = Object.entries(ALL_ATOMS).flatMap(([name, { declarations }]) => {
  const value = declarations.color ?? declarations['background-color']
  const token = /^var\((--nave-color-[\w-]+)\)$/.exec(value ?? '')?.[1]
  return token === undefined || name === 'disabledState' ? [] : [{ name, slot: SLOTS[token]! }]
})
const BORDER_ATOMS = Object.entries(ALL_ATOMS)
  .filter(([, atom]) => JSON.stringify(atom).includes('--nave-color-border-default'))
  .map(([name]) => name)

describe('AC-token-atoms-13: what ATOMS.md says of a color comes from the tokens', () => {
  const markdown = readText('packages/core/ATOMS.md')
  const notes = notesIn(markdown)

  it('AC-token-atoms-13: each color atom has its token’s description and exactly its text pairs', () => {
    expect(OUTPUT_PATH.endsWith('packages/core/ATOMS.md')).toBe(true)
    expect(COLOR_ATOMS.map(({ name }) => name)).toEqual([
      'backgroundColorSurfaceBase',
      'backgroundColorSurfaceRaised',
      'colorContentPrimary',
      'colorContentSecondary',
      'colorContentLink',
    ])
    for (const { name, slot } of COLOR_ATOMS) {
      expect(notes[name]?.use, name).toBe(descriptionOf(slot))
      expect(partnersOf(notes[name]).toSorted(compareText), name).toEqual(
        textPartners(slot).toSorted(compareText),
      )
      expect(partnersOf(notes[name]).length, name).toBeGreaterThan(0)
    }
  })

  it('AC-token-atoms-13: each atom that draws border.default says it is not the edge of a control', () => {
    expect(BORDER_ATOMS).toEqual(['border', 'borderBlockStart', 'borderBlockEnd'])
    for (const name of BORDER_ATOMS) {
      expect(notes[name]?.use, name).toBe(`${descriptionOf('border.default')} ${NOT_A_BOUNDARY}`)
    }
    expect(Object.keys(notes)).toHaveLength(COLOR_ATOMS.length + BORDER_ATOMS.length)
  })

  it('AC-token-atoms-13: the two sentences appear once each, in order, above the colors', () => {
    const [before, between, ...rest] = [DECLARED_WITH, NOT_ON_A_TOOLTIP].reduce<string[]>(
      (parts, text) => [...parts.slice(0, -1), ...parts.at(-1)!.split(`\n${text}\n`)],
      [markdown],
    )

    expect(before).not.toContain('Declared with')
    // One blank line, whose two ends the separators above took.
    expect(between).toBe('')
    expect(rest).toHaveLength(1)
    expect(Object.keys(notesIn(rest[0]!))).toEqual(Object.keys(notes))
  })

  it('AC-token-atoms-13: the four new descriptions are as reviewed', () => {
    for (const [name, description] of Object.entries(COLOR_DESCRIPTIONS)) {
      expect(descriptionOf(SLOTS[name]!), name).toBe(description)
      expect(markdown).toContain(description)
    }
  })
})

describe('AC-token-atoms-13: a change in the tokens or the atoms changes the file', () => {
  const edge = { declarations: { outline: '1px solid var(--nave-color-border-default)' } }
  const descriptions = new Map(
    Object.entries(SLOTS).flatMap(([name, slot]) => {
      const description = descriptionOf(slot)
      return description === undefined ? [] : [[name, description] as const]
    }),
  )
  let described: string
  let moved: string
  let added: string

  beforeAll(async () => {
    const withOne = new Map(descriptions).set('--nave-color-surface-base', 'Another use.')
    const link = (ADJACENCY['content.link'] as { against: string; class: string }[]).map((pair) =>
      pair.against === 'surface.raised' ? { ...pair, class: 'non-text' } : pair,
    )
    ;[described, moved, added] = await Promise.all([
      generate({ descriptions: withOne }),
      generate({ adjacency: { ...ADJACENCY, 'content.link': link } }),
      generate({ atomTable: { ...ALL_ATOMS, edge } }),
    ])
  }, 240_000)

  it('AC-token-atoms-13: a changed description is the one in the file', () => {
    expect(notesIn(described).backgroundColorSurfaceBase?.use).toBe('Another use.')
  })

  it('AC-token-atoms-13: a pair that is no longer for text leaves both of its atoms', () => {
    const { backgroundColorSurfaceRaised, colorContentLink } = notesIn(moved)

    expect(partnersOf(colorContentLink)).not.toContain('surface.raised')
    expect(partnersOf(backgroundColorSurfaceRaised)).not.toContain('content.link')
    expect(partnersOf(colorContentLink)).toContain('surface.base')
  })

  it('AC-token-atoms-13: a new atom that draws border.default gets the sentence', () => {
    expect(notesIn(added).edge?.use).toContain(NOT_A_BOUNDARY)
  })
})
