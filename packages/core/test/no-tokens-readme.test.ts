/**
 * Core's README says that `@navecss/core/no-tokens` sets no `color-scheme`, and who sets it. The
 * wording was reviewed, so it is held by its size and digest: a red here is not a test to fix by
 * recomputing one, because the new wording needs the review the current one had. A failure prints
 * the text found.
 */
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import postcss from 'postcss'
import { describe, expect, it } from 'vitest'

const REPO_ROOT = path.resolve(import.meta.dirname, '../../..')
const README = readFileSync(path.join(REPO_ROOT, 'packages/core/README.md'), 'utf8')
const REPO_URL = 'https://github.com/navecss/navecss/blob/main/'

/**
 * The text between the last row of the Exports table and the heading after it.
 */
function textAfterExportsTable(): string {
  const [, section] = README.split('\n## Exports\n', 2)
  const [exportsSection] = section!.split('## Trademark\n', 1)
  const lastRow = exportsSection!.lastIndexOf('\n|')
  return exportsSection!.slice(exportsSection!.indexOf('\n', lastRow + 1) + 1)
}

/**
 * The selector and value of each `color-scheme` declaration; a comment that names it is not one.
 */
function colorSchemesIn(file: string): string[] {
  const found: string[] = []
  postcss.parse(readFileSync(path.join(REPO_ROOT, file), 'utf8')).walkDecls((decl) => {
    if (decl.prop === 'color-scheme') {
      found.push(`${(decl.parent as postcss.Rule).selector} ${decl.value}`)
    }
  })
  return found
}

describe('AC-non-color-tokens-15: core’s README says who sets color-scheme beside no-tokens', () => {
  it('AC-non-color-tokens-15: the reviewed paragraph stands alone under the Exports table', () => {
    const between = textAfterExportsTable()
    const paragraph = between.slice(1, -1)

    expect(
      {
        bytes: Buffer.byteLength(paragraph),
        digest: createHash('sha256').update(paragraph).digest('hex').slice(0, 16),
      },
      `Text found between the table and "## Trademark":\n\n${between}`,
    ).toEqual({ bytes: 590, digest: '8ed3c72066b0e33d' })
    expect(between).toBe(`\n${paragraph}\n`)
    expect(README.split(paragraph)).toHaveLength(2)
  })

  it('AC-non-color-tokens-15: the file it links to is tracked at that path', () => {
    const [, linked] = /\]\(([^)]+)\)/.exec(textAfterExportsTable()) ?? []

    expect(linked).toBe(`${REPO_URL}packages/core/src/no-tokens.css`)

    const tracked = execFileSync('git', ['ls-files', linked!.slice(REPO_URL.length)], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
    })

    expect(tracked).toBe('packages/core/src/no-tokens.css\n')
  })

  it('AC-non-color-tokens-15: the built files do what it says', () => {
    // The entry declares no property of its own, so what it sets is what the two files it imports set.
    for (const file of ['no-tokens.css', 'reset.css', 'atomic.css']) {
      expect(colorSchemesIn(`packages/core/dist/${file}`), file).toEqual([])
    }
    expect(colorSchemesIn('packages/tokens/dist/tokens.css')).toEqual([':root light dark'])
  })
})
