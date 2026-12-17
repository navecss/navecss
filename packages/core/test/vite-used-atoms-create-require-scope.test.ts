/**
 * The check of a `createRequire()` take does not judge a package of the `@navecss/` scope: it is
 * Nave's own, so it never counts as using Nave and the walk does not enter it
 * (`src/vite-consumer-packages.ts`). That is sound only while no `@navecss/` package other than
 * core calls `cx` at page time, since a take of such a package's module would otherwise build green
 * with its atoms missing. This file checks that premise on every `@navecss/` package in
 * `packages/`, read from the manifests so a package added later is covered with no edit: no module
 * it publishes takes `@navecss/core/cx`, by import, re-export, dynamic import, `require()`, a
 * `createRequire()` take or TypeScript's `import x = require()`. The modules are parsed, never
 * matched as text, since a message may name the specifier in a string. A `@navecss/` package
 * published from outside this repository is outside the scan.
 */
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseAst } from 'vite'
import { describe, expect, it } from 'vitest'

import type { AstNode } from '../src/vite-ast.ts'

import { CX_SOURCE } from '../src/vite-collect.ts'
import { requireSpecifiersIn } from '../src/vite-require-takes.ts'
import { specifiersIn } from '../src/vite-specifiers.ts'

const PACKAGES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const CORE = '@navecss/core'

/**
 * A module of a package that takes `@navecss/core/cx`, as a path from the packages directory.
 */
interface Take {
  readonly name: string
  readonly file: string
}

/**
 * The `@navecss/` packages in `packages` other than core, each with its directory.
 */
function scopePackages(packages: string): { directory: string; name: string }[] {
  return readdirSync(packages, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .flatMap((entry) => {
      const directory = path.join(packages, entry.name)
      let name: unknown
      try {
        name = (
          JSON.parse(readFileSync(path.join(directory, 'package.json'), 'utf8')) as {
            name?: unknown
          }
        ).name
      } catch {
        return []
      }
      return name !== CORE && typeof name === 'string' && name.startsWith('@navecss/')
        ? [{ name, directory }]
        : []
    })
}

const LANGS: Readonly<Record<string, 'js' | 'jsx' | 'ts' | 'tsx'>> = {
  '.js': 'js',
  '.mjs': 'js',
  '.cjs': 'js',
  '.jsx': 'jsx',
  '.ts': 'ts',
  '.mts': 'ts',
  '.cts': 'ts',
  '.tsx': 'tsx',
}

/**
 * Whether `file` is a module the scan parses: JavaScript or TypeScript, not a declaration file.
 */
const isModule = (file: string): boolean =>
  Object.hasOwn(LANGS, path.extname(file)) && !/\.d\.[cm]?ts$/.test(file)

/**
 * Every file under `entry` (a file or a directory), `node_modules` left out.
 */
function filesUnder(entry: string): string[] {
  if (!existsSync(entry)) return []
  if (!statSync(entry).isDirectory()) return [entry]
  return readdirSync(entry, { withFileTypes: true }).flatMap((child) =>
    child.name === 'node_modules' ? [] : filesUnder(path.join(entry, child.name)),
  )
}

/**
 * The modules `directory`'s package publishes, read at their source: `src/`, which its build turns
 * into `dist/`, and every other entry of its `files`.
 */
function publishedModules(directory: string): string[] {
  const { files = [] } = JSON.parse(readFileSync(path.join(directory, 'package.json'), 'utf8')) as {
    files?: string[]
  }
  const entries = ['src', ...files.filter((entry) => entry !== 'dist' && !entry.startsWith('!'))]
  return entries
    .flatMap((entry) => filesUnder(path.join(directory, entry)))
    .filter((file) => isModule(file))
}

/**
 * Whether the module `file` takes `@navecss/core/cx`.
 */
function isTakingCx(file: string): boolean {
  const code = readFileSync(file, 'utf8')
  const program = parseAst(code, { lang: LANGS[path.extname(file)] ?? 'js' }) as unknown as AstNode
  return [...specifiersIn(program), ...requireSpecifiersIn(program)].includes(CX_SOURCE)
}

/**
 * Every module of the `@navecss/` packages in `packages`, other than core, that takes
 * `@navecss/core/cx`.
 */
function cxTakesIn(packages: string): Take[] {
  return scopePackages(packages).flatMap(({ name, directory }) =>
    publishedModules(directory)
      .filter((file) => isTakingCx(file))
      .map((file) => ({ name, file: path.relative(packages, file).split(path.sep).join('/') })),
  )
}

/**
 * Writes `files` (paths relative to `root`) under `root`.
 */
function writeTree(root: string, files: Readonly<Record<string, string>>): void {
  for (const [file, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    writeFileSync(path.join(root, file), text)
  }
}

const manifest = (name: string, files: readonly string[] = ['dist']): string =>
  JSON.stringify({ name, version: '1.0.0', files })

/**
 * Runs `use` on a scratch packages directory holding `files`, then removes it.
 */
function withPackages<Result>(
  files: Readonly<Record<string, string>>,
  use: (packages: string) => Result,
): Result {
  const packages = mkdtempSync(path.join(tmpdir(), 'nave-scope-'))
  try {
    writeTree(packages, files)
    return use(packages)
  } finally {
    rmSync(packages, { recursive: true, force: true })
  }
}

describe('no @navecss/ package but core takes @navecss/core/cx', () => {
  it('control: the scan finds the scope’s packages in this repository, without core, each with modules to read', () => {
    const found = scopePackages(PACKAGES)

    expect(found.length).toBeGreaterThan(0)
    expect(found.map(({ name }) => name)).not.toContain(CORE)
    for (const { name, directory } of found) {
      expect(publishedModules(directory).length, `${name} has no module to read`).toBeGreaterThan(0)
    }
  })

  it('control: a take in each form, in a module a package publishes, is found', () => {
    const takes = withPackages(
      {
        'core/package.json': manifest(CORE),
        'core/src/own.ts': "import { cx } from '@navecss/core/cx'\nexport const a = cx('flex')\n",
        'widget/package.json': manifest('@navecss/widget', ['dist', 'cjs', 'extra.js']),
        'widget/src/imported.ts': "import { cx } from '@navecss/core/cx'\nexport const a = cx\n",
        'widget/src/bare.ts': "import '@navecss/core/cx'\n",
        'widget/src/forwarded.ts': "export { cx } from '@navecss/core/cx'\n",
        'widget/src/all.ts': "export * from '@navecss/core/cx'\n",
        'widget/src/dynamic.tsx':
          "export const load = () => import('@navecss/core/cx')\nexport const C = () => <i />\n",
        'widget/src/equals.ts':
          "import cxModule = require('@navecss/core/cx')\nexport = cxModule\n",
        'widget/src/created.mjs':
          "import { createRequire } from 'node:module'\nconst load = createRequire(import.meta.url)\nexport const m = load('@navecss/core/cx')\n",
        'widget/cjs/required.cjs': "module.exports = require('@navecss/core/cx').cx\n",
        'widget/extra.js': "export { cx as x } from '@navecss/core/cx'\n",
      },
      cxTakesIn,
    )

    expect(takes.map(({ file }) => file).toSorted((a, b) => a.localeCompare(b))).toEqual([
      'widget/cjs/required.cjs',
      'widget/extra.js',
      'widget/src/all.ts',
      'widget/src/bare.ts',
      'widget/src/created.mjs',
      'widget/src/dynamic.tsx',
      'widget/src/equals.ts',
      'widget/src/forwarded.ts',
      'widget/src/imported.ts',
    ])
    expect(new Set(takes.map(({ name }) => name))).toEqual(new Set(['@navecss/widget']))
  })

  it('control: a package outside the scope, a type-only import, a string, a test, a script and the build output are not takes', () => {
    const takes = withPackages(
      {
        'other/package.json': manifest('@acme/other'),
        'other/src/a.ts': "import { cx } from '@navecss/core/cx'\nexport const a = cx\n",
        'widget/package.json': manifest('@navecss/widget'),
        'widget/src/types.ts':
          "import type { cx } from '@navecss/core/cx'\nexport type C = typeof cx\n",
        'widget/src/message.ts':
          'export const MESSAGE = "a module that imports \'@navecss/core/cx\' calls cx at page time"\n',
        'widget/src/types.d.ts': "export { cx } from '@navecss/core/cx'\n",
        'widget/test/a.test.ts': "import { cx } from '@navecss/core/cx'\nexport const a = cx\n",
        'widget/scripts/build.ts': "import { cx } from '@navecss/core/cx'\nexport const a = cx\n",
        'widget/dist/index.js': "export { cx } from '@navecss/core/cx'\n",
      },
      cxTakesIn,
    )

    expect(takes).toEqual([])
  })

  it('no module an @navecss/ package other than core publishes takes @navecss/core/cx', () => {
    expect(cxTakesIn(PACKAGES)).toEqual([])
  })
})
