/**
 * AC-vite-css-target-29: the comparison reads the minor version. Every engine of the floor sits at
 * a whole version, so the floor is mocked to hold a minor, Safari 16.4.
 */
import { describe, expect, it, vi } from 'vitest'

import type * as BrowserFloor from '../src/browser-floor.ts'

import { isCssTargetBelow } from '../src/vite-floor-below.ts'

vi.mock('../src/browser-floor.ts', async (importOriginal) => {
  const original = await importOriginal<typeof BrowserFloor>()
  return {
    ...original,
    FLOOR_ENGINES: original.FLOOR_ENGINES.map((engine) =>
      engine.vite === 'safari' ? { ...engine, version: [16, 4] as const } : engine,
    ),
  }
})

describe('AC-vite-css-target-29: the minor version is compared (a floor with a minor, mocked)', () => {
  it.each([
    ['safari16.3', true],
    ['safari16.4', false],
    ['safari16.5', false],
    ['safari17', false],
    ['safari15.9', true],
  ])('%s is below a Safari 16.4 floor: %s', (target, expected) => {
    expect(isCssTargetBelow(target)).toBe(expected)
  })
})
