/**
 * Scratch copies of the files that decide the opt-in `uncheckedLayerOrder: 'error'`, each with
 * one text replacement, written into a scratch directory beside `src/` so their imports resolve,
 * and imported. It is the mechanism of `layer-order-next-variant.ts` over more files: the stops,
 * the wrapper and its option checks. Not a test file and registers no tests.
 */
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

import type * as Hook from '../src/hook.ts'
import type * as Shown from '../src/layer-order-shown.ts'
import type * as Stops from '../src/layer-order-stops.ts'
import type * as Texts from '../src/layer-order-texts.ts'
import type * as LayerOrder from '../src/layer-order.ts'
import type * as Options from '../src/options.ts'
import type * as WithNave from '../src/with-nave.ts'

const SRC = path.resolve(import.meta.dirname, '../src')
const PACKAGE_DIRECTORY = path.resolve(import.meta.dirname, '..')

const COPIED = [
  'app-router-pages',
  'entries',
  'folders',
  'hook',
  'layer-order',
  'layer-order-manifest-data',
  'layer-order-manifest-lists',
  'layer-order-manifests',
  'layer-order-placement',
  'layer-order-shown',
  'layer-order-stops',
  'layer-order-texts',
  'options',
  'source-files',
  'with-nave',
] as const

export type Copied = (typeof COPIED)[number]

/**
 * One whole-statement replacement: the text to find, exactly once, and what replaces it.
 */
export type Mutation = readonly [find: string, replacement: string]

export type Mutations = Partial<Record<Copied, readonly Mutation[]>>

/**
 * What a variant exports, typed from the source modules it copies.
 */
export interface StrictVariant {
  readonly assertNaveOptions: typeof Options.assertNaveOptions
  readonly checkBuild: typeof Hook.checkBuild
  readonly checkLayerOrder: typeof LayerOrder.checkLayerOrder
  readonly shownWith: typeof Shown.shownWith
  readonly stops: typeof Stops
  readonly texts: typeof Texts
  readonly withNave: typeof WithNave.withNave
}

const written: string[] = []

/**
 * Applies the replacements, each of which must find its text exactly once, so a mutant that
 * changed nothing is an error and never a quiet pass.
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
 * Writes scratch copies of the copied files with the replacements applied and the imports among
 * them pointed at the copies and the rest at `src/`, and returns what the copies export.
 * `removeStrictVariants()` deletes them.
 */
export async function loadStrictVariant(mutations: Mutations): Promise<StrictVariant> {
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
  const hook = await load<Pick<StrictVariant, 'checkBuild'>>('hook')
  const order = await load<Pick<StrictVariant, 'checkLayerOrder'>>('layer-order')
  const options = await load<Pick<StrictVariant, 'assertNaveOptions'>>('options')
  const wrapper = await load<Pick<StrictVariant, 'withNave'>>('with-nave')
  const shown = await load<typeof Shown>('layer-order-shown')
  const stops = await load<typeof Stops>('layer-order-stops')
  const texts = await load<typeof Texts>('layer-order-texts')
  return {
    assertNaveOptions: options.assertNaveOptions,
    checkBuild: hook.checkBuild,
    checkLayerOrder: order.checkLayerOrder,
    shownWith: shown.shownWith,
    stops,
    texts,
    withNave: wrapper.withNave,
  }
}

/**
 * Deletes every scratch copy this file wrote.
 */
export function removeStrictVariants(): void {
  for (const file of written) rmSync(file, { force: true, recursive: true })
  written.length = 0
}
