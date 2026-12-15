/**
 * AC-used-atoms-52 rows 61 and 62 cover: R17 on Vite for the packages that count as using Nave
 * when they sit where a package manager puts them. A package's dependencies are found from where
 * Node finds them, the real directory of the package behind a link, which is where pnpm lays
 * them; the build's own root package is the one the root comparison names whatever separators the
 * two paths are written with; a nameless manifest above the file that declares a package is judged
 * together with the nearest named package above it, or with the root package when no named one
 * comes first, so one that declares core fails the take, and one that declares only other packages
 * fails it only when the package it is judged with uses Nave; and the root package is read only
 * when a take asks for it.
 */
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

import {
  isRootPackage,
  isSameDirectory,
  judgeOf,
  nearestPackageOf,
} from '../src/vite-consumer-packages.ts'
import { CN, CREATE_REQUIRE, onlyTakeLineOf, REMEDY } from './helpers/create-require-rows.ts'
import {
  appFiles,
  atomLayerAtoms,
  atoms,
  buildUsed,
  makeUsedApp,
} from './helpers/used-atoms-app.ts'
import { KEEP_FLEX, runScenario } from './helpers/used-atoms-keepfor.ts'
import { IMPORT } from './helpers/used-atoms-rows.ts'

const CORE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ACME_FILES = {
  'index.js': "export { Menu } from './menu.js'\n",
  'menu.js': `${IMPORT}export const Menu = () => cx('flex')\n`,
  'cn.js': CN,
}

/**
 * Writes `text` at `file` under `root`, and the directories above it.
 */
function write(root: string, file: string, text: string): void {
  const at = path.join(root, file)
  mkdirSync(path.dirname(at), { recursive: true })
  writeFileSync(at, text)
}

/**
 * Links `at` to `target`, a directory, and makes the directories above `at`.
 */
function link(root: string, at: string, target: string): void {
  const from = path.join(root, at)
  mkdirSync(path.dirname(from), { recursive: true })
  symlinkSync(target, from, 'dir')
}

/**
 * A package manifest of an ES module that declares `dependencies`.
 */
function manifestOf(name: string | undefined, dependencies: Record<string, string>): string {
  return JSON.stringify({
    ...(name !== undefined && { name, version: '1.0.0' }),
    type: 'module',
    dependencies,
  })
}

/**
 * The directory pnpm keeps the package `id` and its dependencies in, relative to the project.
 */
function store(id: string): string {
  return `node_modules/.pnpm/${id}/node_modules`
}

/**
 * Lays the packages out as pnpm does: each one's real directory is under
 * `node_modules/.pnpm/<id>/node_modules/<name>`, its dependencies are links beside it, and the
 * application's `node_modules` holds a link to the two packages it declares. `@acme/ui` declares
 * core and holds `cn`; `@fwd/ui` forwards from it and `@fwd2/ui` forwards from `@fwd/ui`.
 */
function layOutPnpm(root: string): void {
  const acme = store('@acme+ui@1.0.0')
  const fwd = store('@fwd+ui@1.0.0')
  const fwd2 = store('@fwd2+ui@1.0.0')
  write(root, `${acme}/@acme/ui/package.json`, manifestOf('@acme/ui', { '@navecss/core': '*' }))
  for (const [file, text] of Object.entries(ACME_FILES))
    write(root, `${acme}/@acme/ui/${file}`, text)
  link(root, `${acme}/@navecss/core`, CORE_ROOT)
  write(root, `${fwd}/@fwd/ui/package.json`, manifestOf('@fwd/ui', { '@acme/ui': '*' }))
  write(root, `${fwd}/@fwd/ui/cn.js`, "export { cn } from '@acme/ui/cn.js'\n")
  link(root, `${fwd}/@acme/ui`, path.join(root, `${acme}/@acme/ui`))
  write(root, `${fwd2}/@fwd2/ui/package.json`, manifestOf('@fwd2/ui', { '@fwd/ui': '*' }))
  write(root, `${fwd2}/@fwd2/ui/cn.js`, "export { cn } from '@fwd/ui/cn.js'\n")
  link(root, `${fwd2}/@fwd/ui`, path.join(root, `${fwd}/@fwd/ui`))
  link(root, 'node_modules/@fwd/ui', path.join(root, `${fwd}/@fwd/ui`))
  link(root, 'node_modules/@fwd2/ui', path.join(root, `${fwd2}/@fwd2/ui`))
}

/**
 * The application module that takes `cn` from `specifier` through `createRequire()` and calls it.
 */
function takingModule(specifier: string): string {
  return `${CREATE_REQUIRE}const { cn } = createRequire(import.meta.url)('${specifier}')\nexport const A = [cn('block')]\n`
}

/**
 * `files` moved under `folder`.
 */
function inSubfolder(folder: string, files: Record<string, string>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(files).map(([file, text]) => [`${folder}/${file}`, text]),
  )
}

describe('AC-used-atoms-52 - row 61: dependencies found from the real directory of a linked package', () => {
  const CELLS = [
    ['a package that forwards from one that declares core', '@fwd/ui/cn.js', {}],
    [
      'a package that forwards from one that forwards, reached through a subpath import',
      '#fwd2',
      { '#fwd2': '@fwd2/ui/cn.js' },
    ],
    [
      'a package that forwards, reached through a subpath import',
      '#fwd',
      { '#fwd': '@fwd/ui/cn.js' },
    ],
  ] as const

  it.each(CELLS)(
    'under pnpm, %s, fails naming the take with no keepFor entry',
    async (_, specifier, imports) => {
      const app = makeUsedApp(
        appFiles(
          {
            'package.json': JSON.stringify({
              private: true,
              type: 'module',
              imports,
              dependencies: { '@fwd/ui': '*', '@fwd2/ui': '*' },
            }),
            'src/App.ts': takingModule(specifier),
          },
          ['src/App.ts'],
        ),
      )
      layOutPnpm(app.root)
      try {
        const built = await buildUsed(app, { options: { keepFor: {} } })

        expect(onlyTakeLineOf(built.error, 'src/App.ts', specifier)).toContain(REMEDY)
      } finally {
        app.dispose()
      }
    },
  )
})

describe('AC-used-atoms-52 - row 61: a nameless manifest outside node_modules', () => {
  const nested = (name: string | undefined): string =>
    JSON.stringify({
      ...(name !== undefined && { name }),
      private: true,
      type: 'module',
      dependencies: { '@navecss/core': '*' },
    })

  it.each([
    ['declaring core and taken by a relative path from an application in a subfolder', undefined],
    ['named, the same take', '@acme/ui'],
  ] as const)('a package.json %s, fails naming the take', async (_, name) => {
    const specifier = '../../../packages/ui/cn.js'
    const web = appFiles({ 'src/App.ts': takingModule(specifier) }, ['src/App.ts'])
    const app = makeUsedApp({
      'package.json': JSON.stringify({ name: 'mono', private: true }),
      'apps/web/package.json': JSON.stringify({ name: 'web', private: true, type: 'module' }),
      ...inSubfolder('apps/web', web),
      'packages/ui/package.json': nested(name),
      'packages/ui/cn.js': CN,
    })
    try {
      const built = await buildUsed(app, {
        options: {},
        config: { root: path.join(app.root, 'apps/web') },
      })

      expect(onlyTakeLineOf(built.error, 'src/App.ts', specifier)).toContain(REMEDY)
    } finally {
      app.dispose()
    }
  })

  it('a nameless package.json that declares none of the three fields does not hide the package that owns the file', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'nave-nameless-'))
    try {
      write(root, 'package.json', manifestOf('web', {}))
      write(root, 'lib/package.json', '{"type":"module"}')
      write(root, 'lib/x.js', 'export const x = 1\n')
      const judge = judgeOf({}, root)

      expect(await nearestPackageOf(judge, path.join(root, 'lib/x.js'))).toMatchObject({
        name: 'web',
        directory: root,
      })
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})

describe('AC-used-atoms-52 - row 61: the root package, whatever separators a path is written with', () => {
  it('a directory written with backslashes is the one written with slashes', () => {
    const walked = path.win32.dirname(path.win32.dirname(String.raw`C:\app\src\App.ts`))

    expect(isSameDirectory('C:/app', walked, path.win32)).toBe(true)
    expect(isSameDirectory('C:/app', path.win32.dirname(walked), path.win32)).toBe(false)
    expect(isSameDirectory('C:/app2', walked, path.win32)).toBe(false)
  })

  it('a directory on a drive written in the other letter case is the same one', () => {
    expect(isSameDirectory('c:/app', String.raw`C:\app`, path.win32)).toBe(true)
    expect(isSameDirectory('c:/app2', String.raw`C:\app`, path.win32)).toBe(false)
  })

  it('a directory written the platform’s own way is the one written with a trailing separator', () => {
    expect(isSameDirectory(`${CORE_ROOT}${path.sep}`, CORE_ROOT)).toBe(true)
    expect(isSameDirectory(path.join(CORE_ROOT, 'src'), CORE_ROOT)).toBe(false)
  })
})

describe('AC-used-atoms-52 - row 62: the root package is read when a take first asks for it', () => {
  it('reads no manifest before a take asks, and the root’s manifest once when it does', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'nave-lazy-root-'))
    try {
      write(root, 'package.json', manifestOf('web', {}))
      const judge = judgeOf({}, root)

      expect(judge.manifests.size).toBe(0)
      expect(await isRootPackage(judge, { name: 'web', directory: root })).toBe(true)
      expect(await isRootPackage(judge, { name: 'web', directory: root })).toBe(true)
      expect(judge.manifests.keys().toArray()).toEqual([root])
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})

describe('AC-used-atoms-52 - row 61: the root package when the build’s root is given through a link', () => {
  it('a take of the application’s own file by #helper fails naming the take when the root package declares core in devDependencies only', async () => {
    const app = makeUsedApp(
      appFiles(
        {
          'package.json': JSON.stringify({
            name: 'web',
            private: true,
            type: 'module',
            imports: { '#helper': './src/helper.js' },
            devDependencies: { '@navecss/core': '*' },
          }),
          'src/helper.js': `${IMPORT}export const h = () => cx('block')\n`,
          'src/App.ts': `${CREATE_REQUIRE}const { h } = createRequire(import.meta.url)('#helper')\nexport const A = [h()]\n`,
        },
        ['src/App.ts'],
      ),
    )
    const through = `${app.root}-link`
    symlinkSync(app.root, through, 'dir')
    try {
      const built = await buildUsed({ ...app, root: through }, { options: {} })

      expect(onlyTakeLineOf(built.error, 'src/App.ts', '#helper')).toContain(REMEDY)
    } finally {
      rmSync(through, { force: true })
      app.dispose()
    }
  })
})

/**
 * The application module that imports `Menu` and takes `h` from `specifier` through
 * `createRequire()`, and calls it.
 */
function takingHelper(specifier: string): string {
  return `import { Menu } from '@acme/ui'\n${CREATE_REQUIRE}const { h } = createRequire(import.meta.url)('${specifier}')\nexport const A = [Menu, h()]\n`
}

describe('AC-used-atoms-52 - row 61: a nameless manifest that declares no package that uses Nave', () => {
  const ROOT = {
    'package.json': JSON.stringify({
      name: 'web',
      private: true,
      type: 'module',
      dependencies: { '@navecss/core': '*' },
    }),
  }
  const ACME_PACKAGE = {
    '@acme/ui': {
      'index.js': "export { Menu } from './menu.js'\n",
      'menu.js': `${IMPORT}export const Menu = () => cx('flex')\n`,
    },
  }
  const H = `${IMPORT}export const h = () => cx('block')\n`

  it('a file under a nameless package.json that declares only another package fails naming the take, since the root package is a consumer', async () => {
    const specifier = './legacy/h.js'
    const built = await runScenario({
      app: {
        ...ROOT,
        'src/legacy/package.json': JSON.stringify({
          type: 'module',
          dependencies: { 'left-pad': '*' },
        }),
        'src/legacy/h.js': H,
      },
      code: takingHelper(specifier),
      imports: ['src/App.ts'],
      options: { keepFor: KEEP_FLEX },
      packages: ACME_PACKAGE,
    })

    expect(onlyTakeLineOf(built.error, 'src/App.ts', specifier)).toContain(REMEDY)
  })

  it('a file under a named package.json that declares only another package builds green and ships what keepFor stands in for', async () => {
    const built = await runScenario({
      app: {
        ...ROOT,
        'src/legacy/package.json': JSON.stringify({
          name: 'legacy',
          type: 'module',
          dependencies: { 'left-pad': '*' },
        }),
        'src/legacy/h.js': H,
      },
      code: takingHelper('./legacy/h.js'),
      imports: ['src/App.ts'],
      options: { keepFor: KEEP_FLEX },
      packages: ACME_PACKAGE,
    })

    expect(built.error).toBeUndefined()
    expect(atomLayerAtoms(built.css)).toEqual(atoms('flex'))
  })

  it.each([
    ['a nameless {"type":"module"} folder manifest', { type: 'module' }],
    [
      'a nameless manifest that declares only another package',
      { type: 'module', dependencies: { 'left-pad': '*' } },
    ],
  ] as const)(
    '%s inside a named package that is no consumer is judged by that package and builds green',
    async (_, inner) => {
      const built = await runScenario({
        app: {
          ...ROOT,
          'src/legacy/package.json': JSON.stringify({ name: 'legacy', type: 'module' }),
          'src/legacy/dist/package.json': JSON.stringify(inner),
          'src/legacy/dist/h.js': H,
        },
        code: takingHelper('./legacy/dist/h.js'),
        imports: ['src/App.ts'],
        options: { keepFor: KEEP_FLEX },
        packages: ACME_PACKAGE,
      })

      expect(built.error).toBeUndefined()
      expect(atomLayerAtoms(built.css)).toEqual(atoms('flex'))
    },
  )

  it('a nameless manifest that declares core fails naming the take, even inside a named package that is no consumer', async () => {
    const specifier = './legacy/dist/h.js'
    const built = await runScenario({
      app: {
        ...ROOT,
        'src/legacy/package.json': JSON.stringify({ name: 'legacy', type: 'module' }),
        'src/legacy/dist/package.json': JSON.stringify({
          type: 'module',
          dependencies: { '@navecss/core': '*' },
        }),
        'src/legacy/dist/h.js': H,
      },
      code: takingHelper(specifier),
      imports: ['src/App.ts'],
      options: { keepFor: KEEP_FLEX },
      packages: ACME_PACKAGE,
    })

    expect(onlyTakeLineOf(built.error, 'src/App.ts', specifier)).toContain(REMEDY)
  })
})
