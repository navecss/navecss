/**
 * AC-vite-css-target-36: no shipped text offers 'baseline-widely-available' as a `build.cssTarget`
 * (it fails the build there) or mentions Storybook. The shipped text is every package's README,
 * every Markdown file a package's `files` lists, core's agent skill, the root README and the
 * change's changeset, plus the warning's template.
 *
 * "Every CHANGELOG.md is unchanged" is checked at review (`git diff -- '**\/CHANGELOG.md'` is empty).
 */
import { describe, expect, it } from 'vitest'

import {
  baselineOfferedAsCssTarget,
  read,
  shippedMarkdown,
} from './helpers/vite-css-target-docs.ts'
import { A5_TEMPLATE } from './vite-css-target-bytes.ts'

const SHIPPED = shippedMarkdown()

const isMentioningStorybook = (text: string): boolean => /storybook/i.test(text)

/**
 * The shipped files (and the warning's template) whose text satisfies `matches`.
 */
function shippedTextsMatching(isMatching: (text: string) => boolean): string[] {
  const texts: [string, string][] = [
    ...SHIPPED.map((file): [string, string] => [file, read(file)]),
    ['the warning template', A5_TEMPLATE],
  ]
  return texts.filter(([, text]) => isMatching(text)).map(([name]) => name)
}

describe('AC-vite-css-target-36 — no shipped text offers baseline-widely-available as a cssTarget, or mentions Storybook', () => {
  it('reads the shipped set: the root README, every package’s README, CONSUMER-ATOMS.md and the agent skill (a guard that the scan finds them)', () => {
    expect(SHIPPED).toContain('README.md')
    expect(SHIPPED).toContain('packages/core/README.md')
    expect(SHIPPED).toContain('packages/core/CONSUMER-ATOMS.md')
    expect(SHIPPED).toContain('packages/core/skills/navecss/SKILL.md')
    for (const name of ['base-ui', 'prune', 'tokens']) {
      expect(SHIPPED).toContain(`packages/${name}/README.md`)
    }
  })

  it('no shipped text offers baseline-widely-available within a paragraph that names build.cssTarget', () => {
    expect(shippedTextsMatching((text) => baselineOfferedAsCssTarget(text).length > 0)).toEqual([])
  })

  it("control: a scratch README holding `build.cssTarget: 'baseline-widely-available'` reds the clause, and build.target's spelling does not", () => {
    expect(
      baselineOfferedAsCssTarget(
        "Set `build.cssTarget: 'baseline-widely-available'` in your config.",
      ),
    ).toHaveLength(1)
    expect(
      baselineOfferedAsCssTarget(
        "Set `build.cssTarget` to the floor. To keep the old CSS, set `build: { target: 'baseline-widely-available' }`.",
      ),
    ).toEqual([])
    expect(
      baselineOfferedAsCssTarget(
        "Set `build.cssTarget` to the floor. Or use `'baseline-widely-available'` there.",
      ),
    ).toHaveLength(1)
  })

  it('no shipped file contains the word storybook, in any case', () => {
    expect(shippedTextsMatching(isMentioningStorybook)).toEqual([])
  })

  it('control: the Storybook predicate matches a sentence that names Storybook', () => {
    expect(isMentioningStorybook('Storybook builds with Vite too.')).toBe(true)
    expect(isMentioningStorybook('Vite builds it.')).toBe(false)
  })
})
