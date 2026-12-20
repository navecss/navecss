/**
 * The reader of a route manifest on a file whose shared lists hold a call: Turbopack on Next.js 16.5
 * writes a long list of file names as `r(start, length, ...)`, and such a call can sit in the shared
 * array `l` beside the list `entryCSSFiles` names as `l[index]`. The reader reads that one element
 * and still refuses every other shape it cannot vouch for. The fixture is a real manifest, and the
 * value Next.js reads out of it was recorded outside this repository
 * (`fixtures/shared-runs/README.md`).
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { readManifests } from '../src/layer-order-manifest-data.ts'

const FIXTURE = path.join(import.meta.dirname, 'fixtures/shared-runs')
const PAGE = '/[locale]/shop/[id]/page'
const TEXT = readFileSync(path.join(FIXTURE, 'page_client-reference-manifest.js.txt'), 'utf8')
const EXPECTED: unknown = JSON.parse(readFileSync(path.join(FIXTURE, 'entryCSSFiles.txt'), 'utf8'))
// The shared array as Next.js wrote it, and the entry of `entryCSSFiles` that names its element 5.
const SHARED =
  'const l = [[s[0],s[1]],[s[2],s[3],s[4]],[],[s[0],s[1],s[6],s[7]],r(2,3,8,2),[{"path":s[10],"inlined":false}],[s[13],s[14]]];'
const NAMED = '"entryCSSFiles":{"[project]/app/layout":l[5]'

/**
 * The fixture with one piece of it replaced, the piece required to be there once.
 */
function changed(from: string, to: string): string {
  expect(TEXT.split(from)).toHaveLength(2)
  return TEXT.replace(from, () => to)
}

/**
 * The fixture with the entry `entryCSSFiles` gives the root layout written as `entry`.
 */
function naming(entry: string): string {
  return changed(NAMED, `"entryCSSFiles":{"[project]/app/layout":${entry}`)
}

describe('the reader reads one element of a shared array that holds a call', () => {
  it('control: the fixture holds a call in l beside the element entryCSSFiles names', () => {
    expect(TEXT).toContain(SHARED)
    expect(TEXT).toContain(NAMED)
    expect(TEXT).toContain('const r = (...a) =>')
  })

  it('returns the entryCSSFiles Next.js reads', () => {
    const manifests = readManifests(TEXT)

    expect(Object.keys(manifests ?? {})).toEqual([PAGE])
    expect((manifests?.[PAGE] as { entryCSSFiles?: unknown }).entryCSSFiles).toEqual(EXPECTED)
  })

  it('reads the element the index names, not another', () => {
    const manifests = readManifests(naming('l[0]'))

    expect(
      (manifests?.[PAGE] as { entryCSSFiles: Record<string, unknown> }).entryCSSFiles[
        '[project]/app/layout'
      ],
    ).toEqual([expect.stringMatching(/\.js$/u), expect.stringMatching(/\.js$/u)])
  })

  it('reads an element of an array written in place', () => {
    const manifests = readManifests(naming('[r(0,1),s[1]][1]'))

    expect(
      (manifests?.[PAGE] as { entryCSSFiles: Record<string, unknown> }).entryCSSFiles[
        '[project]/app/layout'
      ],
    ).toBe('/_next/static/chunks/1dvxboz1jm4n1.js')
  })

  it('reads an element once however often it is named', () => {
    const text = naming('l2[0]').replace(
      SHARED,
      () => `const l1 = [[s[0]]];\nconst l2 = [[l1[0], l1[0]]];\n${SHARED}`,
    )
    const value = (readManifests(text)?.[PAGE] as { entryCSSFiles: Record<string, unknown[]> })
      .entryCSSFiles['[project]/app/layout']!

    expect(value[0]).toBe(value[1])
    expect(value).toEqual([
      ['/_next/static/chunks/08aey24c_b8xc.js'],
      ['/_next/static/chunks/08aey24c_b8xc.js'],
    ])
  })

  // The deepest chain the depth limit lets through, each level naming the one before it twice,
  // reads. That an element is read once, not once per reference, is pinned by the row above.
  it('reads a deep chain in which each level names the one before it twice', () => {
    const levels = Array.from(
      { length: 22 },
      (_, i) => `const a${i + 1} = [[a${i}[0], a${i}[0]]];\n`,
    )
    const text = naming('a22[0]').replace(
      SHARED,
      () => `const a0 = [[s[0]]];\n${levels.join('')}${SHARED}`,
    )
    const value = (readManifests(text)?.[PAGE] as { entryCSSFiles: Record<string, unknown> })
      .entryCSSFiles['[project]/app/layout']

    expect(value).toBeDefined()
  })

  it('control: a different stylesheet in the element reads differently', () => {
    const manifests = readManifests(
      changed('[{"path":s[10],"inlined":false}]', '[{"path":s[11],"inlined":false}]'),
    )

    expect(manifests).toBeDefined()
    expect((manifests?.[PAGE] as { entryCSSFiles?: unknown }).entryCSSFiles).not.toEqual(EXPECTED)
  })
})

describe('the reader still refuses what it cannot vouch for beside a call in the shared array', () => {
  it.each([
    ['an index named by a constant', `const k = 5;\n${SHARED}`, 'l[k]'],
    ['an index written as a string', SHARED, 'l["5"]'],
    ['an index that is not an integer', SHARED, 'l[5.5]'],
    ['an index below the array', SHARED, 'l[-1]'],
    ['an index past the end of the array', SHARED, 'l[7]'],
    ['an element that is itself the call', SHARED, 'l[4]'],
    ['a property read by name, not by index', `const k = 5;\n${SHARED}`, 's.k'],
  ])('%s', (_, declarations, entry) => {
    const text = naming(entry).replace(SHARED, () => declarations)

    expect(text).toContain(declarations)
    expect(readManifests(text)).toBeUndefined()
  })

  it('an element holding a call itself', () => {
    expect(
      readManifests(
        changed('[{"path":s[10],"inlined":false}]', '[{"path":s[10],"inlined":r(10,1)}]'),
      ),
    ).toBeUndefined()
  })

  it('an array written with a spread before the element', () => {
    expect(readManifests(changed('const l = [[s[0],s[1]],', 'const l = [...[s[0],s[1]],'))).toBe(
      undefined,
    )
  })

  it('an array written with a hole before the element', () => {
    expect(readManifests(changed('const l = [[s[0],s[1]],', 'const l = [,'))).toBeUndefined()
  })

  it('an array that is a constant naming another constant', () => {
    const renamed = SHARED.replace('const l', 'const k')

    expect(readManifests(changed(SHARED, `${renamed}const l = k;`))).toBeUndefined()
  })

  it('a shared list that is a call, not an array', () => {
    expect(readManifests(changed(SHARED, 'const l = r(0,15);'))).toBeUndefined()
  })
})
