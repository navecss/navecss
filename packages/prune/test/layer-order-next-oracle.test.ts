/**
 * The reader of a route manifest against what Next.js itself reads out of the same file. The
 * fixtures are one real manifest for each cell, and the value `entryCSSFiles` holds in each was
 * recorded by running the file outside this repository (`fixtures/manifests/README.md`), so the
 * rows have a side that shares no code with the reader.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import { readManifests } from '../src/layer-order-manifest-data.ts'

const FIXTURES = path.join(import.meta.dirname, 'fixtures/manifests')
const CELLS = ['turbopack-16.2.0', 'turbopack-newest', 'webpack-16.2.0', 'webpack-newest']
const PAGE = '/nested/page'

/**
 * The frozen manifest file of a cell, and what Next.js read out of it.
 */
function frozen(cell: string): { expected: unknown; text: string } {
  const text = readFileSync(
    path.join(FIXTURES, cell, 'page_client-reference-manifest.js.txt'),
    'utf8',
  )
  const expected: unknown = JSON.parse(
    readFileSync(path.join(FIXTURES, cell, 'entryCSSFiles.txt'), 'utf8'),
  )
  return { text, expected }
}

describe('AC-layer-order-guard-20: the reader reads real manifests as Next.js does', () => {
  it('holds a fixture for each of the four cells and no other', () => {
    expect(
      readdirSync(FIXTURES)
        .filter((name) => !name.endsWith('.md'))
        .toSorted((a, b) => a.localeCompare(b)),
    ).toEqual(CELLS)
  })

  it.each(CELLS)('%s: the reader returns the entryCSSFiles Next.js reads', (cell) => {
    const { text, expected } = frozen(cell)

    const manifests = readManifests(text)

    expect(Object.keys(manifests ?? {})).toEqual([PAGE])
    expect((manifests?.[PAGE] as { entryCSSFiles?: unknown }).entryCSSFiles).toEqual(expected)
  })

  it.each(CELLS)('%s: control, the recorded value lists stylesheets of the route', (cell) => {
    const lists = Object.values(frozen(cell).expected as Record<string, { path: string }[]>)

    expect(lists.flat().length).toBeGreaterThan(1)
    expect(lists.flat().every((item) => item.path.endsWith('.css'))).toBe(true)
  })

  it.each(CELLS)(
    '%s: control, a file that lists a different stylesheet reads differently',
    (cell) => {
      const { text, expected } = frozen(cell)
      const first = (
        Object.values(expected as Record<string, { path: string }[]>).flat()[0] ?? { path: '' }
      ).path
      const changed = text.replace(path.basename(first), () => 'changed.css')

      const manifests = readManifests(changed)

      expect((manifests?.[PAGE] as { entryCSSFiles?: unknown }).entryCSSFiles).not.toEqual(expected)
    },
  )
})

/**
 * A manifest whose entry lists are a chain of constants, each naming the one before it twice.
 */
function chained(levels: number): string {
  const constants = Array.from({ length: levels }, (_, index) =>
    index === 0
      ? 'const c0 = "static/a.css";'
      : `const c${index} = [c${index - 1}, c${index - 1}];`,
  )
  return [
    'globalThis.__RSC_MANIFEST = globalThis.__RSC_MANIFEST || {};',
    ...constants,
    `globalThis.__RSC_MANIFEST["/page"] = {"entryCSSFiles":{"/x/app/page":c${levels - 1}}};`,
  ].join('\n')
}

describe('AC-layer-order-guard-28: the reader resolves each constant once', () => {
  it('resolves each constant of a chain that names the one before it twice exactly once', () => {
    const levels = 24
    const resolved: string[] = []
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called back with the map as `this` below
    const set = Map.prototype.set
    const spy = vi.spyOn(Map.prototype, 'set').mockImplementation(function (
      this: Map<unknown, unknown>,
      key: unknown,
      value: unknown,
    ) {
      const isNode = typeof (value as { type?: unknown } | null)?.type === 'string'
      if (!isNode && typeof key === 'string' && /^c\d+$/u.test(key)) resolved.push(key)
      return set.call(this, key, value)
    })
    try {
      const manifests = readManifests(chained(levels))

      expect(
        Array.isArray(
          (manifests?.['/page'] as { entryCSSFiles: Record<string, unknown> })?.entryCSSFiles[
            '/x/app/page'
          ],
        ),
      ).toBe(true)
    } finally {
      spy.mockRestore()
    }

    expect(resolved.toSorted((a, b) => a.localeCompare(b))).toEqual(
      Array.from({ length: levels }, (_, index) => `c${index}`).toSorted((a, b) =>
        a.localeCompare(b),
      ),
    )
  })

  it('control: a chain deeper than the reader follows is refused, not read', () => {
    expect(readManifests(chained(40))).toBeUndefined()
  })
})
