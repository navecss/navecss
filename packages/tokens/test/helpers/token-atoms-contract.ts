/**
 * The shipped manifest, the sources its two lists call for, and the note that a source which lacks
 * a token atom's property has to get. The note is built here from the manifest and from the words
 * of its reviewed text, never from the code under test.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { shippedThemingPropertyNames } from '../../src/theming/emit.ts'

export const PACKAGE_ROOT = path.resolve(import.meta.dirname, '../..')
export const MANIFEST_FILE = path.join(PACKAGE_ROOT, 'dist/core-contract.json')

export interface Manifest {
  readonly formatVersion: number
  readonly producer: { readonly name: string; readonly version: string }
  readonly tokenAtoms?: Readonly<Record<string, readonly string[]>>
  readonly tokens: readonly string[]
}

export const readShippedManifest = (): Manifest =>
  JSON.parse(readFileSync(MANIFEST_FILE, 'utf8')) as Manifest

/**
 * A stylesheet that declares `names`.
 */
export const cssDeclaring = (names: Iterable<string>): string =>
  `:root {\n${Array.from(names, (name) => `  ${name}: initial;\n`).join('')}}\n`

/**
 * A DTCG source for `names`, without the colors that `build` generates and refuses to meet twice.
 */
export function jsonDeclaring(names: Iterable<string>): string {
  const generated = shippedThemingPropertyNames()
  const own = [...names].filter((name) => !generated.has(name))
  return JSON.stringify(
    Object.fromEntries(
      own.map((name) => [
        name.replace('--nave-', ''),
        { $type: 'dimension', $value: { unit: 'px', value: 1 } },
      ]),
    ),
  )
}

/**
 * Each property that only token atoms read and that is not in `declared`, with its atoms, in the
 * order the stylesheet first reads them.
 */
export function undeclaredFor(
  manifest: Manifest,
  declared: Iterable<string>,
): Record<string, string[]> {
  const present = new Set([...declared, ...manifest.tokens])
  const reads = Object.entries(manifest.tokenAtoms ?? {})
  const properties = new Set(reads.flatMap(([, names]) => names)).difference(present)
  return Object.fromEntries(
    Array.from(properties, (property) => [
      property,
      reads.filter(([, names]) => names.includes(property)).map(([atom]) => atom),
    ]),
  )
}

/**
 * The note, as lines, for what `undeclaredFor` gives.
 */
export function noteFor(undeclared: Readonly<Record<string, readonly string[]>>): string[] {
  const rows = Object.entries(undeclared)
  if (rows.length === 0) return []
  return [
    `Note: ${rows.length} name(s) that only Nave's token atoms read are not declared. That is fine unless the project uses one of the atoms below: without its name, that atom leaves its CSS property unset.`,
    ...rows.map(([property, atoms]) => `  ${property}: ${atoms.join(', ')}`),
  ]
}
