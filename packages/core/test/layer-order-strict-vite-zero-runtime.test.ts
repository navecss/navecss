/**
 * AC-layer-order-strict-31, the import closure: nothing the option adds reaches a browser. The
 * browser entries of the package (`cx` and `atoms`) reach, through their imports, neither the
 * module that reads the option nor a stop text, in the source and in the built files; a scratch
 * entry that re-exports `cx` and also imports the plugin's built entry is found by the same walk.
 */
/* eslint-disable unicorn/max-nested-calls -- one assertion reads a closure the way it is built */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import { CORE_ROOT } from './helpers/layer-order-strict-vite.ts'

const SRC = path.join(CORE_ROOT, 'src')
const DIST = path.join(CORE_ROOT, 'dist')

/**
 * What only the option's reading and its stops hold, as string literals that survive a bundler.
 */
const MARKERS = [
  'uncheckedLayerOrder',
  'the build fails because',
  'was not checked on any page',
] as const

/**
 * The source modules that read the option or print a stop.
 */
const READERS = [
  'vite-options.ts',
  'vite-layer-order-messages.ts',
  'vite-layer-order.ts',
  'vite-bundle.ts',
  'vite-used.ts',
  'vite.ts',
] as const

const SPECIFIER = String.raw`['"]((?:\.{1,2})\/[^'"]+)['"]`
const IMPORTS = new RegExp(
  String.raw`(?:import|export)[^'"]*?from\s*${SPECIFIER}|import\s*${SPECIFIER}`,
  'g',
)

/**
 * Every file `file` reaches through its relative imports, itself included. An import written with
 * `.js` is the declaration or source it names, so `.ts` is tried for a source file.
 */
function closureOf(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen
  seen.add(file)
  const text = readFileSync(file, 'utf8')
  for (const match of text.matchAll(IMPORTS)) {
    closureOf(path.resolve(path.dirname(file), match[1] ?? match[2]!), seen)
  }
  return seen
}

/**
 * The markers some file of the closure of `file` holds.
 */
function markersReachedFrom(file: string): string[] {
  const texts = [...closureOf(file)].map((reached) => readFileSync(reached, 'utf8'))
  return MARKERS.filter((marker) => texts.some((text) => text.includes(marker)))
}

describe('AC-layer-order-strict-31: no browser entry reaches the option or a stop', () => {
  it.each(['cx.ts', 'atoms.ts'])(
    'AC-layer-order-strict-31: the source closure of %s reaches none of the modules that read the option',
    (entry) => {
      const reached = [...closureOf(path.join(SRC, entry))].map((file) => path.basename(file))

      for (const reader of READERS) expect(reached).not.toContain(reader)
    },
  )

  it.each(['cx.js', 'atoms.js'])(
    'AC-layer-order-strict-31: the built closure of %s holds no name of the option and no stop text',
    (entry) => {
      expect(markersReachedFrom(path.join(DIST, entry))).toEqual([])
    },
  )

  it('AC-layer-order-strict-31: guard, the built Vite entry does reach all three markers', () => {
    expect(markersReachedFrom(path.join(DIST, 'vite.js'))).toEqual([...MARKERS])
  })

  it('AC-layer-order-strict-31: control, a scratch cx entry that also imports the plugin’s built entry reds the closure clause', () => {
    const directory = mkdtempSync(path.join(os.tmpdir(), 'nave-strict-cx-'))
    try {
      const scratch = path.join(directory, 'cx.js')
      writeFileSync(
        scratch,
        `export * from ${JSON.stringify(path.relative(directory, path.join(DIST, 'cx.js')))}\nexport { navePlugin } from ${JSON.stringify(path.relative(directory, path.join(DIST, 'vite.js')))}\n`,
      )

      expect(markersReachedFrom(scratch)).toEqual([...MARKERS])
    } finally {
      rmSync(directory, { force: true, recursive: true })
    }
  })
})
