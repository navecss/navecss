/**
 * The layer order reader runs at build time only: `@navecss/core/collect` is the one entry that
 * exports it, no browser-bound entry reaches it, nothing of it lands in a page's assets, and a build
 * with the check writes the same bytes as one with the check stubbed out.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it, vi } from 'vitest'

import type * as LayerOrderCheck from '../src/vite-layer-order.ts'
import type { NavePlugins } from '../src/vite.ts'
import type { Combo, PageApp, PageBuild } from './helpers/layer-order-vite.ts'

import { good, inline, jsfirst } from './helpers/layer-order-vite-pages.ts'
import { buildIn, COMBOS, makePageApp } from './helpers/layer-order-vite.ts'

const CORE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIST = path.join(CORE_ROOT, 'dist')

/**
 * A name only the reader's own source holds: the function that decides whether an unread text
 * could hide one of Nave's names.
 */
const PROBE_IDENTIFIER = 'canHideNaveNames'

/**
 * Every JavaScript file the export map names, by subpath.
 */
function jsEntries(): Record<string, readonly string[]> {
  const { exports } = JSON.parse(readFileSync(path.join(CORE_ROOT, 'package.json'), 'utf8')) as {
    exports: Record<string, unknown>
  }
  const targetsOf = (value: unknown): string[] => {
    if (typeof value === 'string') return /\.c?js$/.test(value) ? [value] : []
    if (typeof value !== 'object' || value === null) return []
    return Object.values(value).flatMap((inner) => targetsOf(inner))
  }
  return Object.fromEntries(
    Object.entries(exports)
      .map(([subpath, value]) => [subpath, [...new Set(targetsOf(value))]] as const)
      .filter(([, files]) => files.length > 0),
  )
}

/**
 * The names a built module exports, read from its `export { ... }` statements.
 */
function exportedNames(file: string): string[] {
  return readFileSync(path.join(CORE_ROOT, file), 'utf8')
    .matchAll(/export\s*\{([^}]*)\}/g)
    .flatMap((match) => match[1]!.split(','))
    .map((part) =>
      part
        .trim()
        .split(/\s+as\s+/)
        .at(-1)!,
    )
    .filter((name) => name !== '')
    .toArray()
}

/**
 * Every file of `dist` the module at `file` reaches through its static imports, itself included.
 */
function closureOf(file: string, seen = new Set<string>()): Set<string> {
  if (seen.has(file)) return seen
  seen.add(file)
  const text = readFileSync(file, 'utf8')
  const specifier = String.raw`['"]((?:\.{1,2})?\/[^'"]+)['"]`
  const imports = new RegExp(
    String.raw`(?:import|export)[^'"]*?from\s*${specifier}|import\s*${specifier}`,
    'g',
  )
  for (const match of text.matchAll(imports)) {
    closureOf(path.resolve(path.dirname(file), match[1] ?? match[2]!), seen)
  }
  return seen
}

/**
 * Whether any file the module at `file` reaches holds the reader's own source.
 */
const canReachReader = (file: string): boolean =>
  [...closureOf(file)].some((reached) => readFileSync(reached, 'utf8').includes(PROBE_IDENTIFIER))

describe('AC-layer-order-guard-08: the reader is exported from @navecss/core/collect only, and reaches no browser bundle', () => {
  it('@navecss/core/collect exports replayLayerOrder, and no other entry of the export map does', () => {
    const exporting = Object.entries(jsEntries())
      .filter(([, files]) => files.some((file) => exportedNames(file).includes('replayLayerOrder')))
      .map(([subpath]) => subpath)

    expect(exporting).toEqual(['./collect'])
  })

  it('guard: the built collect entry reaches the reader’s own source', () => {
    expect(canReachReader(path.join(DIST, 'collect.js'))).toBe(true)
  })

  it('no browser-bound entry (cx, atoms, layers) reaches it; control: a scratch entry that imports collect does', () => {
    const scratch = mkdtempSync(path.join(tmpdir(), 'nave-entry-'))
    try {
      const entry = path.join(scratch, 'entry.js')
      writeFileSync(entry, `import ${JSON.stringify(path.join(DIST, 'collect.js'))}\n`)

      expect(canReachReader(path.join(DIST, 'cx.js'))).toBe(false)
      expect(canReachReader(path.join(DIST, 'atoms.js'))).toBe(false)
      expect(readFileSync(path.join(DIST, 'layers.css'), 'utf8')).not.toContain(PROBE_IDENTIFIER)
      expect(canReachReader(entry)).toBe(true)
    } finally {
      rmSync(scratch, { force: true, recursive: true })
    }
  })
})

/**
 * A plugin whose layer order check does nothing: the source plugin loaded with the check's module
 * stubbed at its export.
 */
async function stubbedPlugin(): Promise<NavePlugins> {
  vi.resetModules()
  vi.doMock('../src/vite-layer-order.ts', async (load) => ({
    ...(await load<typeof LayerOrderCheck>()),
    checkLayerOrder: () => {},
  }))
  const { navePlugin } = await import('../src/vite.ts')
  vi.doUnmock('../src/vite-layer-order.ts')
  vi.resetModules()
  return navePlugin()
}

/**
 * The plugin as it ships.
 */
async function realPlugin(): Promise<NavePlugins> {
  const { navePlugin } = await import('../src/vite.ts')
  return navePlugin()
}

/**
 * `app` built with `plugin`.
 */
async function buildWith(app: PageApp, combo: Combo, plugin: NavePlugins): Promise<PageBuild> {
  const scratch = makePageApp(app)
  try {
    return await buildIn(scratch.root, combo, [plugin])
  } finally {
    scratch.dispose()
  }
}

const TWO_VITES = COMBOS.filter(
  (combo) => combo.transformer === 'postcss' && combo.cssMinify === undefined,
)

afterAll(() => {
  vi.doUnmock('../src/vite-layer-order.ts')
})

describe.each(TWO_VITES)(
  'AC-layer-order-guard-08, -13 and -26: the check adds nothing to the output (Vite $vite)',
  (combo) => {
    it.each([
      ['good', good],
      ['jsfirst', () => jsfirst()],
      ['inline', inline],
    ])(
      '%s: every file, HTML included, is byte-identical to a build with the check stubbed',
      async (_name, page) => {
        const real = await buildWith(page(), combo, await realPlugin())
        const stubbed = await buildWith(page(), combo, await stubbedPlugin())

        expect(real.failed, real.error).toBe(false)
        expect(Object.keys(real.files).toSorted((a, b) => a.localeCompare(b))).toEqual(
          Object.keys(stubbed.files).toSorted((a, b) => a.localeCompare(b)),
        )
        for (const [name, text] of Object.entries(real.files))
          expect(text, name).toBe(stubbed.files[name])
      },
    )

    it('no JavaScript or CSS file of good’s build holds the reader’s own source', async () => {
      const build = await buildWith(good(), combo, await realPlugin())

      expect(
        Object.entries(build.files).filter(([, text]) => text.includes(PROBE_IDENTIFIER)),
      ).toEqual([])
    })

    it('control: a scratch plugin that writes a <style> into the page is told apart', async () => {
      const inject = {
        name: 'nave-test-inject',
        transformIndexHtml: (html: string) =>
          html.replace('<head>', '<head><style>@layer a;</style>'),
      }
      const real = await buildWith(good(), combo, await realPlugin())
      const scratch = makePageApp(good())
      try {
        const injected = await buildIn(scratch.root, combo, [inject, await realPlugin()])

        expect(injected.files['index.html']).not.toBe(real.files['index.html'])
      } finally {
        scratch.dispose()
      }
    })
  },
)
