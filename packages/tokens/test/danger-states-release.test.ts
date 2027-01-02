/**
 * What the release that adds the danger fill's hover and active colours says, in its two notes.
 * The names are written in full: a reader, and the check of `@navecss/base-ui`'s tokens floor,
 * find the release that ships a custom property by looking for its name in the CHANGELOG.
 */
import { describe, expect, it } from 'vitest'

import { releaseNote } from './helpers/release-text.ts'

const NEW_NAMES = ['--nave-color-feedback-danger-active', '--nave-color-feedback-danger-hover']

const namesIn = (text: string | undefined): string[] =>
  [...new Set(text?.match(/--nave-[\w-]+/g))].toSorted((a, b) => a.localeCompare(b))

describe('AC-base-ui-bridge-63 and -78: both release notes name the two custom properties in full', () => {
  it('the tokens note is a minor, names both, the resting fill and the label, and no other', () => {
    const note = releaseNote(
      'tokens',
      'danger-states-tokens.md',
      'Two new colours for a button filled with the danger colour',
    )
    expect(note?.bump).toBe('minor')
    expect(namesIn(note?.text)).toEqual([
      '--nave-color-feedback-danger',
      ...NEW_NAMES,
      '--nave-color-on-feedback-danger',
    ])
  })

  it('the core note is a patch, says its token list moves, and names exactly the two', () => {
    const note = releaseNote(
      'core',
      'danger-states-core.md',
      "The agent guide's token list (`SKILL.md`) gains",
    )
    expect(note?.bump).toBe('patch')
    expect(namesIn(note?.text)).toEqual(NEW_NAMES)
  })
})
