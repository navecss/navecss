/**
 * The check of a `createRequire()` take does not judge a package of the `@navecss/` scope: it is
 * Nave's own, so it never counts as using Nave and the walk does not enter it
 * (`src/vite-consumer-packages.ts`). That is sound only while two things hold of every `@navecss/`
 * package in `packages/` other than core, read from the manifests so a package added later is
 * covered with no edit. First, no module it publishes takes `@navecss/core/cx`, by import,
 * re-export, dynamic import, `require()`, a `createRequire()` take or TypeScript's
 * `import x = require()`; the modules are parsed, never matched as text, since a message may name
 * the specifier in a string. Second, it declares in `dependencies`, `peerDependencies` or
 * `optionalDependencies` no package outside the scope that uses Nave, which the walk would never
 * reach through it; every package it so declares must be installed here, or the second check
 * would pass it unjudged. Either one would let a take build green with atoms missing. A `@navecss/`
 * package published from outside this repository is outside the scan.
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
import { installedDirectoryOf, isUsingNave, judgeOf } from '../src/vite-consumer-packages.ts'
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

const manifest = (
  name: string,
  files: readonly string[] = ['dist'],
  fields: Readonly<Record<string, Readonly<Record<string, string>>>> = {},
): string => JSON.stringify({ name, version: '1.0.0', files, ...fields })

/**
 * A package declared in a consumer field of a package of the `@navecss/` scope, and that package.
 */
interface Declared {
  readonly by: string
  readonly name: string
}

const CONSUMER_FIELDS = ['dependencies', 'peerDependencies', 'optionalDependencies'] as const

/**
 * The names outside the `@navecss/` scope that `directory`'s manifest declares in `dependencies`,
 * `peerDependencies` and `optionalDependencies`.
 */
function outsideNamesOf(directory: string): string[] {
  const manifestOf = JSON.parse(
    readFileSync(path.join(directory, 'package.json'), 'utf8'),
  ) as Record<string, unknown>
  return CONSUMER_FIELDS.flatMap((field) => {
    const entries = manifestOf[field]
    return typeof entries === 'object' && entries !== null ? Object.keys(entries) : []
  }).filter((name) => !name.startsWith('@navecss/'))
}

/**
 * Every package outside the `@navecss/` scope that uses Nave and that a package of the scope in
 * `packages`, other than core, declares in `dependencies`, `peerDependencies` or
 * `optionalDependencies`. Each is found from the declaring package's directory and judged by the
 * build's own check, so what this lists is what the build would call a Nave user.
 */
async function naveUsersDeclaredIn(packages: string): Promise<Declared[]> {
  const found: Declared[] = []
  for (const { name: by, directory } of scopePackages(packages)) {
    const judge = judgeOf({}, directory)
    for (const name of outsideNamesOf(directory)) {
      const installed = await installedDirectoryOf(judge, name, directory)
      if (installed !== undefined && (await isUsingNave(judge, { name, directory: installed })))
        found.push({ by, name })
    }
  }
  return found
}

/**
 * Every package outside the `@navecss/` scope that a package of the scope in `packages`, other than
 * core, declares in `dependencies`, `peerDependencies` or `optionalDependencies` and that is not
 * installed where the build would look for it. Such a package cannot be judged, so the scan of
 * declared Nave users would pass it unread.
 */
async function uninstalledDeclaredIn(packages: string): Promise<Declared[]> {
  const found: Declared[] = []
  for (const { name: by, directory } of scopePackages(packages)) {
    const judge = judgeOf({}, directory)
    for (const name of outsideNamesOf(directory)) {
      if ((await installedDirectoryOf(judge, name, directory)) === undefined)
        found.push({ by, name })
    }
  }
  return found
}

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

/**
 * Runs `use` on a scratch packages directory holding `files`, waits for it, then removes it.
 */
async function withPackagesAsync<Result>(
  files: Readonly<Record<string, string>>,
  use: (packages: string) => Promise<Result>,
): Promise<Result> {
  const packages = mkdtempSync(path.join(tmpdir(), 'nave-scope-'))
  try {
    writeTree(packages, files)
    return await use(packages)
  } finally {
    rmSync(packages, { recursive: true, force: true })
  }
}

describe('no @navecss/ package but core takes @navecss/core/cx or declares a package that uses Nave', () => {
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

  it('control: a package a scope package declares that uses Nave, directly or through another, is found', async () => {
    const users = await withPackagesAsync(
      {
        'peer/package.json': manifest('@navecss/peer', ['dist'], {
          peerDependencies: { '@acme/nave-ui': '1.0.0' },
        }),
        'peer/node_modules/@acme/nave-ui/package.json': manifest('@acme/nave-ui', ['dist'], {
          peerDependencies: { [CORE]: '1.0.0' },
        }),
        'dep/package.json': manifest('@navecss/dep', ['dist'], {
          dependencies: { '@acme/nave-ui': '1.0.0' },
        }),
        'dep/node_modules/@acme/nave-ui/package.json': manifest('@acme/nave-ui', ['dist'], {
          peerDependencies: { [CORE]: '1.0.0' },
        }),
        'optional/package.json': manifest('@navecss/optional', ['dist'], {
          optionalDependencies: { '@acme/nave-ui': '1.0.0' },
        }),
        'optional/node_modules/@acme/nave-ui/package.json': manifest('@acme/nave-ui', ['dist'], {
          peerDependencies: { [CORE]: '1.0.0' },
        }),
        'transitive/package.json': manifest('@navecss/transitive', ['dist'], {
          dependencies: { '@acme/wrapper': '1.0.0' },
        }),
        'transitive/node_modules/@acme/wrapper/package.json': manifest('@acme/wrapper', ['dist'], {
          dependencies: { '@acme/nave-ui': '1.0.0' },
        }),
        'transitive/node_modules/@acme/nave-ui/package.json': manifest('@acme/nave-ui', ['dist'], {
          peerDependencies: { [CORE]: '1.0.0' },
        }),
      },
      naveUsersDeclaredIn,
    )

    expect(users.toSorted((a, b) => a.by.localeCompare(b.by))).toEqual([
      { by: '@navecss/dep', name: '@acme/nave-ui' },
      { by: '@navecss/optional', name: '@acme/nave-ui' },
      { by: '@navecss/peer', name: '@acme/nave-ui' },
      { by: '@navecss/transitive', name: '@acme/wrapper' },
    ])
  })

  it('control: a declared package that does not use Nave, an @navecss/ one, a development dependency and a package outside the scope are not found', async () => {
    const naveUi = manifest('@acme/nave-ui', ['dist'], { peerDependencies: { [CORE]: '1.0.0' } })
    const users = await withPackagesAsync(
      {
        'widget/package.json': manifest('@navecss/widget', ['dist'], {
          dependencies: { '@acme/plain': '1.0.0', '@navecss/tokens': '1.0.0' },
          devDependencies: { '@acme/nave-ui': '1.0.0' },
        }),
        'widget/node_modules/@acme/plain/package.json': manifest('@acme/plain'),
        'widget/node_modules/@navecss/tokens/package.json': manifest('@navecss/tokens', ['dist'], {
          peerDependencies: { [CORE]: '1.0.0' },
        }),
        'widget/node_modules/@acme/nave-ui/package.json': naveUi,
        'other/package.json': manifest('@acme/other', ['dist'], {
          dependencies: { '@acme/nave-ui': '1.0.0' },
        }),
        'other/node_modules/@acme/nave-ui/package.json': naveUi,
      },
      naveUsersDeclaredIn,
    )

    expect(users).toEqual([])
  })

  it('no @navecss/ package other than core declares a package outside the scope that uses Nave', async () => {
    expect(await naveUsersDeclaredIn(PACKAGES)).toEqual([])
  })
  it('control: a package a scope package declares that is not installed is listed, and an installed one is not', async () => {
    const missing = await withPackagesAsync(
      {
        'widget/package.json': manifest('@navecss/widget', ['dist'], {
          peerDependencies: { '@acme/missing': '1.0.0', '@acme/plain': '1.0.0' },
        }),
        'widget/node_modules/@acme/plain/package.json': manifest('@acme/plain'),
      },
      uninstalledDeclaredIn,
    )

    expect(missing).toEqual([{ by: '@navecss/widget', name: '@acme/missing' }])
  })

  it('every package outside the scope that an @navecss/ package other than core declares is installed, so it is judged', async () => {
    expect(await uninstalledDeclaredIn(PACKAGES)).toEqual([])
  })
})
