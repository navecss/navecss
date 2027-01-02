/**
 * What `@navecss/tokens/build` gives a program for the properties that only token atoms read:
 * `build()` in a field of its result, `formatUndeclaredAtomTokens` as the command's own lines, and
 * `validate()` at the end of its report, with the keys it always had.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'

import { build, formatUndeclaredAtomTokens, validate } from '../src/facade.ts'
import { shippedThemingPropertyNames } from '../src/theming/emit.ts'
import { registerScratchCleanup, scratchDir } from './helpers/scratch-dir.ts'
import {
  cssDeclaring,
  jsonDeclaring,
  noteFor,
  PACKAGE_ROOT,
  readShippedManifest,
  undeclaredFor,
} from './helpers/token-atoms-contract.ts'

registerScratchCleanup()

const manifest = readShippedManifest()
const generated = shippedThemingPropertyNames()
const frozen = readFileSync(path.join(PACKAGE_ROOT, 'test/fixtures/complete-at-0.9.0.css'), 'utf8')
const atRelease = frozen.match(/--nave-[\w-]+/g)!
const ownTokens = path.join(PACKAGE_ROOT, 'tokens.json')

const dir = { path: '' }
beforeAll(() => {
  dir.path = scratchDir('nave-token-atoms-api-')
  writeFileSync(path.join(dir.path, 'required.css'), cssDeclaring(manifest.tokens))
  writeFileSync(path.join(dir.path, 'complete.css'), frozen)
  writeFileSync(path.join(dir.path, 'required.json'), jsonDeclaring(manifest.tokens))
  writeFileSync(path.join(dir.path, 'complete.json'), jsonDeclaring(atRelease))
})

const sourceFile = (name: string): string =>
  name === 'tokens.json' ? ownTokens : path.join(dir.path, name)

const JSON_ROWS = [
  ['required.json', undeclaredFor(manifest, generated)],
  ['complete.json', undeclaredFor(manifest, [...atRelease, ...generated])],
  ['tokens.json', {}],
] as const
const ALL_ROWS = [
  ...JSON_ROWS,
  ['required.css', undeclaredFor(manifest, [])],
  ['complete.css', undeclaredFor(manifest, atRelease)],
] as const

describe('AC-token-atoms-11: a program gets the same facts as the command', () => {
  it.each(JSON_ROWS)(
    'AC-token-atoms-11: build() of %s gives each name with its atoms, and an empty object when there is none',
    async (name, undeclared) => {
      const result = await build({
        outDir: path.join(dir.path, `out-${name}`),
        seed: 'oklch(0.55 0.18 250)',
        source: sourceFile(name),
      })

      expect(Object.keys(result)).toContain('undeclaredAtomTokens')
      expect(Object.entries(result.undeclaredAtomTokens)).toEqual(Object.entries(undeclared))
      expect(formatUndeclaredAtomTokens(result.undeclaredAtomTokens)).toEqual(noteFor(undeclared))
    },
  )

  it.each(ALL_ROWS)(
    'AC-token-atoms-11: validate() of %s keeps its keys and ends with the note',
    async (name, undeclared) => {
      const result = await validate({ source: sourceFile(name) })
      const note = noteFor(undeclared)

      expect(new Set(Object.keys(result))).toEqual(new Set(['exitCode', 'output']))
      expect(result.exitCode).toBe(0)
      expect(result.output.filter((line) => line.startsWith('Note: '))).toEqual(note.slice(0, 1))
      expect(result.output.slice(result.output.length - note.length)).toEqual(note)
    },
  )

  it('AC-token-atoms-11: the rows cover a full note, the three new sizes alone, and none', () => {
    const sizes = JSON_ROWS.map(([, undeclared]) => Object.keys(undeclared).length)

    expect(sizes[0]).toBeGreaterThan(3)
    expect(sizes.slice(1)).toEqual([3, 0])
  })

  it('AC-token-atoms-11: there is no line for an empty object', () => {
    expect(formatUndeclaredAtomTokens({})).toEqual([])
  })
})
