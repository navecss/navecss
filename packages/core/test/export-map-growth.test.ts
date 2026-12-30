/**
 * AC-directive-core-27: the export map only grows, and core gains no
 * dependency. The 0.1.0 baseline below is pinned from the published
 * tarball (`npm pack @navecss/core@0.1.0`), never read from the working
 * manifest.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

// Type-only 0.1.0 names (`AtomName`, `AtomDefinition`, `NavePluginOptions`) have
// no runtime representation to assert on; naming them here means `tsc --noEmit`
// (part of this repo's typecheck gate, run alongside these tests) fails loudly
// if a future change drops one — "has no exported member" — same as a runtime
// removal would fail the assertions below.
import type {
  AtomDefinition as AtomDefinitionFromAtoms,
  AtomName as AtomNameFromAtoms,
} from '../src/atoms.ts'
import type { AtomName as AtomNameFromCx } from '../src/cx.ts'
import type {
  AtomDefinition as AtomDefinitionFromPostcss,
  NavePluginOptions,
} from '../src/postcss.ts'

import * as atomsModule from '../src/atoms.ts'
import * as cxModule from '../src/cx.ts'
import * as postcssModule from '../src/postcss.ts'

type _TypeOnly0_1_0NamesStillExist = [
  AtomNameFromCx,
  AtomNameFromAtoms,
  AtomDefinitionFromAtoms,
  AtomDefinitionFromPostcss,
  NavePluginOptions,
]

const PUBLISHED_0_1_0_EXPORTS = {
  '.': './dist/index.css',
  './layers': './dist/layers.css',
  './no-tokens': './dist/no-tokens.css',
  './reset': './dist/reset.css',
  './atomic': './dist/atomic.css',
  './cx': { types: './dist/cx.d.ts', import: './dist/cx.js' },
  './atoms': { types: './dist/atoms.d.ts', import: './dist/atoms.js' },
  './postcss': { types: './dist/postcss.d.ts', import: './dist/postcss.js' },
  './package.json': './package.json',
} as const

// Value names only — the type-only names (AtomName, AtomDefinition,
// NavePluginOptions) are pinned above via `_TypeOnly0_1_0NamesStillExist`.
const PUBLISHED_0_1_0_DECLARED_VALUE_NAMES = {
  './cx': ['cx'],
  './atoms': ['atomClassMap', 'atoms', 'toClassName'],
  './postcss': ['navePlugin'],
} as const

function manifest(): Record<string, unknown> {
  const manifestPath = path.join(import.meta.dirname, '..', 'package.json')
  return JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, unknown>
}

/**
 * A stylesheet export later gained a `types` condition naming one declaration file that exports
 * nothing, so a side-effect import of it type-checks. Its `default` is still the 0.1.0 file, so the
 * guard compares that file. An entry with any other condition, or any other `types` target, is
 * kept as it is and fails the comparison.
 */
function stylesheetView(entry: unknown): unknown {
  if (typeof entry !== 'object' || entry === null) return entry
  const { default: target, types, ...extra } = entry as Record<string, unknown>
  const isStylesheetEntry =
    types === './dist/css.d.ts' && typeof target === 'string' && Object.keys(extra).length === 0
  return isStylesheetEntry ? target : entry
}

/**
 * A JavaScript entry later gained a `default` condition beside `import`, naming the same file, so
 * a `require()` reaches it. Resolved through `import` it is still the 0.1.0 file, so the guard
 * drops that `default`. A `default` naming any other file is kept and fails the comparison.
 */
function withoutRequireFallback(entry: Record<string, unknown>): Record<string, unknown> {
  const { default: target, ...rest } = entry
  return target === entry.import ? rest : entry
}

/**
 * `./postcss` later nested its conditions (`import: { types, default }` beside a `require`
 * condition) so each loader gets its own declarations. Resolved through `import`, that is still
 * the 0.1.0 pair of files, so the guard compares what the `import` condition reaches, not the
 * literal shape of the entry. The `require` condition is held by `postcss-require.test.ts`.
 *
 * Every other condition is kept in the view and fails the comparison: a further condition nested
 * inside `import`, and a top-level sibling of `import` and `require` (a `node` target listed
 * ahead of `import`, say), either of which could send a loader to a different file. A top-level
 * sibling is kept under its own label, so one that shares a name with a nested condition (a
 * `types` ahead of `import`, which TypeScript reads first) is not overwritten by it.
 */
function importView(entry: unknown): unknown {
  const stylesheet = stylesheetView(entry)
  if (stylesheet !== entry) return stylesheet
  const importEntry = (entry as { import?: unknown } | null)?.import
  if (typeof importEntry === 'string')
    return withoutRequireFallback(entry as Record<string, unknown>)
  if (typeof importEntry !== 'object' || importEntry === null) return entry
  const { import: _import, require: _require, ...siblings } = entry as Record<string, unknown>
  const { types, default: target, ...extra } = importEntry as Record<string, unknown>
  const labelledSiblings = Object.fromEntries(
    Object.entries(siblings).map(([condition, value]) => [`top-level ${condition}`, value]),
  )
  return { types, import: target, ...extra, ...labelledSiblings }
}

/**
 * The real guard: every 0.1.0 key is still present, each with every 0.1.0
 * condition, exactly as published. A function, not inlined into the test
 * body below, so the "removed key" control can run this SAME check against
 * a tampered map and show it throws, rather than asserting a fact about
 * the tampered map alone that never exercises the guard at all.
 */
function assertPublishedExportsPresent(exports: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(PUBLISHED_0_1_0_EXPORTS)) {
    expect(exports).toHaveProperty(key)
    expect(importView(exports[key])).toEqual(value)
  }
}

describe('AC-directive-core-27 — the export map only grows, and core gains no dependency', () => {
  it('keeps every 0.1.0 key, each with every 0.1.0 condition', () => {
    const exports = manifest().exports as Record<string, unknown>
    expect(() => assertPublishedExportsPresent(exports)).not.toThrow()
  })

  it('adds exactly ./check, ./collect, ./vite, ./lightningcss and ./standalone beyond the 0.1.0 keys', () => {
    const exports = manifest().exports as Record<string, unknown>
    const added = Object.keys(exports).filter((k) => !Object.hasOwn(PUBLISHED_0_1_0_EXPORTS, k))
    expect(added.toSorted((a, b) => a.localeCompare(b))).toEqual([
      './check',
      './collect',
      './lightningcss',
      './standalone',
      './vite',
    ])
  })

  it('adds only ./collect, ./lightningcss and ./standalone to what ./check and ./vite already had', () => {
    const exports = manifest().exports as Record<string, unknown>
    const slice2 = new Set([...Object.keys(PUBLISHED_0_1_0_EXPORTS), './check', './vite'])
    const added = Object.keys(exports).filter((k) => !slice2.has(k))
    expect(added.toSorted((a, b) => a.localeCompare(b))).toEqual([
      './collect',
      './lightningcss',
      './standalone',
    ])
  })

  it('exports no host subpath without a green fixture: none of rspack, esbuild, rollup, rolldown, webpack, turbopack', () => {
    const exports = manifest().exports as Record<string, unknown>
    for (const key of Object.keys(exports)) {
      expect(key).not.toMatch(/^\.\/(?:rspack|esbuild|rollup|rolldown|webpack|turbopack)\b/)
    }
  })

  it('keeps dependencies exactly @navecss/tokens, and postcss the sole optional peer', () => {
    const pkg = manifest()
    expect(pkg.dependencies).toEqual({ '@navecss/tokens': 'workspace:^' })
    expect(pkg.peerDependencies).toEqual({ postcss: '^8.4.0' })
    expect(pkg.peerDependenciesMeta).toEqual({ postcss: { optional: true } })
    expect(pkg.optionalDependencies).toBeUndefined()
    expect(pkg.bundledDependencies).toBeUndefined()
  })

  it.each(Object.entries(PUBLISHED_0_1_0_DECLARED_VALUE_NAMES))(
    '%s still exports every 0.1.0 value name',
    (subpath, names) => {
      const modules = {
        './cx': cxModule,
        './atoms': atomsModule,
        './postcss': postcssModule,
      } as const
      const mod = modules[subpath as keyof typeof modules]
      for (const name of names) expect(mod).toHaveProperty(name)
    },
  )

  it("keeps this release's own public surface unchanged: the bin name and the plugin names", () => {
    const pkg = manifest()
    expect(Object.keys(pkg.bin as Record<string, unknown>)).toContain('navecss-core')
    expect(postcssModule.navePlugin().postcssPlugin).toBe('postcss-nave')
  })

  it('reds the real guard against a manifest with one 0.1.0 key removed (control)', () => {
    const tampered: Record<string, unknown> = { ...PUBLISHED_0_1_0_EXPORTS }
    delete tampered['./atoms']
    expect(() => assertPublishedExportsPresent(tampered)).toThrow()
  })

  it('reds the real guard against a top-level condition ahead of import (control)', () => {
    const tampered: Record<string, unknown> = {
      ...PUBLISHED_0_1_0_EXPORTS,
      './postcss': {
        node: './dist/elsewhere.js',
        import: { types: './dist/postcss.d.ts', default: './dist/postcss.js' },
        require: { types: './dist/postcss.d.cts', default: './dist/postcss.cjs' },
      },
    }
    expect(() => assertPublishedExportsPresent(tampered)).toThrow()
  })

  it('reds the real guard against a top-level types ahead of import (control)', () => {
    const tampered: Record<string, unknown> = {
      ...PUBLISHED_0_1_0_EXPORTS,
      './postcss': {
        types: './dist/elsewhere.d.ts',
        import: { types: './dist/postcss.d.ts', default: './dist/postcss.js' },
        require: { types: './dist/postcss.d.cts', default: './dist/postcss.cjs' },
      },
    }
    expect(() => assertPublishedExportsPresent(tampered)).toThrow()
  })

  it('reds the real guard against a default naming another file than import (control)', () => {
    const tampered: Record<string, unknown> = {
      ...PUBLISHED_0_1_0_EXPORTS,
      './cx': { types: './dist/cx.d.ts', import: './dist/cx.js', default: './dist/elsewhere.js' },
    }
    expect(() => assertPublishedExportsPresent(tampered)).toThrow()
  })

  it('keeps a default naming the import file out of the comparison (control)', () => {
    const grown: Record<string, unknown> = {
      ...PUBLISHED_0_1_0_EXPORTS,
      './cx': { types: './dist/cx.d.ts', import: './dist/cx.js', default: './dist/cx.js' },
    }
    expect(() => assertPublishedExportsPresent(grown)).not.toThrow()
  })

  it('reds the real guard against a condition nested inside import (control)', () => {
    const tampered: Record<string, unknown> = {
      ...PUBLISHED_0_1_0_EXPORTS,
      './postcss': {
        import: {
          types: './dist/postcss.d.ts',
          node: './dist/elsewhere.js',
          default: './dist/postcss.js',
        },
        require: { types: './dist/postcss.d.cts', default: './dist/postcss.cjs' },
      },
    }
    expect(() => assertPublishedExportsPresent(tampered)).toThrow()
  })
})
