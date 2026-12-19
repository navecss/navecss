/**
 * Scratch copies of the Next.js layer order check's source files, each with one text replacement,
 * written into a scratch directory beside `src/` (ignored by git, as the scratch apps are) so
 * their imports resolve, and imported. Not a test file and
 * registers no tests.
 */
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import type { HookConfig } from '../src/hook.ts'
import type { NaveOptions } from '../src/options.ts'

const SRC = path.resolve(import.meta.dirname, '../src')
const PACKAGE_DIRECTORY = path.resolve(import.meta.dirname, '..')

const COPIED = ['hook', 'layer-order', 'layer-order-manifests', 'layer-order-texts'] as const

export type Copied = (typeof COPIED)[number]

/**
 * One whole-statement replacement: the text to find, exactly once, and what replaces it.
 */
export type Mutation = readonly [find: string, replacement: string]

export type Mutations = Partial<Record<Copied, readonly Mutation[]>>

export interface Variant {
  readonly checkBuild: (
    metadata: { readonly distDir: string; readonly projectDir: string },
    options: NaveOptions,
    config?: HookConfig,
  ) => Promise<void>
  readonly checkLayerOrder: (
    dir: string,
    distDir: string,
  ) => { readonly stops: readonly string[]; readonly warnings: readonly string[] }
  readonly nextInversion: (input: {
    readonly conditions: readonly string[]
    readonly layer: string
    readonly layout: string
    readonly route: string
    readonly stylesheet: string
  }) => string
}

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
 * Writes scratch copies of the check's four source files into a scratch directory, with the
 * replacements applied and the imports among them pointed at the copies and the rest at `src/`,
 * and returns what the copies export. `removeVariants()` deletes them.
 */
export async function loadVariant(mutations: Mutations): Promise<Variant> {
  const prefix = 'variant'
  const directory = path.join(PACKAGE_DIRECTORY, `.nave-next-mutant-${randomUUID().slice(0, 8)}`)
  mkdirSync(directory)
  written.push(directory)
  for (const name of COPIED) {
    const original = readFileSync(path.join(SRC, `${name}.ts`), 'utf8')
    const changed = mutated(name, original, mutations[name] ?? [])
    const wired = changed.replaceAll(/from '\.\/([\w-]+)\.ts'/gu, (_match, imported: string) =>
      (COPIED as readonly string[]).includes(imported)
        ? `from './${prefix}-${imported}.ts'`
        : `from '../src/${imported}.ts'`,
    )
    writeFileSync(path.join(directory, `${prefix}-${name}.ts`), wired)
  }
  const load = async <Exports>(name: Copied): Promise<Exports> =>
    (await import(/* @vite-ignore */ path.join(directory, `${prefix}-${name}.ts`))) as Exports
  const hook = await load<Pick<Variant, 'checkBuild'>>('hook')
  const order = await load<Pick<Variant, 'checkLayerOrder'>>('layer-order')
  const texts = await load<Pick<Variant, 'nextInversion'>>('layer-order-texts')
  return {
    checkBuild: hook.checkBuild,
    checkLayerOrder: order.checkLayerOrder,
    nextInversion: texts.nextInversion,
  }
}

/**
 * Deletes every scratch copy this file wrote.
 */
export function removeVariants(): void {
  for (const file of written) rmSync(file, { force: true, recursive: true })
  written.length = 0
}
