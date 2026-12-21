/**
 * Scratch copies of the Vite plugin's source files with one text replacement each, written into a
 * scratch directory beside `src/` (ignored by git, as the scratch apps are) so their imports
 * resolve, and imported: the way a criterion shows its check is not satisfied by a plugin that
 * differs in one stated way. Not a test file and registers no tests.
 */
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import type * as Vite from '../../src/vite.ts'

const SRC = path.resolve(import.meta.dirname, '../../src')
const PACKAGE_DIRECTORY = path.resolve(import.meta.dirname, '../..')

const COPIED = [
  'vite',
  'vite-bundle',
  'vite-layer-order',
  'vite-layer-order-messages',
  'vite-options',
] as const

export type Copied = (typeof COPIED)[number]

/**
 * One whole-statement replacement: the text to find, exactly once, and what replaces it.
 */
export type Mutation = readonly [find: string, replacement: string]

export type Mutations = Partial<Record<Copied, readonly Mutation[]>>

const written: string[] = []

/**
 * Applies the replacements to the text, each of which must find its text exactly once, so a
 * mutant that changed nothing is an error and never a quiet pass.
 */
function mutated(name: string, text: string, mutations: readonly Mutation[]): string {
  let result = text
  for (const [find, replacement] of mutations) {
    const count = result.split(find).length - 1
    if (count !== 1) {
      throw new Error(`${name}: expected one occurrence of ${JSON.stringify(find)}, found ${count}`)
    }
    if (find === replacement) throw new Error(`${name}: the replacement changes nothing`)
    result = result.replace(find, () => replacement)
  }
  return result
}

/**
 * Writes scratch copies of the plugin's source files into a scratch directory, with the
 * replacements applied and the imports among them pointed at the copies and the rest at `src/`,
 * and returns the `navePlugin` of the copy. `removeVariants()` deletes them.
 */
export async function loadVariant(mutations: Mutations): Promise<typeof Vite.navePlugin> {
  const prefix = 'variant'
  const directory = path.join(PACKAGE_DIRECTORY, `.nave-strict-mutant-${randomUUID().slice(0, 8)}`)
  mkdirSync(directory)
  written.push(directory)
  for (const name of COPIED) {
    const original = readFileSync(path.join(SRC, `${name}.ts`), 'utf8')
    const changed = mutated(name, original, mutations[name] ?? [])
    const wired = changed.replaceAll(/from '\.\/([\w/-]+)\.ts'/gu, (_match, imported: string) =>
      (COPIED as readonly string[]).includes(imported)
        ? `from './${prefix}-${imported}.ts'`
        : `from '../src/${imported}.ts'`,
    )
    writeFileSync(path.join(directory, `${prefix}-${name}.ts`), wired)
  }
  const loaded = (await import(
    /* @vite-ignore */ path.join(directory, `${prefix}-vite.ts`)
  )) as typeof Vite
  return loaded.navePlugin
}

/**
 * Deletes every scratch copy this file wrote.
 */
export function removeVariants(): void {
  for (const file of written) rmSync(file, { force: true, recursive: true })
  written.length = 0
}
