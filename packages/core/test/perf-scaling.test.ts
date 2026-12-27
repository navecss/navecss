/**
 * The scaling helpers the growth rows share: one passes a subject that grows with its size and reds
 * one that grows with the square of it, the other passes the square and reds the cube, and each
 * size is measured by its fastest run, since background load only ever adds time. The subjects
 * return scripted times, so no row here depends on the machine's speed.
 */
import { describe, expect, it } from 'vitest'

import { assertScalesLinearly, assertScalesQuadratically } from './helpers/perf-scaling.ts'

describe('assertScalesLinearly', () => {
  it('passes a subject whose time grows with its size', async () => {
    const measured = await assertScalesLinearly((size) => size / 100, 100)

    expect(measured.ratio).toBe(4)
  })

  it('reds a subject whose time grows with the square of its size', async () => {
    await expect(assertScalesLinearly((size) => (size * size) / 1000, 100)).rejects.toThrow()
  })

  it('takes the fastest of the three runs at each size: load adds time, never removes it', async () => {
    // One pass makes 7 calls: a warm-up, then 3 at n and 3 at 4n in turn. Two runs at 4n and two
    // at n are slowed by load.
    const script = [10, 30, 40, 10, 200, 12, 200]
    let call = 0
    const measured = await assertScalesLinearly(() => script[call++ % script.length]!, 100)

    expect(measured).toEqual({ n: 100, nMs: 10, fourNMs: 40, ratio: 4 })
  })
})

describe('assertScalesQuadratically', () => {
  it('passes a subject whose time grows with the square of its size', async () => {
    const measured = await assertScalesQuadratically((size) => size ** 2 / 1000, 100)

    expect(measured.ratio).toBe(16)
  })

  it('reds a subject whose time grows with the cube of its size', async () => {
    await expect(assertScalesQuadratically((size) => size ** 3 / 1000, 100)).rejects.toThrow()
  })

  it('passes a ratio just under 32', async () => {
    const measured = await assertScalesQuadratically((size) => (size === 100 ? 10 : 319), 100)

    expect(measured.ratio).toBe(31.9)
  })

  it('reds a ratio of 32', async () => {
    await expect(
      assertScalesQuadratically((size) => (size === 100 ? 10 : 320), 100),
    ).rejects.toThrow()
  })
})
