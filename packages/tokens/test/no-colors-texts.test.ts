/**
 * What the sheet's header and this package's README say of `@navecss/tokens/no-colors`. The wording
 * was reviewed, so each passage is held by its length and digest: a red here is not a test to fix by
 * recomputing one, because the new wording needs the review the current one had. A failure prints
 * the text found.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { RETHEMING_NOTICE } from '../src/theming/copy-lint.ts'
import { digestOf } from './helpers/release-text.ts'

const PACKAGE_ROOT = path.resolve(import.meta.dirname, '..')
const readOwn = (file: string): string => readFileSync(path.join(PACKAGE_ROOT, file), 'utf8')

interface Passage {
  readonly digest: string
  readonly file: string
  readonly length: number
  readonly opening: string
}

const PASSAGES: Readonly<Record<string, Passage>> = {
  'the header of the sheet': {
    digest: '2004537846cf57ec',
    file: 'dist/no-colors.css',
    length: 1118,
    opening: '/*\n * Nave Design System, every token except the colours.',
  },
  'the row of the exports table': {
    digest: 'c875bd46a4919249',
    file: 'README.md',
    length: 118,
    opening: 'The same stylesheet without the colours',
  },
  'the section on your own colours': {
    digest: '49e57be10e5a3b38',
    file: 'README.md',
    length: 3188,
    opening: '## Your own colours\n',
  },
  'the --source row of the flag table': {
    digest: 'dff3d8a4da0c342d',
    file: 'README.md',
    length: 134,
    opening: '`validate` requires it, also accepts',
  },
}

/**
 * The passage as the file has it: from its opening, which the file holds once, for its length.
 */
function passageIn(text: string, { length, opening }: Passage): string {
  const found = text.split(opening).length - 1
  if (found !== 1) throw new Error(`"${opening}" is in the file ${found} times`)
  const at = text.indexOf(opening)
  return text.slice(at, at + length)
}

describe('AC-non-color-tokens-11: the texts of this package are the reviewed ones', () => {
  it.each(Object.entries(PASSAGES))('AC-non-color-tokens-11: %s', (_name, passage) => {
    const text = passageIn(readOwn(passage.file), passage)

    expect(digestOf(text), `Text found:\n\n${text}`).toBe(passage.digest)
  })

  it('AC-non-color-tokens-11: the header opens the sheet, and its row and section are in place', () => {
    const readme = readOwn('README.md')
    const rows = readme.split('\n').filter((line) => line.startsWith('| `@navecss/tokens/'))
    const headings = readme.split('\n').filter((line) => line.startsWith('## '))
    const section = headings.indexOf('## Your own colours')
    const cssRow = rows.findIndex((row) => row.includes('/css` '))

    expect(readOwn('dist/no-colors.css').startsWith('/*\n * Nave Design System, every')).toBe(true)
    expect(cssRow).toBeGreaterThanOrEqual(0)
    expect(rows.findIndex((row) => row.includes('/no-colors`'))).toBe(cssRow + 1)
    expect(headings.slice(section - 1, section + 2)).toEqual([
      '## Theming',
      '## Your own colours',
      '## Building your own tokens',
    ])
  })
})

/**
 * What is wrong with the notice in the README's section: absent on a line of its own, or not
 * between the `styles/colors.css` block and "Keep the imports in that order".
 */
function noticeProblem(readme: string): string | undefined {
  const start = readme.indexOf('## Your own colours\n')
  const section = readme.slice(start, readme.indexOf('\n## ', start))
  const block = section.indexOf('/* styles/colors.css */')
  if (start === -1 || block === -1) return 'the section or its block is missing'
  const notice = section.indexOf(`\n\n${RETHEMING_NOTICE}\n\n`)
  if (notice === -1) return 'the notice is not on a line of its own'
  const blockEnd = section.indexOf('\n```\n', block)
  const next = section.indexOf('\nKeep the imports in that order')
  return blockEnd < notice && notice < next ? undefined : 'the notice is not beside the block'
}

describe('AC-non-color-tokens-11: the re-theming notice stands beside the colours', () => {
  it('AC-non-color-tokens-11: it is the exported notice, after the block and before "Keep the imports"', () => {
    expect(noticeProblem(readOwn('README.md'))).toBeUndefined()
  })

  it('AC-non-color-tokens-11: control, one word changed, and the notice moved below, each fail', () => {
    const readme = readOwn('README.md')
    const start = readme.indexOf('## Your own colours\n')
    const [before, section] = [readme.slice(0, start), readme.slice(start)]
    const reworded = section.replace(RETHEMING_NOTICE, () =>
      RETHEMING_NOTICE.replace('yours', 'ours'),
    )
    const moved = section
      .replace(`${RETHEMING_NOTICE}\n\n`, '')
      .replace('Your file supplies:\n', () => `${RETHEMING_NOTICE}\n\nYour file supplies:\n`)

    expect(noticeProblem(before + reworded)).toBe('the notice is not on a line of its own')
    expect(noticeProblem(before + moved)).toBe('the notice is not beside the block')
  })
})
