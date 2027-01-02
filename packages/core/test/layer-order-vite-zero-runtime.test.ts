/**
 * The layer order reader runs at build time only: `@navecss/core/collect` is the one entry that
 * exports it, no browser-bound entry reaches it, nothing of it lands in a page's assets, and a build
 * with the check writes the same bytes as one with the check stubbed out.
 */
import { execFileSync } from 'node:child_process'
import {
  cpSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, describe, expect, it, vi } from 'vitest'

import type * as LayerOrderCheck from '../src/vite-layer-order.ts'
import type { NavePlugins } from '../src/vite.ts'
import type { Combo, PageApp, PageBuild } from './helpers/layer-order-vite.ts'

import {
  good,
  inline,
  jsfirst,
  mainOf,
  pageApp,
  pageHtml,
} from './helpers/layer-order-vite-pages.ts'
import { buildIn, COMBOS, makePageApp } from './helpers/layer-order-vite.ts'

const CORE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIST = path.join(CORE_ROOT, 'dist')

/**
 * A string only the reader and the check hold: the outcome the reader returns when a page cannot
 * be told. A string literal survives minification, where a function's name does not.
 */
const PROBE_IDENTIFIER = 'cannot-tell'

/**
 * The commit of `main` whose plugin the check's builds are compared with.
 */
const MAIN = 'dcf9d6875f3ac05d54e5def7c0e24c8f5161bb4f'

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

  it('guard: of the built JavaScript, only the reader’s chunk and the Vite check hold the probe string', () => {
    const holding = readdirSync(DIST, { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.c?js$/.test(file))
      .filter((file) => readFileSync(path.join(DIST, file), 'utf8').includes(PROBE_IDENTIFIER))

    const reader = closureOf(path.join(DIST, 'collect.js'))

    expect(holding.length).toBeGreaterThan(0)
    expect(
      holding.filter((file) => file !== 'vite.js' && !reader.has(path.join(DIST, file))),
    ).toEqual([])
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
 * `app` built with `plugin`, its `@navecss/core` the package at `core` when one is named.
 */
async function buildWith(
  app: PageApp,
  combo: Combo,
  plugin: NavePlugins,
  core?: string,
): Promise<PageBuild> {
  const scratch = makePageApp(app)
  try {
    if (core !== undefined) {
      const installed = path.join(scratch.root, 'node_modules', '@navecss', 'core')
      rmSync(installed, { force: true, recursive: true })
      symlinkSync(core, installed, 'dir')
    }
    return await buildIn(scratch.root, combo, [plugin])
  } finally {
    scratch.dispose()
  }
}

/**
 * Whether this checkout carries `sha`: a shallow checkout does not.
 */
function hasCommit(sha: string): boolean {
  try {
    const type = execFileSync('git', ['cat-file', '-t', sha], {
      cwd: CORE_ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    return type.trim() === 'commit'
  } catch {
    return false
  }
}

/**
 * A scratch package of core whose source is `main`'s, extracted from the commit with `tar` (never
 * linked), beside this package's own `package.json`, `dist` and atoms, so the two builds read the
 * same stylesheets, know the same atoms and differ only in the plugin.
 */
function mainCore(): string {
  const archive = execFileSync('git', ['archive', MAIN, 'packages/core/src'], {
    cwd: path.resolve(CORE_ROOT, '..', '..'),
    maxBuffer: 64 * 1024 * 1024,
  })
  const root = mkdtempSync(path.join(CORE_ROOT, '.nave-main-core-'))
  execFileSync('tar', ['-x', '-f', '-', '-C', root, '--strip-components=2'], { input: archive })
  cpSync(path.join(CORE_ROOT, 'package.json'), path.join(root, 'package.json'))
  for (const file of ['atoms.ts', 'atom-names.ts', 'token-atoms.ts'])
    cpSync(path.join(CORE_ROOT, 'src', file), path.join(root, 'src', file))
  cpSync(DIST, path.join(root, 'dist'), { recursive: true })
  return root
}

/**
 * `main`'s plugin, loaded from the source of the scratch package at `root`.
 */
async function mainPlugin(root: string): Promise<NavePlugins> {
  const { navePlugin } = (await import(path.join(root, 'src', 'vite.ts'))) as {
    navePlugin: () => NavePlugins
  }
  return navePlugin()
}

const TWO_VITES = COMBOS.filter(
  (combo) => combo.transformer === 'postcss' && combo.cssMinify === undefined,
)

afterAll(() => {
  vi.doUnmock('../src/vite-layer-order.ts')
})

describe.each(TWO_VITES)(
  'AC-layer-order-guard-08, AC-layer-order-guard-13 and AC-layer-order-guard-26: the check adds nothing to the output (Vite $vite)',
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

    it('no JavaScript or CSS file of good’s minified build holds the reader’s own source', async () => {
      const build = await buildWith(good(), combo, await realPlugin())

      expect(
        Object.entries(build.files).filter(([, text]) => text.includes(PROBE_IDENTIFIER)),
      ).toEqual([])
    })

    it('control: a page whose JavaScript calls replayLayerOrder holds the probe string in its minified build', async () => {
      const calling = pageApp(pageHtml(), [], {
        'src/main.ts': `${mainOf('./app.css', './components.css')}import { replayLayerOrder } from '@navecss/core/collect'\nconsole.log(replayLayerOrder([]))\n`,
      })
      const build = await buildWith(calling, combo, await realPlugin())

      expect(build.failed, build.error).toBe(false)
      expect(
        Object.entries(build.files).filter(([, text]) => text.includes(PROBE_IDENTIFIER)).length,
      ).toBeGreaterThan(0)
    })

    it.skipIf(!hasCommit(MAIN))(
      'good, jsfirst and inline: every file is byte-identical to a build with the plugin of main before the check',
      async () => {
        const main = mainCore()
        try {
          const plugin = await mainPlugin(main)
          for (const page of [good, () => jsfirst(), inline]) {
            const real = await buildWith(page(), combo, await realPlugin())
            const before = await buildWith(page(), combo, plugin, main)

            expect(real.failed, real.error).toBe(false)
            expect(Object.keys(real.files).toSorted((a, b) => a.localeCompare(b))).toEqual(
              Object.keys(before.files).toSorted((a, b) => a.localeCompare(b)),
            )
            for (const [name, text] of Object.entries(real.files))
              expect(text, name).toBe(before.files[name])
          }
        } finally {
          rmSync(main, { force: true, recursive: true })
        }
      },
    )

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
