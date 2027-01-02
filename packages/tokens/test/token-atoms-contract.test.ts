/**
 * The manifest's two lists: `tokens`, what every project has to declare, and `tokenAtoms`, what
 * each token atom reads. Core's source is read here as text and with its own pattern, so a scan
 * that reads the wrong file, or the right one wrongly, does not agree with itself.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { compareText } from '../src/compare-text.ts'
import {
  buildManifest,
  diffTokenAtoms,
  findUndeclaredAtomTokens,
  scanCoreContractFromDisk,
} from '../src/theming/core-contract.ts'
import {
  buildCoreContractManifest,
  readTokenAtomContract,
  requiredSourceFiles,
} from '../src/theming/core-source.ts'
import { registerScratchCleanup, scratchDir } from './helpers/scratch-dir.ts'
import { PACKAGE_ROOT, readShippedManifest } from './helpers/token-atoms-contract.ts'

registerScratchCleanup()

const CORE_SRC = path.resolve(PACKAGE_ROOT, '../core/src')
const readCore = (file: string): string => readFileSync(path.join(CORE_SRC, file), 'utf8')

const namesIn = (text: string): string[] =>
  [...new Set(text.match(/(?<=var\()--nave-[\w-]+/g))].toSorted(compareText)

/**
 * Each atom of `token-atoms.ts` with the properties its block names, in the order of the file.
 */
function atomsInText(text: string): [string, string[]][] {
  const blocks = text.split(/^ {2}(?=\w+: \{)/m).slice(1)
  return blocks.map((block) => [/^\w+/.exec(block)![0], namesIn(block)])
}

describe('AC-token-atoms-09: the manifest lists what is required, and apart from it what each token atom reads', () => {
  it('AC-token-atoms-09: `tokens` is what the reset and the other atoms read, and `formatVersion` stays 1', () => {
    const manifest = readShippedManifest()

    expect(manifest.formatVersion).toBe(1)
    expect(manifest.tokens).toEqual(namesIn(readCore('reset.css') + readCore('atoms.ts')))
  })

  it('AC-token-atoms-09: `tokenAtoms` has each token atom in the order of the stylesheet, with its sorted names', () => {
    const atoms = atomsInText(readCore('token-atoms.ts'))

    expect(atoms).toHaveLength(60)
    expect(Object.entries(readShippedManifest().tokenAtoms ?? {})).toEqual(atoms)
    expect(readShippedManifest().tokenAtoms?.marginInlineAuto).toEqual([])
  })

  it('AC-token-atoms-09: the recorded contract holds both lists, and the manifest a fresh scan gives', () => {
    const recorded = JSON.parse(
      readFileSync(path.join(PACKAGE_ROOT, 'core-contract.recorded.json'), 'utf8'),
    ) as { tokenAtoms: Record<string, string[]>; tokens: string[] }
    const scanned = buildCoreContractManifest()

    expect(recorded.tokens).toEqual(scanned.tokens)
    expect(Object.entries(recorded.tokenAtoms)).toEqual(Object.entries(scanned.tokenAtoms ?? {}))
    expect(readShippedManifest()).toEqual(scanned)
  })

  it('AC-token-atoms-09: a scan that reads the token atoms into `tokens` does not agree with the source', () => {
    const withThem = scanCoreContractFromDisk([
      ...requiredSourceFiles(CORE_SRC),
      path.join(CORE_SRC, 'token-atoms.ts'),
    ])

    expect(withThem).not.toEqual(readShippedManifest().tokens)
  })

  it('AC-token-atoms-09: only core’s own token-atoms.ts is left out of the required names', () => {
    const dir = scratchDir('nave-required-files-')
    for (const file of ['token-atoms.ts', 'atoms.ts']) writeFileSync(path.join(dir, file), '')

    expect(requiredSourceFiles(dir)).toEqual([path.join(dir, 'atoms.ts')])
  })

  it('AC-token-atoms-09: a property the file reads outside an atom is refused', () => {
    const file = path.join(scratchDir('nave-token-atoms-'), 'token-atoms.ts')
    writeFileSync(
      file,
      "const stray = 'var(--nave-size-stray)'\nexport const tokenAtoms = { a: { declarations: { gap: 'var(--nave-size-a)' } } }\nexport const other = stray\n",
    )

    expect(() => readTokenAtomContract(file)).toThrow('--nave-size-stray')
  })

  it('AC-token-atoms-09: the comparison names an atom that was added, removed, reads something else or moved', () => {
    const recorded = { a: ['--nave-a'], b: ['--nave-b'], c: [] }

    expect(diffTokenAtoms(recorded, { ...recorded })).toEqual([])
    expect(diffTokenAtoms(recorded, { ...recorded, d: ['--nave-d'] }).join('\n')).toContain('d')
    expect(diffTokenAtoms(recorded, { a: ['--nave-a'], c: [] }).join('\n')).toContain('b')
    expect(diffTokenAtoms(recorded, { ...recorded, b: ['--nave-x'] }).join('\n')).toMatch(
      /b.*--nave-b.*--nave-x/,
    )
    expect(diffTokenAtoms(recorded, { b: ['--nave-b'], a: ['--nave-a'], c: [] })).toHaveLength(1)
  })

  it('AC-token-atoms-09: a manifest without `tokenAtoms` reads as having no token atoms', () => {
    const producer = { name: '@navecss/core', version: '0.9.0' }
    const { tokenAtoms: _none, ...older } = buildManifest(['--nave-a'], producer, {
      x: ['--nave-b'],
    })

    expect(findUndeclaredAtomTokens(older, new Set())).toEqual({})
  })
})
