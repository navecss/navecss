/**
 * AC-vite-css-target-15: the floor lives once in code, as engine versions with four renderings,
 * and is not exported. `src/browser-floor.ts` is the one place that spells it; the plugin and the
 * test helpers read it.
 */
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

import type * as FloorModule from '../src/browser-floor.ts'
import type * as ViteModule from '../src/vite.ts'

import {
  FLOOR_BROWSERSLIST,
  FLOOR_ENGINES,
  FLOOR_LIGHTNINGCSS,
  FLOOR_PROSE,
  FLOOR_VITE,
} from '../src/browser-floor.ts'
import { extractFloorSpellings } from './helpers/floor-spellings.ts'
import { bareConfig, cssTargetsOf, FLOOR_APIS } from './helpers/vite-floor.ts'

const CORE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const FLOOR_MODULE = 'browser-floor.ts'
const FLOOR_VERSIONS = /\b(?:chrome125|edge125|firefox128|safari18|ios18)\b/
const FLOOR_QUERIES = /\b(?:chrome 125|edge 125|firefox 128|safari 18|ios_saf 18)\b/
const FLOOR_PACKED = /\b(?:125|128|18)\s*<<\s*16\b/

const scratch: string[] = []
afterEach(() => {
  for (const directory of scratch) {
    rmSync(directory, { force: true, recursive: true })
  }
  scratch.length = 0
})

/**
 * A text with its comments blanked, so a docblock that names a version is not a spelling.
 */
function withoutComments(text: string): string {
  return text.replaceAll(/\/\*[\s\S]*?\*\//g, '').replaceAll(/(^|\s)\/\/.*$/gm, '$1')
}

/**
 * The `.ts` files under `directory`, as paths relative to it.
 */
function typescriptFiles(directory: string): string[] {
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.ts'))
    .map((entry) => path.relative(directory, path.join(entry.parentPath, entry.name)))
}

/**
 * Whether `text` spells the floor as a code form: a Vite list, a browserslist array, a `targets`
 * object, or a packed `125 << 16`.
 */
function hasFloorCodeForm(text: string): boolean {
  const code = withoutComments(text)
  return (
    extractFloorSpellings(code).some((spelling) => spelling.equalsFloor) || FLOOR_PACKED.test(code)
  )
}

/**
 * Whether `text` spells any floor engine version (`chrome125`, `chrome 125`, `125 << 16`).
 */
function hasFloorVersion(text: string): boolean {
  const code = withoutComments(text)
  return FLOOR_VERSIONS.test(code) || FLOOR_QUERIES.test(code) || FLOOR_PACKED.test(code)
}

/**
 * The files under `directory` (relative) that spell the floor as a code form, except the module.
 */
function floorCopiesIn(directory: string): string[] {
  return typescriptFiles(directory)
    .filter((file) => path.basename(file) !== FLOOR_MODULE)
    .filter((file) => hasFloorCodeForm(readFileSync(path.join(directory, file), 'utf8')))
}

/**
 * The files of `directory` (relative) that spell a floor engine version and do not import the module.
 */
function filesSpellingWithoutImport(directory: string): string[] {
  return typescriptFiles(directory)
    .filter((file) => path.basename(file) !== FLOOR_MODULE)
    .filter((file) => {
      const text = readFileSync(path.join(directory, file), 'utf8')
      return hasFloorVersion(text) && !/from\s+['"][^'"]*browser-floor(?:\.ts)?['"]/.test(text)
    })
}

/**
 * The relative `.ts` modules `file` imports.
 */
function relativeImportsOf(file: string): string[] {
  const text = readFileSync(file, 'utf8')
  return text
    .matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g)
    .map((match) => path.resolve(path.dirname(file), match[1]!.replace(/\.js$/, '.ts')))
    .filter((target) => target.endsWith('.ts'))
    .toArray()
}

/**
 * `entry` and every module it reaches by relative imports.
 */
function sourceClosure(entry: string): string[] {
  const seen = new Set<string>()
  const pending = [entry]
  for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
    if (seen.has(file)) {
      continue
    }

    seen.add(file)
    pending.push(...relativeImportsOf(file))
  }
  return [...seen]
}

/**
 * The tsup config's entry names and their source files, as `check` to `src/directive/check.ts`.
 */
function tsupEntries(): Map<string, string> {
  const config = readFileSync(path.join(CORE_ROOT, 'tsup.config.ts'), 'utf8')
  return new Map(
    config
      .matchAll(/(\w+): '(src\/[^']+)'/g)
      .map((match): [string, string] => [match[1]!, match[2]!]),
  )
}

/**
 * The `exports` entries of a manifest that reach the floor module by their target's path.
 */
function exportsNamingFloor(exportMap: Readonly<Record<string, unknown>>): string[] {
  return Object.entries(exportMap)
    .filter(([, target]) => JSON.stringify(target).includes('browser-floor'))
    .map(([key]) => key)
}

describe('AC-vite-css-target-15 — the floor is held once, as engine versions with four renderings', () => {
  it('renders Vite’s list, browserslist’s queries with ios_saf, Lightning CSS’s object and the warning’s prose from the same engine versions', () => {
    const versions = FLOOR_ENGINES.map((engine) => engine.version[0])

    expect(FLOOR_VITE).toEqual(
      FLOOR_ENGINES.map((engine, index) => `${engine.vite}${versions[index]}`),
    )
    expect(FLOOR_BROWSERSLIST).toEqual(
      FLOOR_ENGINES.map((engine, index) => `${engine.browserslist} ${versions[index]}`),
    )
    expect(FLOOR_BROWSERSLIST.at(-1)).toMatch(/^ios_saf /)
    expect(Object.keys(FLOOR_LIGHTNINGCSS).toSorted((a, b) => a.localeCompare(b))).toEqual([
      'chrome',
      'edge',
      'firefox',
      'ios_saf',
      'safari',
    ])
    for (const [index, engine] of FLOOR_ENGINES.entries()) {
      expect(FLOOR_LIGHTNINGCSS[engine.lightningcss]).toBe(versions[index]! << 16)
    }
    expect(FLOOR_PROSE).toBe('Chrome and Edge 125, Firefox 128, Safari 18')
  })

  it('is not exported: no exports entry names it and no name exported by any exports target is one of its own', () => {
    const manifest = JSON.parse(readFileSync(path.join(CORE_ROOT, 'package.json'), 'utf8')) as {
      exports: Record<string, unknown>
    }
    expect(exportsNamingFloor(manifest.exports)).toEqual([])

    const targets = JSON.stringify(manifest.exports).match(/\.\/dist\/[\w.-]+\.c?js/g) ?? []
    expect(targets.length).toBeGreaterThan(0)
    const entries = tsupEntries()
    const reexporting = [...new Set(targets)].flatMap((target) => {
      const sourcePath = entries.get(path.basename(target).replace(/\.c?js$/, ''))
      return sourcePath === undefined ? [] : [path.join(CORE_ROOT, sourcePath)]
    })
    for (const entry of reexporting) {
      const source = readFileSync(entry, 'utf8')
      expect(source, entry).not.toMatch(/export[^;]*\bfrom\s*['"][^'"]*browser-floor/)
      expect(source, entry).not.toMatch(/export\s+(?:const|function)\s+FLOOR_/)
    }
  })

  it('control: a scratch export map naming it reds the row', () => {
    expect(
      exportsNamingFloor({
        './floor': { import: './dist/browser-floor.js' },
        './cx': './dist/cx.js',
      }),
    ).toEqual(['./floor'])
  })

  it('no file under src/ or test/helpers/ other than browser-floor.ts spells the floor as a code form [red at HEAD: vite-app.ts, vite-cli.ts, order-warning-vite.ts]', () => {
    const copies = [
      ...floorCopiesIn(path.join(CORE_ROOT, 'src')).map((file) => `src/${file}`),
      ...floorCopiesIn(path.join(CORE_ROOT, 'test/helpers')).map((file) => `test/helpers/${file}`),
    ]

    expect(copies).toEqual([])
  })

  it('control: a scratch helper holding the Vite list reds the scan, and one holding Vite’s previous targets does not', () => {
    const directory = mkdtempSync(path.join(tmpdir(), 'nave-floor-copies-'))
    scratch.push(directory)
    writeFileSync(
      path.join(directory, 'copy.ts'),
      "export const T = ['chrome125', 'edge125', 'firefox128', 'safari18', 'ios18']\n",
    )
    writeFileSync(
      path.join(directory, 'previous.ts'),
      "export const T = ['chrome111', 'edge111', 'firefox114', 'safari16.4', 'ios16.4']\n",
    )
    writeFileSync(path.join(directory, 'packed.ts'), 'export const T = { chrome: 125 << 16 }\n')
    writeFileSync(path.join(directory, FLOOR_MODULE), "export const T = ['chrome125']\n")

    expect(floorCopiesIn(directory).toSorted((a, b) => a.localeCompare(b))).toEqual([
      'copy.ts',
      'packed.ts',
    ])
  })

  it('every file under src/ and test/helpers/ that spells a floor engine version imports browser-floor.ts [red at HEAD]', () => {
    const unimported = ['src', 'test/helpers'].flatMap((root) =>
      filesSpellingWithoutImport(path.join(CORE_ROOT, root)).map((file) => `${root}/${file}`),
    )

    expect(unimported).toEqual([])
  })

  it('src/vite.ts, or a module it imports, imports browser-floor.ts [red at HEAD]', () => {
    const seen = sourceClosure(path.join(CORE_ROOT, 'src/vite.ts'))

    expect(seen.map((file) => path.basename(file))).toContain(FLOOR_MODULE)
  })

  it(
    'control: changing one engine version in browser-floor.ts changes every rendering and the plugin’s resolved target together [red at HEAD: the plugin sets none]',
    { timeout: 240_000 },
    async () => {
      const directory = mkdtempSync(path.join(CORE_ROOT, '.nave-floor-source-'))
      scratch.push(directory)
      cpSync(path.join(CORE_ROOT, 'src'), path.join(directory, 'src'), { recursive: true })
      const modulePath = path.join(directory, 'src', FLOOR_MODULE)
      const edited = readFileSync(modulePath, 'utf8').replace(
        "lightningcss: 'chrome', version: [125, 0]",
        "lightningcss: 'chrome', version: [126, 0]",
      )
      expect(edited).not.toBe(readFileSync(path.join(CORE_ROOT, 'src', FLOOR_MODULE), 'utf8'))
      writeFileSync(modulePath, edited)
      mkdirSync(path.join(directory, 'app'))

      const floor = (await import(modulePath)) as typeof FloorModule
      const { navePlugin } = (await import(
        path.join(directory, 'src/vite.ts')
      )) as typeof ViteModule
      const config = await FLOOR_APIS['newest 8.x']!.resolveConfig(
        bareConfig(path.join(directory, 'app'), 'postcss', [navePlugin({ atomic: 'all' })]),
        'build',
      )

      expect(floor.FLOOR_VITE).toContain('chrome126')
      expect(floor.FLOOR_BROWSERSLIST).toContain('chrome 126')
      expect(floor.FLOOR_LIGHTNINGCSS.chrome).toBe(126 << 16)
      expect(floor.FLOOR_PROSE).toBe('Chrome 126, Edge 125, Firefox 128, Safari 18')
      expect(cssTargetsOf(config).client).toEqual(floor.FLOOR_VITE)
    },
  )
})
