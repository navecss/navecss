/**
 * What the READMEs say of atoms in markup: what `cx()` is for, its two limits, when to move to a
 * CSS rule, and the two accessibility sentences. Also the header passages that ship in the
 * stylesheets.
 */
import { readdirSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  ATOMIC_HEADER,
  ATOMS_ARE_VISUAL,
  LAYOUT_STEPS,
  NO_TOKENS_HEADER,
  PROMISES_ITEM_6,
} from './fixtures/token-atoms-texts.ts'
import { readText, REPO_ROOT } from './helpers/token-atoms.ts'

const CORE_README = readText('packages/core/README.md')
const ROOT_README = readText('README.md')
const SKILL = readText('packages/core/skills/navecss/SKILL.md')
const READMES = {
  'README.md': ROOT_README,
  'packages/base-ui/README.md': readText('packages/base-ui/README.md'),
  'packages/core/README.md': CORE_README,
  'packages/prune/README.md': readText('packages/prune/README.md'),
  'packages/tokens/README.md': readText('packages/tokens/README.md'),
}

/**
 * The release notes waiting to be published. There are none right after a release.
 */
const CHANGESETS = Object.fromEntries(
  readdirSync(path.join(REPO_ROOT, '.changeset'))
    .filter((file) => file.endsWith('.md') && file !== 'README.md')
    .map((file) => [`.changeset/${file}`, readText(`.changeset/${file}`)]),
)

/**
 * The text under a heading, up to the next heading, without what is folded away in a `<details>`.
 */
function section(markdown: string, heading: string): string {
  const visible = markdown.replaceAll(/<details[\s\S]*?<\/details>/g, '')
  const start = visible.indexOf(`\n${heading}\n`)
  if (start === -1) return ''
  const body = visible.slice(start + heading.length + 2)
  const fences = body.replaceAll(/^```[\s\S]*?^```$/gm, (fence) => fence.replaceAll('#', ' '))
  const next = fences.search(/^#{1,6} /m)
  return next === -1 ? body : body.slice(0, next)
}

const unwrapped = (text: string): string[] =>
  text.split(/\n{2,}/).map((paragraph) => paragraph.replaceAll(/\s*\n\s*/g, ' ').trim())

const cxSection = (markdown: string): string => section(markdown, '### In markup: `cx()`')

/**
 * Which of the two accessibility sentences the `cx()` section does not hold.
 */
const missingFrom = (markdown: string): string[] =>
  [ATOMS_ARE_VISUAL, LAYOUT_STEPS].filter((text) => !unwrapped(cxSection(markdown)).includes(text))

/**
 * Every fence that puts the link color on something other than a link, or takes its underline away.
 */
const linkColorProblems = (markdown: string): string[] =>
  (markdown.match(/^```[\s\S]*?^```$/gm) ?? [])
    .filter((fence) => fence.includes('colorContentLink'))
    .filter(
      (fence) =>
        fence.split('colorContentLink').length - 1 !==
          (fence.match(/<a\s[^>]*colorContentLink/g) ?? []).length ||
        /text-?decoration[^;,}\n]*none/i.test(fence),
    )

describe('AC-token-atoms-15: what the READMEs say of atoms in markup', () => {
  it('AC-token-atoms-15: the promise about atoms is in its list, word for word and in plain sight', () => {
    expect(section(ROOT_README, '### What Nave does not promise')).toContain(PROMISES_ITEM_6)
    expect(ROOT_README).toContain('Markup stays semantic')
  })

  it('AC-token-atoms-15: both accessibility sentences are in the cx() section', () => {
    expect(missingFrom(CORE_README)).toEqual([])
  })

  it('AC-token-atoms-15: the section has both limits, says when to move to CSS, and links to an example that exists', () => {
    const text = unwrapped(cxSection(CORE_README)).join('\n')

    expect(text).toContain('loses to any component rule that sets the same property')
    expect(text).toContain("the order of Nave's stylesheet decides in `cx()`")
    expect(text).toContain('**When to move to CSS.**')
    expect(text).toContain('https://github.com/navecss/navecss#small-touches-with-cx')
    expect(section(ROOT_README, '### Small touches with `cx()`')).toMatch(
      /cx\([\s\S]+@nave paddingContentLg/,
    )
  })

  it.each(Object.entries(READMES))(
    'AC-token-atoms-15: %s does not call cx() an escape hatch or a way out for a project without a plugin',
    (_file, markdown) => {
      const sentences = markdown.replaceAll(/\s+/g, ' ').split(/(?<=[.:]) /)
      const about = sentences.filter((sentence) => /cx\(\)|`cx`/.test(sentence))

      expect(about.filter((sentence) => /escape hatch/i.test(sentence))).toEqual([])
      expect(markdown).not.toContain('Use this if you cannot or do not want to add')
    },
  )

  it('AC-token-atoms-15: the link color is only ever on a link, with its underline', () => {
    const texts = { ...READMES, ...CHANGESETS, 'packages/core/skills/navecss/SKILL.md': SKILL }

    expect(
      Object.entries(texts).flatMap(([file, text]) =>
        linkColorProblems(text).map((fence) => `${file}: ${fence}`),
      ),
    ).toEqual([])
  })

  it('AC-token-atoms-15: a sentence below the next heading, and the link color on a span, are found', () => {
    const wrapped = CORE_README.split(/\n{2,}/).find((paragraph) =>
      paragraph.startsWith('Atoms are visual utilities'),
    )
    const moved = `${CORE_README.replace(`${wrapped}\n\n`, '')}\n## Later\n\n${ATOMS_ARE_VISUAL}\n`
    const span = "```tsx\n<span className={cx('colorContentLink')} />\n```\n"

    expect(wrapped).toBeDefined()
    expect(missingFrom(moved)).toEqual([ATOMS_ARE_VISUAL])
    expect(linkColorProblems(span)).toHaveLength(1)
  })

  it('AC-token-atoms-15: the link color on a span beside a correct link is found', () => {
    const both = [
      '```tsx',
      '<a className={cx(\'colorContentLink\')} href="/docs">Docs</a>',
      "<span className={cx('colorContentLink')} />",
      '```',
      '',
    ].join('\n')

    expect(linkColorProblems(both)).toHaveLength(1)
  })

  it('AC-token-atoms-15: a link that loses its underline through a style object is found', () => {
    const bare = [
      '```tsx',
      "<a className={cx('colorContentLink')} style={{ textDecoration: 'none' }} href=\"/docs\">",
      '  Docs',
      '</a>',
      '```',
      '',
    ].join('\n')

    expect(linkColorProblems(bare)).toHaveLength(1)
  })

  it('AC-token-atoms-15: the link color on a link with its underline is accepted', () => {
    const link = '```tsx\n<a className={cx(\'colorContentLink\')} href="/docs">Docs</a>\n```\n'

    expect(linkColorProblems(link)).toEqual([])
  })

  it('AC-token-atoms-15: a link that keeps its underline and sets another property to none is accepted', () => {
    const link = [
      '```tsx',
      "<a className={cx('colorContentLink')} style={{ textDecoration: 'underline', outline: 'none' }}>",
      '  Docs',
      '</a>',
      '```',
      '',
    ].join('\n')

    expect(linkColorProblems(link)).toEqual([])
  })
})

describe('AC-token-atoms-19: the header passages that ship in the stylesheets', () => {
  it('AC-token-atoms-19: atomic.css shows both ways to apply atoms', () => {
    expect(readText('packages/core/dist/atomic.css')).toContain(ATOMIC_HEADER)
  })

  it('AC-token-atoms-19: no-tokens.css says which names a project has to supply', () => {
    expect(readText('packages/core/dist/no-tokens.css')).toContain(NO_TOKENS_HEADER)
  })
})
