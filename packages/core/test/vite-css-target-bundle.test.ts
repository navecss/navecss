/**
 * AC-vite-css-target-32: nothing enters a browser bundle. No browser-facing entry of the built
 * `dist` reaches the module that holds the floor or the plugin's hooks, and the JavaScript a
 * project builds with the default plugin is byte-identical to the one it builds with
 * `build: { target: 'baseline-widely-available' }` stated.
 *
 * The floor module is found by what it holds, not by its file name, because the bundler may inline
 * it into a shared chunk: the Firefox entry of its engine table, `[128, 0]`, or `firefox128`. The
 * plugin's hooks are found by `configEnvironment` or `configResolved`.
 */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

import { navePlugin } from '../src/vite.ts'
import { makeUsedApp } from './helpers/used-atoms-app.ts'
import { buildOutputs } from './helpers/vite-app.ts'
import { bareConfig, FLOOR_APIS } from './helpers/vite-floor.ts'

const CORE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

const FLOOR_MARKER = /\[\s*128\s*,\s*0\s*\]|firefox128/
const HOOKS_MARKER = /\bconfigEnvironment\b|\bconfigResolved\b/
const NODE_ONLY = new Set(['./check', './collect', './lightningcss', './postcss', './vite'])
const RELATIVE_IMPORT = /(?:\bfrom\s*|\bimport\s*\(?\s*)["'](\.[^"']+)["']/g

const scratch: string[] = []
afterEach(() => {
  for (const directory of scratch) {
    rmSync(directory, { force: true, recursive: true })
  }
  scratch.length = 0
})

/**
 * The file an `exports` target resolves to for an `import`, or `undefined` for a CSS file.
 */
function importTarget(target: unknown): string | undefined {
  const resolved =
    typeof target === 'string'
      ? target
      : ((target as Record<string, unknown>).import ?? (target as Record<string, unknown>).default)
  const file = typeof resolved === 'string' ? resolved : importTarget(resolved)
  return file?.endsWith('.js') ? file : undefined
}

/**
 * The browser-facing exports of the manifest: every export that is not Node-only, a CSS file or
 * `package.json`, as export name to the dist file it loads.
 */
function browserFacingEntries(
  exportMap: Readonly<Record<string, unknown>>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(exportMap)
      .filter(([name]) => name !== '.' && name !== './package.json' && !NODE_ONLY.has(name))
      .flatMap(([name, target]) => {
        const file = importTarget(target)
        return file === undefined ? [] : [[name, file] as const]
      }),
  )
}

/**
 * The files of `directory` an entry file reaches by static `import` and `export ... from`.
 */
function closureOf(directory: string, entry: string): Set<string> {
  const seen = new Set<string>()
  const pending = [path.resolve(directory, entry)]
  for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
    if (seen.has(file)) continue
    seen.add(file)
    const text = readFileSync(file, 'utf8')
    for (const match of text.matchAll(RELATIVE_IMPORT)) {
      pending.push(path.resolve(path.dirname(file), match[1]!))
    }
  }
  return seen
}

/**
 * The files of `closure` holding a floor or hooks marker.
 */
function reachedFiles(closure: ReadonlySet<string>): string[] {
  return [...closure]
    .filter((file) => {
      const text = readFileSync(file, 'utf8')
      return FLOOR_MARKER.test(text) || HOOKS_MARKER.test(text)
    })
    .map((file) => path.basename(file))
}

const manifest = JSON.parse(readFileSync(path.join(CORE_ROOT, 'package.json'), 'utf8')) as {
  exports: Record<string, unknown>
}

describe('AC-vite-css-target-32 — no browser-facing entry reaches the floor, and the JavaScript is unchanged', () => {
  it('has browser-facing entries to walk: at least ./cx and ./atoms (a guard that the walk sees something)', () => {
    expect(Object.keys(browserFacingEntries(manifest.exports))).toEqual(
      expect.arrayContaining(['./cx', './atoms']),
    )
  })

  it('no browser-facing export’s import closure in dist reaches the floor module or the plugin’s hooks', () => {
    const reached = Object.entries(browserFacingEntries(manifest.exports)).map(([name, file]) => [
      name,
      reachedFiles(closureOf(CORE_ROOT, file)),
    ])

    expect(reached.filter(([, files]) => files!.length > 0)).toEqual([])
  })

  it('control: the same walk from ./vite does reach the floor module [red at HEAD: the plugin does not import it]', () => {
    const vite = importTarget(manifest.exports['./vite'])!
    const holders = [...closureOf(CORE_ROOT, vite)].filter((file) =>
      FLOOR_MARKER.test(readFileSync(file, 'utf8')),
    )

    expect(holders.length).toBeGreaterThan(0)
  })

  it('control: the same walk from ./vite reaches the plugin’s hooks, so the hooks marker sees what it forbids', () => {
    const vite = importTarget(manifest.exports['./vite'])!
    const holders = [...closureOf(CORE_ROOT, vite)].filter((file) =>
      HOOKS_MARKER.test(readFileSync(file, 'utf8')),
    )

    expect(holders.length).toBeGreaterThan(0)
  })

  it('control: a scratch browser entry importing a chunk that holds the floor reds the row', () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'nave-bundle-walk-'))
    scratch.push(directory)
    writeFileSync(path.join(directory, 'floor.js'), 'export const T = [{ version: [128, 0] }]\n')
    writeFileSync(
      path.join(directory, 'entry.js'),
      "import { T } from './floor.js'\nexport { T }\n",
    )
    writeFileSync(path.join(directory, 'clean.js'), 'export const U = 1\n')

    expect(reachedFiles(closureOf(directory, 'entry.js'))).toEqual(['floor.js'])
    expect(reachedFiles(closureOf(directory, 'clean.js'))).toEqual([])
  })

  it.each(Object.entries(FLOOR_APIS))(
    'on Vite %s, the JavaScript with the default plugin is byte-identical to the one with build.target stated, and holds none of the floor or the warning',
    { timeout: 240_000 },
    async (_name, api) => {
      const app = makeUsedApp({
        'index.html': '<!doctype html><script type="module" src="/src/main.js"></script>',
        'src/main.js':
          "import '@navecss/tokens/css'\nimport { cx } from '@navecss/core/cx'\nconsole.log(cx('flex'))\n",
      })
      try {
        const plugins = [navePlugin({ atomic: 'all' })]
        const byDefault = await buildOutputs(bareConfig(app.root, 'postcss', plugins), api)
        const stated = await buildOutputs(
          bareConfig(app.root, 'postcss', plugins, {
            build: { target: 'baseline-widely-available' },
          }),
          api,
        )

        expect(byDefault.js.length).toBeGreaterThan(0)
        expect(byDefault.js).toBe(stated.js)
        for (const absent of [
          'chrome125',
          'firefox128',
          'light-dark(',
          'navePlugin(): the CSS target',
        ]) {
          expect(byDefault.js).not.toContain(absent)
        }
      } finally {
        app.dispose()
      }
    },
  )
})
