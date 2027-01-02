/**
 * The "Atoms" section of the guide for coding agents: a table for each group, then the token atoms
 * by CSS property. Rendering only, split out of `generate-skill.ts` to keep each file under this
 * repository's line-count lint.
 */
import type { SkillGuideSources } from './generate-skill-sources.ts'

import { tokenAtoms } from '../src/token-atoms.ts'
import { renderDeclarations, renderVariantsCell } from './generate-atoms-doc.ts'
import { kebab } from './generate-skill-sources.ts'

/**
 * The built-in atom table, grouped exactly as `ATOMS.md`'s own sections. `disabledState`'s
 * aria-disabled sentence (R23) rides in its own row, appended to the Variants cell beside the
 * `pointer-events: none;` declaration it qualifies (`renderVariantsCell`, shared with
 * `generate-atoms-doc.ts`) — never a separate notes section, which would let the sentence and
 * the declarations it explains drift apart (AC-consumer-constraints-40).
 */
export function renderAtomsSection(sources: SkillGuideSources): string[] {
  const lines: string[] = [
    '## Atoms',
    '',
    'Every built-in atom: the name as written in `@nave` and `cx()`, the declarations it',
    'applies, and its pseudo-class, `@media` or `@container` variants. The token atoms come last,',
    'one line per CSS property.',
    'A name not on this list is not a built-in atom.',
    'A project’s own `navePlugin({ extend })` atoms are not listed here (see Using `@nave` above);',
    'a name that is in neither is not used, so do not invent one.',
    '',
  ]
  for (const [section, names] of sources.sections) {
    if (names.every((name) => Object.hasOwn(tokenAtoms, name))) continue
    lines.push(
      `### ${section}`,
      '',
      '| Atom | Declarations | Variants |',
      '| ---- | ------------ | -------- |',
    )
    for (const name of names) {
      const atom = sources.atomTable[name]!
      const variants = renderVariantsCell(name, atom, sources.disabledStateNote)
      lines.push(`| \`${name}\` | ${renderDeclarations(atom.declarations)} | ${variants} |`)
    }
    lines.push('')
  }
  lines.push(...renderTokenAtoms(sources))
  return lines
}

/**
 * The token atoms, one line per property with every name in full: a table row each would put the
 * guide over its ceiling. The line names the token family, so a value can be read off the name. An
 * atom whose value is not exactly one token has a line of its own, with its declaration.
 */
function renderTokenAtoms(sources: SkillGuideSources): string[] {
  const byProperty = new Map<string, string[]>()
  const single: string[] = []
  for (const name of Object.keys(tokenAtoms)) {
    const { declarations } = sources.atomTable[name]!
    const [property, value] = Object.entries(declarations)[0]!
    const token = /^var\(--nave-([\w-]+)\)$/.exec(value)?.[1]
    if (token === undefined) {
      single.push(`- \`${name}\`: ${renderDeclarations(declarations)}`)
      continue
    }
    // The name is the property in camelCase, then the token without its family.
    const step = kebab(name.slice(property.replaceAll('-', '').length))
    const family = token.slice(0, -step.length)
    const line = `\`${property}\`, from \`--nave-${family}*\``
    byProperty.set(line, [...(byProperty.get(line) ?? []), `\`${name}\``])
  }
  return [
    '### Token atoms',
    '',
    'Where a line names a token family, each atom is named after the CSS property, then the token',
    'without its family: `paddingContentMd` is `padding: var(--nave-spacing-content-md)`. The rule',
    'explains the names listed here and does not create others: `paddingControlMd` does not exist,',
    'though `--nave-spacing-control-md` does.',
    '',
    ...Array.from(byProperty, ([line, names]) => `- ${line}: ${names.join(', ')}`),
    ...single,
    '',
  ]
}
