/**
 * What `ATOMS.md` says of the atoms that use a color: what the color is for and what it is declared
 * with. Descriptions and pairs are read from `@navecss/tokens`, so a change there, or a new atom,
 * changes the file with no edit here.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

import { type AtomDefinition, atoms } from '../src/atoms.ts'
import { buildPaletteRecord, derivePaletteDescriptions } from './palette-descriptions.ts'

interface DeclaredPair {
  readonly against: string
  readonly class: string
}

export interface ColorNoteSources {
  /**
   * The declared pairs of each color, as `tokens.json` has them; its `comment` is a string.
   */
  readonly adjacency: Readonly<Record<string, readonly DeclaredPair[] | string>>
  readonly atomTable: Readonly<Record<string, AtomDefinition>>
  /**
   * What each color is for, by custom property.
   */
  readonly descriptions: ReadonlyMap<string, string>
}

const DECLARED_WITH =
  "\"Declared with\" lists the color pairs `@navecss/tokens` declares for text. Nave's build measures the declared pairs on the values Nave ships, and stops if one falls below Nave's own floor. A combination that is not declared is not measured. If you change a token's value or the seed, the contrast of the result is yours to check."

const NOT_ON_A_TOOLTIP =
  'No text atom is declared on `surface.inverse`, the background of a `@navecss/base-ui` tooltip.'

const BORDER_DEFAULT = '--nave-color-border-default'
const NOT_A_BOUNDARY = 'Not a control boundary: use `--nave-color-border-control` for that.'

const propertyOf = (slot: string): string => `--nave-color-${slot.replaceAll('.', '-')}`

/**
 *
 */
function readAdjacency(): ColorNoteSources['adjacency'] {
  const file = fileURLToPath(import.meta.resolve('@navecss/tokens/tokens.json'))
  const source = JSON.parse(readFileSync(file, 'utf8')) as {
    $extensions: { 'dev.navecss.theming': { adjacency: ColorNoteSources['adjacency'] } }
  }
  return source.$extensions['dev.navecss.theming'].adjacency
}

/**
 * The colors that `property` has a pair for text with, whichever of the two the pair is listed
 * under, in the order of `tokens.json`.
 */
function textPartners(property: string, adjacency: ColorNoteSources['adjacency']): string[] {
  return Object.entries(adjacency).flatMap(([subject, pairs]) => {
    if (typeof pairs === 'string') return []
    const against = pairs.filter((pair) => pair.class === 'text').map((pair) => pair.against)
    if (propertyOf(subject) === property) return against
    return against.some((slot) => propertyOf(slot) === property) ? [subject] : []
  })
}

/**
 * The color an atom sets as its text or background color. `disabledState` sets one too, for a
 * disabled control only, so it has no row.
 */
function colorSetBy(name: string, { declarations }: AtomDefinition): string | undefined {
  if (name === 'disabledState') return undefined
  const value = declarations.color ?? declarations['background-color'] ?? ''
  return /^var\((--nave-color-[\w-]+)\)$/.exec(value)?.[1]
}

/**
 * The section, as markdown lines. What `sources` leaves out is read from the real files.
 */
export async function renderColorNotes(sources: Partial<ColorNoteSources> = {}): Promise<string[]> {
  const { adjacency = readAdjacency(), atomTable = atoms } = sources
  const descriptions = sources.descriptions ?? derivePaletteDescriptions(await buildPaletteRecord())
  const describe = (property: string): string => {
    const description = descriptions.get(property)
    if (description === undefined)
      throw new Error(`generate-atoms-doc: ${property} has no description`)
    return description
  }

  const rows: string[] = []
  for (const [name, atom] of Object.entries<AtomDefinition>(atomTable)) {
    const color = colorSetBy(name, atom)
    if (color !== undefined) {
      const partners = textPartners(color, adjacency).map((slot) => `\`${slot}\``)
      rows.push(`| \`${name}\` | ${describe(color)} | ${partners.join(', ') || '—'} |`)
    } else if (JSON.stringify(atom).includes(`var(${BORDER_DEFAULT})`)) {
      rows.push(`| \`${name}\` | ${describe(BORDER_DEFAULT)} ${NOT_A_BOUNDARY} | — |`)
    }
  }
  return [
    '## What each color is for',
    '',
    DECLARED_WITH,
    '',
    NOT_ON_A_TOOLTIP,
    '',
    '| Atom | What the color is for | Declared with |',
    '| ---- | --------------------- | ------------- |',
    ...rows,
    '',
  ]
}
