/**
 * Core's atoms as the token atoms' tests read them, and the repository's files as text.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'

import { type AtomDefinition, atoms } from '../../src/atoms.ts'
import { tokenAtoms } from '../../src/token-atoms.ts'

export const CORE_ROOT = path.resolve(import.meta.dirname, '../..')
export const REPO_ROOT = path.resolve(CORE_ROOT, '../..')

export type AtomTable = Readonly<Record<string, AtomDefinition>>

export const ALL_ATOMS: AtomTable = atoms
export const TOKEN_ATOMS: AtomTable = tokenAtoms

export const readText = (relative: string): string =>
  readFileSync(path.join(REPO_ROOT, relative), 'utf8')

/**
 * The properties a value reads.
 */
export const readsIn = (text: string): string[] => text.match(/(?<=var\()--nave-[\w-]+/g) ?? []
