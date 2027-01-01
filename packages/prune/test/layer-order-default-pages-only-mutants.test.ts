/**
 * AC-layer-order-default-50's controls: scratch copies of the source, each with one mistake in how
 * the record judges the App Router's stylesheets, and the inputs each gets wrong.
 */
import { afterAll, describe, expect, it } from 'vitest'

import type { prunePlugin } from '../src/postcss.ts'

import { MUTANTS, PAGES_COUNTED } from './helpers/layer-order-pages-only-mutants.ts'
import { INPUT_ROWS } from './helpers/layer-order-pages-only-rows.ts'
import { mixedBuild, saidOf } from './helpers/layer-order-pages-only.ts'
import { registerParity } from './helpers/layer-order-parity.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'
import { loadSourceVariant, removeSourceVariants } from './helpers/source-variant.ts'

registerIsolation()
registerParity()

afterAll(removeSourceVariants)

/**
 * The inputs the plugin gets wrong, by name.
 */
async function redsOf(plugin?: typeof prunePlugin): Promise<string[]> {
  const reds: string[] = []
  for (const row of INPUT_ROWS) {
    const project = await mixedBuild(row, 'app', plugin)
    const texts = await saidOf(project, 'warn')
    if ((texts.length > 0 ? 'prints' : 'silent') !== row.says) reds.push(row.name)
    project.remove()
  }
  return reds
}

describe('AC-layer-order-default-50: each mistake is caught by an input', () => {
  it('AC-layer-order-default-50: control: the source itself gets every input right', async () => {
    expect(await redsOf()).toEqual([])
  })

  it.each(MUTANTS)('AC-layer-order-default-50: $name', async ({ edits, reds }) => {
    const { prunePlugin: plugin } = await loadSourceVariant(edits)

    expect(await redsOf(plugin)).toEqual(reds)
  })

  it('AC-layer-order-default-50: the Pages Router’s entries taken for the App Router’s: the mixed app itself prints', async () => {
    const { prunePlugin: plugin } = await loadSourceVariant(PAGES_COUNTED)

    expect(await saidOf(await mixedBuild(undefined, 'app', plugin), 'warn')).toEqual([
      'the message',
    ])
  })
})
