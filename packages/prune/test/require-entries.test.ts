/**
 * Every JavaScript entry point of `@navecss/prune` loads through `require()`, by package name,
 * from the packed package, on the Node that runs this suite. CI runs the suite on Node 22.18, the
 * `engines` floor, as well as on the pinned version.
 *
 * The package is packed with `npm pack` and unpacked into a scratch project's `node_modules`, the
 * layout an install produces, so the export map and files under test are the ones a consumer
 * receives. Each `@navecss` package it depends on or peers on is packed and unpacked the same way,
 * and every other dependency and peer is linked from the workspace. The subpaths come from the
 * packed `exports` map, so an entry added later is covered without editing this file. Each
 * `require()` runs in a child `node` process, not in vitest's own module pipeline, which loads
 * files differently.
 *
 * A `require()` of `.` or `./postcss` takes the `require` condition: a one-line CommonJS file that
 * loads the ES module through `require()` and re-exports it, so the ES module graph behind each
 * entry is loaded as well.
 *
 * A `require()` of an ES module fails in two ways this catches: the export map has no condition
 * that a `require()` matches (`ERR_PACKAGE_PATH_NOT_EXPORTED`), and the module graph uses
 * top-level `await` (`ERR_REQUIRE_ASYNC_MODULE`).
 */
import { execFileSync } from 'node:child_process'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const NAME = 'prune'
const PACKAGE_DIR = path.resolve(import.meta.dirname, '..')
const PACKAGES_DIR = path.dirname(PACKAGE_DIR)

const scratch = { dir: '' }

interface Manifest {
  readonly exports: unknown
  readonly dependencies?: Record<string, string>
  readonly optionalDependencies?: Record<string, string>
  readonly peerDependencies?: Record<string, string>
  readonly peerDependenciesMeta?: Record<string, { readonly optional?: boolean }>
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
 * toolchain a consumer's install does.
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
 * The tarball filename `npm pack --json` reports, from either reply shape: an array of entries
 * (npm 11 and earlier) or an object of entries keyed by package name (npm 12).
 */
function tarballFilename(raw: string): string {
  const parsed: unknown = JSON.parse(raw)
  const entries: unknown[] = Array.isArray(parsed) ? parsed : Object.values(parsed ?? {})
  const entry = entries[0]
  if (entry === null || typeof entry !== 'object') {
    throw new Error('npm pack --json produced no tarball entry')
  }
  const filename = (entry as { filename?: unknown }).filename
  if (typeof filename !== 'string') {
    throw new TypeError('npm pack --json produced a tarball entry with no filename')
  }
  return filename
}

function readManifest(directory: string): Manifest {
  return JSON.parse(readFileSync(path.join(directory, 'package.json'), 'utf8')) as Manifest
}

function installedDirectory(name: string): string {
  return path.join(scratch.dir, 'node_modules', '@navecss', name)
}

/**
 * Links `dependency`, as the workspace package at `from` resolves it, into the scratch project. A
 * link to the real path, so what it imports in turn resolves where the workspace installed it.
 */
function link(dependency: string, from: string): void {
  const target = path.join(scratch.dir, 'node_modules', dependency)
  if (existsSync(target)) return
  mkdirSync(path.dirname(target), { recursive: true })
  symlinkSync(realpathSync(path.join(from, 'node_modules', dependency)), target, 'dir')
}

/**
 * Whether the manifest marks `dependency` optional: an `optionalDependencies` entry, or a peer
 * whose `peerDependenciesMeta` says so.
 */
function isOptional(manifest: Manifest, dependency: string): boolean {
  return (
    manifest.optionalDependencies?.[dependency] !== undefined ||
    manifest.peerDependenciesMeta?.[dependency]?.optional === true
  )
}

function isInstalledIn(directory: string, dependency: string): boolean {
  return existsSync(path.join(directory, 'node_modules', dependency))
}

/**
 * Packs the workspace package `name` and unpacks it at `node_modules/@navecss/<name>` in the
 * scratch project, then installs what its packed manifest depends on and peers on: an `@navecss`
 * package the same way, always, and anything else by a link. A non-`@navecss` dependency or peer
 * marked optional is linked when the workspace package has it installed and skipped when it does
 * not; a required one must be there. A copy, not a symlink: Node resolves a module from its real
 * path, and an entry reaches the packages it imports from beside it in `node_modules`.
 */
function install(name: string): void {
  const target = installedDirectory(name)
  if (existsSync(target)) return
  const source = path.join(PACKAGES_DIR, name)
  const packDestination = mkdtempSync(path.join(tmpdir(), `nave-${name}-pack-`))
  try {
    const raw = runTool('npm', ['pack', '--json', '--pack-destination', packDestination], source)
    mkdirSync(target, { recursive: true })
    const tarball = path.join(packDestination, tarballFilename(raw))
    runTool('tar', ['-xzf', tarball, '-C', target, '--strip-components=1'])
  } finally {
    rmSync(packDestination, { recursive: true, force: true })
  }
  const manifest = readManifest(target)
  const { dependencies, optionalDependencies, peerDependencies } = manifest
  const names = Object.keys({ ...dependencies, ...optionalDependencies, ...peerDependencies })
  for (const dependency of names) {
    if (dependency.startsWith('@navecss/')) install(dependency.slice('@navecss/'.length))
    else if (isOptional(manifest, dependency) && !isInstalledIn(source, dependency)) continue
    else link(dependency, source)
  }
}

/**
 * Every string an export map's value reaches, through any condition.
 */
function targets(value: unknown): string[] {
  if (typeof value === 'string') return [value]
  if (value === null || typeof value !== 'object') return []
  return Object.values(value).flatMap((entry) => targets(entry))
}

/**
 * The subpaths of the packed export map that reach a JavaScript file through any condition.
 */
function javaScriptSubpaths(): string[] {
  const { exports } = readManifest(installedDirectory(NAME))
  const map = (typeof exports === 'string' ? { '.': exports } : exports) as Record<string, unknown>
  return Object.keys(map).filter((subpath) =>
    targets(map[subpath]).some((target) => /\.[cm]?js$/u.test(target)),
  )
}

function specifierOf(subpath: string): string {
  return subpath === '.' ? `@navecss/${NAME}` : `@navecss/${NAME}/${subpath.slice(2)}`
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

interface SharedWithImport {
  readonly isFunction: boolean
  readonly same: boolean
}

/**
 * In one child `node` process, compares what `require()` gives for `.` and `./postcss` with what
 * `import()` gives for the same export: `withNave` on `.`, and `prunePlugin` on `./postcss`, where
 * `require()` returns the function itself. Both loaders share the one ES module instance, so the
 * values are identical. `isFunction` reads the `require()` result, so two missing values never
 * pass as equal.
 */
function requireSharesImport(): { prunePlugin: SharedWithImport; withNave: SharedWithImport } {
  const script = `
    (async () => {
      const index = require('@navecss/prune')
      const indexModule = await import('@navecss/prune')
      const postcss = require('@navecss/prune/postcss')
      const postcssModule = await import('@navecss/prune/postcss')
      process.stdout.write(JSON.stringify({
        withNave: {
          isFunction: typeof index.withNave === 'function',
          same: index.withNave === indexModule.withNave,
        },
        prunePlugin: {
          isFunction: typeof postcss === 'function',
          same: postcss === postcssModule.prunePlugin,
        },
      }))
    })()
  `
  const output = execFileSync(process.execPath, ['--input-type=commonjs', '-e', script], {
    cwd: scratch.dir,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  return JSON.parse(output) as ReturnType<typeof requireSharesImport>
}

beforeAll(() => {
  scratch.dir = mkdtempSync(path.join(tmpdir(), 'nave-prune-require-entries-'))
  writeFileSync(
    path.join(scratch.dir, 'package.json'),
    JSON.stringify({ name: 'consumer', private: true }),
  )
  install(NAME)
}, 240_000)

afterAll(() => {
  rmSync(scratch.dir, { recursive: true, force: true })
})

describe('every JavaScript entry of the packed @navecss/prune', () => {
  it('is found in the export map (control: the list is not empty)', () => {
    expect(javaScriptSubpaths()).toEqual(expect.arrayContaining(['.', './postcss']))
  })

  it('loads through require() by package name', () => {
    const failed = requireEach(javaScriptSubpaths().map((subpath) => specifierOf(subpath))).filter(
      (loaded) => !loaded.ok,
    )

    expect(failed).toEqual([])
  })

  it('gives the same functions as import() for . and ./postcss', () => {
    expect(requireSharesImport()).toEqual({
      withNave: { isFunction: true, same: true },
      prunePlugin: { isFunction: true, same: true },
    })
  })
})
