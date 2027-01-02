/**
 * The three size tokens for page layout: they are in every output that carries the other sizes, in
 * the package and in a build a project runs itself, with their descriptions, and the sentence of
 * `tokens.json` on what conforms holds however many tokens there are.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { compareText } from '../src/compare-text.ts'
import { build } from '../src/facade.ts'
import { registerScratchCleanup, scratchDir } from './helpers/scratch-dir.ts'
import { sourceTokens } from './helpers/token-source.ts'

registerScratchCleanup()

const PACKAGE_ROOT = path.resolve(import.meta.dirname, '..')
const SOURCE = JSON.parse(readFileSync(path.join(PACKAGE_ROOT, 'tokens.json'), 'utf8')) as {
  $extensions: { 'dev.navecss.format': { deviation: string } }
}
const SIZES = [
  ['size.page.prose', '36rem', 'Max width of a page of running text'],
  ['size.page.wide', '72rem', 'Max width of a full page of content'],
  ['size.column.card', '16rem', 'Narrowest column in a grid of cards'],
] as const

const propertyOf = (token: string): string => `--nave-${token.replaceAll('.', '-')}`

type Outputs = ReadonlyMap<string, string>

function outputsIn(dir: string): Outputs {
  const files = readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isFile())
  return new Map(files.map(({ name }) => [name, readFileSync(path.join(dir, name), 'utf8')]))
}

/**
 * The outputs that carry a size today, found by looking for one, and what each lacks of the three.
 * A type file states a name and no value.
 */
function missingIn(outputs: Outputs): { readonly found: string[]; readonly missing: string[] } {
  const found: string[] = []
  const missing: string[] = []
  for (const [file, text] of outputs) {
    if (!/--nave-size-icon-md'?:/.test(text)) continue
    found.push(file)
    for (const [token, value] of SIZES) {
      const valued = file.endsWith('.d.ts') ? 'string' : value
      const line = new RegExp(String.raw`${propertyOf(token)}'?: "?${valued}\b`)
      if (!line.test(text)) missing.push(`${file} lacks ${token}`)
    }
  }
  return { found: found.toSorted(compareText), missing }
}

const WITH_SIZES = ['no-colors.css', 'tokens.css', 'tokens.d.ts', 'tokens.js']

describe('AC-token-atoms-04: the three size tokens reach every output that carries a size', () => {
  it('AC-token-atoms-04: the built package declares them wherever it declares a size', () => {
    const { found, missing } = missingIn(outputsIn(path.join(PACKAGE_ROOT, 'dist')))

    expect(found).toEqual(WITH_SIZES)
    expect(missing).toEqual([])
  })

  it('AC-token-atoms-04: so does a project’s own build from Nave’s token source', async () => {
    const outDir = scratchDir('nave-size-tokens-')
    await build({ outDir, seed: 'oklch(0.55 0.18 250)' })
    const { found, missing } = missingIn(outputsIn(outDir))

    expect(found.length).toBeGreaterThan(0)
    expect(missing).toEqual([])
  })

  it('AC-token-atoms-04: an output that lacks the three is named', () => {
    const outputs = new Map(outputsIn(path.join(PACKAGE_ROOT, 'dist')))
    const cut = outputs.get('no-colors.css')!.replaceAll(/^.*--nave-size-(?:page|column)-.*$/gm, '')
    outputs.set('no-colors.css', cut)

    expect(missingIn(outputs).missing).toEqual(
      SIZES.map(([token]) => `no-colors.css lacks ${token}`),
    )
  })

  it('AC-token-atoms-04: each has its description', () => {
    const described = new Map(
      sourceTokens(SOURCE).map(([name, token]) => [
        name,
        (token as { $description?: string }).$description,
      ]),
    )

    for (const [token, , description] of SIZES) expect(described.get(token)).toBe(description)
  })

  it('AC-token-atoms-04: the sentence on conformance gives no count and names the three exceptions', () => {
    const { deviation } = SOURCE.$extensions['dev.navecss.format']
    const [stated] = deviation.split(' The format closes', 1)

    expect(stated).not.toMatch(/\d+ (?:of|tokens)/)
    expect(stated).toMatch(/every token/i)
    expect(stated!.match(/letterSpacing\.\w+/g)).toEqual([
      'letterSpacing.tight',
      'letterSpacing.normal',
      'letterSpacing.wide',
    ])
  })
})
