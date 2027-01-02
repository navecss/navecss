/**
 * Scratch copies of the whole of `src/` with a few texts replaced, written into a scratch directory
 * beside it so every import resolves, for the tests that show which row catches which mistake. Not
 * a test file and registers no tests.
 */
import { randomUUID } from 'node:crypto'
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import type * as Hook from '../../src/hook.ts'
import type * as Index from '../../src/index.ts'
import type * as PostCss from '../../src/postcss.ts'
import type { Source } from './linked-folders.ts'

const PACKAGE_DIRECTORY = path.resolve(import.meta.dirname, '../..')

/**
 * The texts to replace in each file, by its name without `.ts`: each is found exactly once.
 */
export type Edits = Readonly<Record<string, readonly (readonly [find: string, put: string])[]>>

/**
 * What a copy exports, and where it is.
 */
export interface SourceVariant extends Source {
  readonly checkBuild: typeof Hook.checkBuild
  readonly directory: string
  readonly prunePlugin: typeof PostCss.prunePlugin
  readonly withNave: typeof Index.withNave
}

const written: string[] = []

/**
 * Replaces each text in the file, and fails on one that is not there exactly once, so an edit that
 * changed nothing is never a quiet pass.
 */
function edit(file: string, edits: Edits[string]): void {
  let text = readFileSync(file, 'utf8')
  for (const [find, put] of edits) {
    const count = text.split(find).length - 1
    if (count !== 1 || find === put) {
      throw new Error(`${path.basename(file)}: ${count} of ${JSON.stringify(find)}, wanted one`)
    }
    text = text.replace(find, () => put)
  }
  writeFileSync(file, text)
}

/**
 * Writes a copy of `src/` with the edits and imports it. `removeSourceVariants()` deletes it.
 */
export async function loadSourceVariant(edits: Edits): Promise<SourceVariant> {
  const directory = path.join(PACKAGE_DIRECTORY, `.nave-next-source-${randomUUID().slice(0, 8)}`)
  written.push(directory)
  cpSync(path.join(PACKAGE_DIRECTORY, 'src'), directory, { recursive: true })
  for (const [name, changes] of Object.entries(edits)) {
    edit(path.join(directory, `${name}.ts`), changes)
  }
  const load = async (name: string): Promise<Partial<SourceVariant>> =>
    (await import(/* @vite-ignore */ path.join(directory, `${name}.ts`))) as Partial<SourceVariant>
  const names = ['entries', 'graph', 'graph-parts', 'hook', 'index', 'postcss']
  const loaded = await Promise.all(names.map((name) => load(name)))
  return { directory, ...Object.assign({}, ...loaded) } as SourceVariant
}

/**
 * Deletes every copy this file wrote.
 */
export function removeSourceVariants(): void {
  for (const directory of written) rmSync(directory, { force: true, recursive: true })
  written.length = 0
}
