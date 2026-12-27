/**
 * What the layer order check reads of a stylesheet that many routes list: once, however many
 * routes list it. `readFileSync` is counted by wrapping the real one.
 */
import type * as Fs from 'node:fs'

import { describe, expect, it, vi } from 'vitest'

import {
  goodRoute,
  LAYERS_FILE,
  nextBuild,
  OPTIONS,
  PLAIN_FILE,
  routeListing,
} from './helpers/layer-order-next.ts'
import { compareValues, registerParity } from './helpers/layer-order-parity.ts'
import { registerIsolation } from './helpers/plugin-fixtures.ts'

const reads = vi.hoisted(() => ({ files: [] as string[] }))

vi.mock('node:fs', async (importOriginal) => {
  const actual = await importOriginal<typeof Fs>()
  const readFileSync = ((...args: Parameters<typeof actual.readFileSync>) => {
    reads.files.push(String(args[0]))
    return actual.readFileSync(...args)
  }) as typeof actual.readFileSync
  return { ...actual, readFileSync, default: { ...actual, readFileSync } }
})

registerIsolation()
registerParity()

describe('AC-layer-order-guard-15: a stylesheet that many routes list is read once', () => {
  it.each([1, 5, 40])('%i routes list the root stylesheet and it is read once', async (count) => {
    const { checkLayerOrder } = await import('../src/layer-order.ts')
    const names = Array.from({ length: count }, (_, index) => `route${index}`)
    const routes = [
      goodRoute('ok'),
      ...names.map((dir) => routeListing(dir, [LAYERS_FILE, PLAIN_FILE])),
    ]
    const project = await nextBuild({ shape: 'webpack', routes })
    reads.files.length = 0

    const checked = checkLayerOrder(project.dir, '.next')

    expect(checked).toEqual({ stops: [], warnings: [] })
    const ofLayers = reads.files.filter((file) => file.endsWith(LAYERS_FILE))
    expect(ofLayers, 'the reads of the shared stylesheet').toHaveLength(1)
    const ofPlain = reads.files.filter((file) => file.endsWith(PLAIN_FILE))
    expect(ofPlain, 'the reads of the second shared stylesheet').toHaveLength(1)
    await compareValues({ options: OPTIONS, project })
  })
})
