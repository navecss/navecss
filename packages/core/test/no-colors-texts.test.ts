/**
 * What core's `no-tokens.css` header, core's README and the repository's README say of
 * `@navecss/tokens/no-colors`. The wording was reviewed, so each passage is held by its length and
 * digest: a red here is not a test to fix by recomputing one, because the new wording needs the
 * review the current one had. A failure prints the text found.
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const REPO_ROOT = path.resolve(import.meta.dirname, '../../..')
const HEADER = 'packages/core/dist/no-tokens.css'
const CORE_README = 'packages/core/README.md'

const readTracked = (file: string): string => readFileSync(path.join(REPO_ROOT, file), 'utf8')
const digestOf = (text: string): string =>
  createHash('sha256').update(text).digest('hex').slice(0, 16)

interface Passage {
  readonly digest: string
  readonly file: string
  /**
   * What comes right after the passage.
   */
  readonly follows: string
  /**
   * The passage sits inside a paragraph, which the file wraps, so it is read unwrapped.
   */
  readonly isInParagraph?: true
  readonly length: number
  readonly opening: string
  /**
   * What comes right before the passage.
   */
  readonly precedes: string
}

const PASSAGES: Readonly<Record<string, Passage>> = {
  'no-tokens.css, the paragraph for a project whose colours alone differ': {
    digest: 'cd95ee8aa9db066a',
    file: HEADER,
    follows: '\n * WHAT YOU MUST SUPPLY.',
    length: 432,
    opening: ' * IF ONLY YOUR COLOURS DIFFER',
    precedes: "your-generated-tokens.css';\n *\n",
  },
  'no-tokens.css, the first sentence of what to supply': {
    digest: '8cb528d92574c471',
    file: HEADER,
    follows: '\n * A property you do not define is not an error:',
    length: 232,
    opening: ' * WHAT YOU MUST SUPPLY.',
    precedes: '\n',
  },
  'no-tokens.css, the last sentence of why it is a separate entry': {
    digest: '52b54ba4a426c479',
    file: HEADER,
    follows: '\n *\n * Everything else is identical',
    length: 136,
    opening: ' * makes an incomplete token layer look complete.',
    precedes: 'which\n',
  },
  'the root README, rung 5': {
    digest: 'b8095fde6d22d2c5',
    file: 'README.md',
    follows: '\n\nAll seven rungs are supported',
    length: 537,
    opening: '**If only the colours are yours**',
    precedes: 'read the release notes.\n\n',
  },
  'the root README, without a bundler': {
    digest: '404934a364eccd6d',
    file: 'README.md',
    follows: '\n\nThe route has two costs.',
    length: 256,
    opening: 'import, link `@navecss/core/standalone` instead',
    precedes: 'For that\n',
  },
  'core’s README, the /no-tokens row': {
    digest: 'e6ab34e0f506ed73',
    file: CORE_README,
    follows: ' ',
    length: 97,
    opening: 'Entry point with no token values',
    precedes: '| ',
  },
  'core’s README, the file expand links': {
    digest: '7e6af020134155de',
    file: CORE_README,
    follows: '',
    isInParagraph: true,
    length: 88,
    opening: 'For `@navecss/tokens/no-colors`, link',
    precedes: '',
  },
}

const unwrapped = (text: string): string => text.replaceAll('\n', ' ')

describe('AC-non-color-tokens-11: the texts of core and of the repository are the reviewed ones', () => {
  it.each(Object.entries(PASSAGES))('AC-non-color-tokens-11: %s', (_name, passage) => {
    const { digest, file, follows, isInParagraph, length, opening, precedes } = passage
    const text = isInParagraph ? unwrapped(readTracked(file)) : readTracked(file)

    expect(text.split(opening)).toHaveLength(2)

    const at = text.indexOf(opening)
    const found = text.slice(at, at + length)

    expect(digestOf(found), `Text found:\n\n${found}`).toBe(digest)
    expect(text.slice(0, at).endsWith(precedes)).toBe(true)
    expect(text.slice(at + length).startsWith(follows)).toBe(true)
  })
})
