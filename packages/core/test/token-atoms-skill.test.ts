/**
 * The guide for coding agents lists every token atom in full, one line for each CSS property, and
 * stays under its size limit.
 */
import { Buffer } from 'node:buffer'
import { describe, expect, it } from 'vitest'

import { readText, TOKEN_ATOMS } from './helpers/token-atoms.ts'

const SKILL = readText('packages/core/skills/navecss/SKILL.md')

const lines = (markdown: string): string[] =>
  (markdown.split('\n### Token atoms\n', 2)[1] ?? '').split('\n## ', 1)[0]!.split('\n')

/**
 * The atoms the guide does not list where it should.
 */
function missingFrom(markdown: string): string[] {
  const listed = lines(markdown)
  return Object.entries(TOKEN_ATOMS)
    .filter(([name, { declarations }]) => {
      const [[property, value] = ['', '']] = Object.entries(declarations)
      const line = /^var\(--nave-[\w-]+\)$/.test(value)
        ? listed.filter((text) => text.startsWith(`- \`${property}\`, from \`--nave-`))
        : listed.filter((text) => text === `- \`${name}\`: \`${property}: ${value};\``)
      return line.length !== 1 || !line[0]!.includes(`\`${name}\``)
    })
    .map(([name]) => name)
}

const prose = SKILL.replaceAll(/\s+/g, ' ')

describe('AC-token-atoms-16: the agent guide', () => {
  it('AC-token-atoms-16: every token atom is on its line, by its full name', () => {
    expect(Object.keys(TOKEN_ATOMS)).toHaveLength(60)
    expect(missingFrom(SKILL)).toEqual([])
  })

  it('AC-token-atoms-16: an atom left out of its line is found, and named', () => {
    expect(missingFrom(SKILL.replace('`gapContentSm`, ', ''))).toEqual(['gapContentSm'])
  })

  it.each([
    [
      'the naming rule creates no name',
      'explains the names listed here and does not create others',
    ],
    ['a component rule wins over cx()', 'loses to any component rule that sets the same property'],
    ['the stylesheet’s order decides in cx()', "the order of Nave's stylesheet decides there"],
    ['when a token atom goes in @nave', 'in `@nave` only to move a `cx()` list there as it is'],
    ['CSS comes first', 'Write CSS first. `cx()` is for a small touch'],
  ])('AC-token-atoms-16: it says that %s', (_what, text) => {
    expect(prose).toContain(text)
  })

  it('AC-token-atoms-16: CSS is presented before cx()', () => {
    expect(SKILL.indexOf('## Using `@nave`')).toBeGreaterThan(-1)
    expect(SKILL.indexOf('## Using `@nave`')).toBeLessThan(SKILL.indexOf('\n## `cx()`'))
  })

  it('AC-token-atoms-16: the file is at most 32,768 bytes', () => {
    expect(Buffer.byteLength(SKILL)).toBeLessThanOrEqual(32_768)
  })
})
