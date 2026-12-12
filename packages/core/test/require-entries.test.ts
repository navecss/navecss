/**
 * Every JavaScript entry point of `@navecss/core` and `@navecss/tokens` loads through `require()`,
 * by package name, from the packed packages, on the Node that runs this suite. CI runs the suite
 * on Node 22.18, the `engines` floor, as well as on the pinned version.
 *
 * Both packages are packed with `npm pack` and unpacked into a scratch project's `node_modules`,
 * the layout an install produces, so the export maps and files under test are the ones a consumer
 * receives. The subpaths come from the packed `exports` maps, so an entry added later is covered
 * without editing this file. Each `require()` runs in a child `node` process, not in vitest's own
 * module pipeline, which loads files differently.
 *
 * A `require()` of an ES module fails in two ways this catches: the export map has no condition
 * that a `require()` matches (`ERR_PACKAGE_PATH_NOT_EXPORTED`), and the module graph uses
 * top-level `await` (`ERR_REQUIRE_ASYNC_MODULE`).
 */
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import { exportTargets, tarballFilename } from './helpers/pack-core.ts'

const PACKAGES_DIR = path.resolve(import.meta.dirname, '..', '..')
const CORE_ROOT = path.join(PACKAGES_DIR, 'core')

const scratch = { dir: '' }

interface Manifest {
  readonly exports: Record<string, unknown>
}

interface Loaded {
  readonly specifier: string
  readonly ok: boolean
  readonly type: string
  readonly code: string | undefined
  readonly message: string | undefined
}

/**
 * Runs `npm` or `tar` (never taken from input) resolved from PATH, so the pack uses the same
 * toolchain a consumer's install does (the reason `helpers/pack-core.ts` gives).
 */
function runTool(command: string, args: string[], cwd?: string): string {
  return execFileSync(command, args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  }) // NOSONAR
}

/**
 * Packs the workspace package `name` and unpacks it at `node_modules/@navecss/<name>` in the
 * scratch project. A copy, not a symlink: Node resolves a module from its real path, and core's
 * entries reach `@navecss/tokens` from beside it in `node_modules`.
 */
function packAndInstall(name: string): void {
  const packDestination = mkdtempSync(path.join(tmpdir(), `nave-${name}-pack-`))
  try {
    const raw = runTool(
      'npm',
      ['pack', '--json', '--pack-destination', packDestination],
      path.join(PACKAGES_DIR, name),
    )
    const target = path.join(scratch.dir, 'node_modules', '@navecss', name)
    mkdirSync(target, { recursive: true })
    const tarball = path.join(packDestination, tarballFilename(raw))
    runTool('tar', ['-xzf', tarball, '-C', target, '--strip-components=1'])
  } finally {
    rmSync(packDestination, { recursive: true, force: true })
  }
}

/**
 * Links the workspace's `postcss`, the optional peer dependency `@navecss/core/postcss` imports,
 * into the scratch project, where a consumer using that entry has installed it.
 */
function linkPostcss(): void {
  const manifest = createRequire(path.join(CORE_ROOT, 'package.json')).resolve(
    'postcss/package.json',
  )
  symlinkSync(path.dirname(manifest), path.join(scratch.dir, 'node_modules', 'postcss'), 'dir')
}

function installedManifest(name: string): Manifest {
  const file = path.join(scratch.dir, 'node_modules', '@navecss', name, 'package.json')
  return JSON.parse(readFileSync(file, 'utf8')) as Manifest
}

/**
 * The subpaths of `name`'s packed export map that reach a JavaScript file through any condition.
 */
function javaScriptSubpaths(name: string): string[] {
  const { exports } = installedManifest(name)
  return Object.keys(exports).filter((subpath) =>
    exportTargets({ [subpath]: exports[subpath] }).some((target) => /\.[cm]?js$/u.test(target)),
  )
}

function specifierOf(name: string, subpath: string): string {
  return subpath === '.' ? `@navecss/${name}` : `@navecss/${name}/${subpath.slice(2)}`
}

/**
 * `require()`s each specifier from a CommonJS script inside the scratch project, in one child
 * `node` process, and reports what each one gave or threw.
 */
function requireEach(specifiers: readonly string[]): Loaded[] {
  const script = `
    const results = ${JSON.stringify(specifiers)}.map((specifier) => {
      try {
        const value = require(specifier)
        return { specifier, ok: value !== undefined && value !== null, type: typeof value }
      } catch (error) {
        return { specifier, ok: false, type: 'thrown', code: error.code, message: error.message }
      }
    })
    process.stdout.write(JSON.stringify(results))
  `
  const output = execFileSync(process.execPath, ['--input-type=commonjs', '-e', script], {
    cwd: scratch.dir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  return JSON.parse(output) as Loaded[]
}

beforeAll(() => {
  scratch.dir = mkdtempSync(path.join(tmpdir(), 'nave-require-entries-'))
  writeFileSync(
    path.join(scratch.dir, 'package.json'),
    JSON.stringify({ name: 'consumer', private: true }),
  )
  packAndInstall('tokens')
  packAndInstall('core')
  linkPostcss()
}, 120_000)

afterAll(() => {
  rmSync(scratch.dir, { recursive: true, force: true })
})

describe.each([
  {
    name: 'core',
    known: ['./atoms', './check', './collect', './cx', './lightningcss', './postcss', './vite'],
  },
  { name: 'tokens', known: ['.', './breakpoints', './build', './js'] },
])('every JavaScript entry of the packed @navecss/$name', ({ name, known }) => {
  it('is found in the export map (control: the list is not empty)', () => {
    expect(javaScriptSubpaths(name)).toEqual(expect.arrayContaining(known))
  })

  it('loads through require() by package name', () => {
    const specifiers = javaScriptSubpaths(name).map((subpath) => specifierOf(name, subpath))
    const failed = requireEach(specifiers).filter((loaded) => !loaded.ok)

    expect(failed).toEqual([])
  })
})

describe('the export map of @navecss/core', () => {
  it('gives each JavaScript entry a default condition naming the file its import condition names', () => {
    const manifest = JSON.parse(
      readFileSync(path.join(CORE_ROOT, 'package.json'), 'utf8'),
    ) as Manifest
    const flat = Object.entries(manifest.exports).filter(
      ([, value]) =>
        typeof value === 'object' &&
        value !== null &&
        typeof (value as { import?: unknown }).import === 'string',
    )
    const mismatched = flat
      .filter(
        ([, value]) =>
          (value as { default?: unknown }).default !== (value as { import: string }).import,
      )
      .map(([subpath]) => subpath)

    expect(flat.map(([subpath]) => subpath)).toEqual(
      expect.arrayContaining([
        './cx',
        './atoms',
        './vite',
        './lightningcss',
        './check',
        './collect',
      ]),
    )
    expect(mismatched).toEqual([])
  })
})

describe('the README of @navecss/core', () => {
  it('says the JavaScript entry points load through require(), and calls none of them import-only', () => {
    const readme = readFileSync(path.join(CORE_ROOT, 'README.md'), 'utf8')
    const start = readme.indexOf('- **ES modules')
    const bullet = readme
      .slice(start)
      .split(/\n- \*\*/u, 1)[0]!
      .replaceAll(/\s+/gu, ' ')

    expect(start).toBeGreaterThanOrEqual(0)
    expect(bullet).toContain(
      'The JavaScript entry points load through `import`, and also through `require()`',
    )
    expect(readme).not.toContain('through `import` only')
    expect(readme).not.toContain('ERR_PACKAGE_PATH_NOT_EXPORTED')
  })
})

const TSC = createRequire(import.meta.url).resolve('typescript/bin/tsc')

const REQUIRE_CX = [
  `import core = require('@navecss/core/cx')`,
  `const name: string = core.cx('flex')`,
  `export = name`,
].join('\n')

const REQUIRE_CX_WRONG_TYPE = [
  `import core = require('@navecss/core/cx')`,
  `const name: number = core.cx('flex')`,
  `export = name`,
].join('\n')

interface CompilerSettings {
  readonly module: 'nodenext' | 'node16' | 'node20' | 'preserve'
  readonly moduleResolution?: 'bundler'
  readonly skipLibCheck: boolean
}

interface Checked {
  readonly status: number
  readonly output: string
}

/**
 * Type-checks one CommonJS (`.cts`) file in the scratch project against the packed declarations.
 */
function typecheck(source: string, settings: CompilerSettings): Checked {
  writeFileSync(path.join(scratch.dir, 'consumer.cts'), source)
  writeFileSync(
    path.join(scratch.dir, 'tsconfig.json'),
    JSON.stringify({
      compilerOptions: {
        module: settings.module,
        ...(settings.moduleResolution && { moduleResolution: settings.moduleResolution }),
        strict: true,
        noEmit: true,
        skipLibCheck: settings.skipLibCheck,
        lib: ['ES2022'],
        types: [],
      },
      files: ['consumer.cts'],
    }),
  )
  try {
    const output = execFileSync(process.execPath, [TSC, '-p', scratch.dir], {
      cwd: scratch.dir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    return { status: 0, output }
  } catch (error) {
    const failed = error as { status?: number; stderr?: string; stdout?: string }
    return { status: failed.status ?? 1, output: `${failed.stdout ?? ''}${failed.stderr ?? ''}` }
  }
}

describe('TypeScript and a require() of @navecss/core/cx, as the README states', () => {
  it('checks it under module nodenext', () => {
    const { status, output } = typecheck(REQUIRE_CX, { module: 'nodenext', skipLibCheck: false })

    expect(status, output).toBe(0)
  })

  it('checks it under module node20', () => {
    const { status, output } = typecheck(REQUIRE_CX, { module: 'node20', skipLibCheck: false })

    expect(status, output).toBe(0)
  })

  it('checks it under module preserve with moduleResolution bundler', () => {
    const { status, output } = typecheck(REQUIRE_CX, {
      module: 'preserve',
      moduleResolution: 'bundler',
      skipLibCheck: false,
    })

    expect(status, output).toBe(0)
  })

  it('checks the types for real under module nodenext (control: a wrong type fails)', () => {
    const { status, output } = typecheck(REQUIRE_CX_WRONG_TYPE, {
      module: 'nodenext',
      skipLibCheck: false,
    })

    expect(status).not.toBe(0)
    expect(output).toContain('TS2322')
  })

  it('reports the require() in the consumer file under module node16, even with skipLibCheck on', () => {
    const { status, output } = typecheck(REQUIRE_CX, { module: 'node16', skipLibCheck: true })

    expect(status).not.toBe(0)
    expect(output).toContain('consumer.cts')
    expect(output).toContain('TS1471')
  })
})
