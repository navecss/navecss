/**
 * AC-used-atoms-52 rows 57, 61, 62 and 63 cover: R17 and R5 on Vite for a module outside Nave's own
 * and outside a listed package that takes a JavaScript module of a package that uses Nave through
 * `createRequire()`. Vite leaves a module required that way out of the graph, and Node resolves it
 * from the built output under the `require` conditions, so the build judges the take by the
 * package its specifier names, not by the module: a package `keepFor` lists, or one whose
 * `package.json` declares `@navecss/core` in `dependencies`, `peerDependencies` or
 * `optionalDependencies`, fails the build with a line that names the module and the specifier and
 * says to `import` it instead, without claiming that the module takes `cx`. A package that does
 * not use Nave, a built-in, a `.json` target, a `.resolve()` and `atomic: 'all'` stay green.
 * The lines ride the two errors the build throws at its end: the listed-route report, as its last
 * paragraph, and the error for the modules that import `cx` unread, after its block. They do not
 * ride an error thrown earlier, while a module is transformed, or later, as the bundle is written
 * (the environment order error, the class map checks): the build stops at the first.
 */
import { describe, expect, it } from 'vitest'

import type { ScratchApp } from './helpers/vite-app.ts'

import {
  addPackage,
  appFiles,
  atomLayerAtoms,
  atoms,
  buildEnvironments,
  makeUsedApp,
} from './helpers/used-atoms-app.ts'
import { KEEP_FLEX, run, runScenario } from './helpers/used-atoms-keepfor.ts'
import { IMPORT } from './helpers/used-atoms-rows.ts'

const CREATE_REQUIRE = "import { createRequire } from 'node:module'\n"
const MENU_IMPORT = "import { Menu } from '@acme/ui'\n"
const CN = "export { cx as cn } from '@navecss/core/cx'\n"
const MENU_JS = `${IMPORT}export const Menu = () => cx('flex')\n`
const ACME = { 'index.js': "export { Menu } from './menu.js'\n", 'menu.js': MENU_JS, 'cn.js': CN }
const READS = 'the build does not read what createRequire() reaches'
const REMEDY = 'Import that specifier instead'

/**
 * `src/App.ts` beside `import { Menu } from '@acme/ui'`, taking `cn` from `specifier` through
 * `createRequire()` and calling it with `'block'`.
 */
function takingApp(specifier: string, menu = MENU_IMPORT): string {
  return `${menu}${CREATE_REQUIRE}const { cn } = createRequire(import.meta.url)('${specifier}')\nexport const A = [Menu, cn('block')]\n`
}

/**
 * The line of the error that names the module `label` and its take of `specifier`.
 */
function takeLine(error: string | undefined, label: string, specifier: string): string | undefined {
  return error
    ?.split('\n')
    .find((line) => line.startsWith(`${label}: requires '${specifier}' through createRequire()`))
}

/**
 * The line of `error` for the take of `specifier` in `label`, after asserting that it says what the
 * build does not read and that nothing in the error claims that a module takes `cx` or offers a
 * setting. The caller asserts the remedy on it.
 */
function onlyTakeLineOf(error: string | undefined, label: string, specifier: string): string {
  const line = takeLine(error, label, specifier)

  expect(line, error).toContain(READS)
  expect(error).not.toMatch(/imports? cx|modules? import/u)
  expect(error).not.toContain("Import cx from '@navecss/core/cx' directly")
  expect(error).not.toContain('keepFor: {')
  expect(error).not.toContain('cxModules: [')
  expect(error).not.toContain("atomic: 'all'")
  return line ?? 'no line for the take'
}

/**
 * `@acme/ui` with a manifest of `fields` over `ACME`'s files.
 */
function acmeWith(
  fields: Record<string, unknown>,
  files: Record<string, string> = {},
): Record<string, string> {
  return {
    ...ACME,
    'package.json': JSON.stringify({
      name: '@acme/ui',
      version: '1.0.0',
      type: 'module',
      main: './index.js',
      dependencies: { '@navecss/core': '*' },
      ...fields,
    }),
    ...files,
  }
}

const SPELLINGS = [
  ["'@acme/ui/cn.js'", '@acme/ui/cn.js', { '@acme/ui': ACME }, KEEP_FLEX, {}, MENU_IMPORT],
  [
    "an extensionless '@acme/ui/cn' that exports maps",
    '@acme/ui/cn',
    {
      '@acme/ui': acmeWith({
        exports: { '.': './index.js', './cn': './cn.js', './package.json': './package.json' },
      }),
    },
    KEEP_FLEX,
    {},
    MENU_IMPORT,
  ],
  [
    "'@acme/ui/cn.cjs', a CommonJS file",
    '@acme/ui/cn.cjs',
    { '@acme/ui': { ...ACME, 'cn.cjs': "exports.cn = require('@navecss/core/cx').cx\n" } },
    KEEP_FLEX,
    {},
    MENU_IMPORT,
  ],
  [
    'a relative specifier into node_modules',
    '../node_modules/@acme/ui/cn.js',
    { '@acme/ui': ACME },
    KEEP_FLEX,
    {},
    MENU_IMPORT,
  ],
  [
    "an application subpath import '#ui'",
    '#ui',
    { '@acme/ui': ACME },
    KEEP_FLEX,
    {
      'package.json': JSON.stringify({
        private: true,
        type: 'module',
        imports: { '#ui': '@acme/ui/cn.js' },
      }),
    },
    MENU_IMPORT,
  ],
  [
    "an unscoped listed 'acme-ui/cn.js'",
    'acme-ui/cn.js',
    { 'acme-ui': ACME },
    { 'acme-ui': ['flex'] },
    {},
    "import { Menu } from 'acme-ui'\n",
  ],
] as const

describe('AC-used-atoms-52 - row 57: a createRequire() take of a module of a listed package', () => {
  it.each(SPELLINGS.map(([name, ...cell]) => [name, cell] as const))(
    'spelled %s, in the application module, fails naming the take',
    async (_, [specifier, packages, keepFor, app, menu]) => {
      const built = await runScenario({
        app,
        code: takingApp(specifier, menu),
        options: { keepFor },
        packages,
      })

      expect(onlyTakeLineOf(built.error, 'src/App.ts', specifier)).toContain(REMEDY)
    },
  )

  const ENTRY = { '@acme/ui': { ...ACME, 'index.js': `export { Menu } from './menu.js'\n${CN}` } }

  it("spelled '@acme/ui', its entry, beside an import of a module it does not name, fails naming the take", async () => {
    const menu = "import { Menu } from '@acme/ui/menu.js'\n"
    const built = await run(takingApp('@acme/ui', menu), ENTRY, { keepFor: KEEP_FLEX })

    expect(onlyTakeLineOf(built.error, 'src/App.ts', '@acme/ui')).toContain(REMEDY)
  })

  it("spelled '@acme/ui', beside an import of the module it names, gives a require()'s report, then the take's line", async () => {
    const required = await run(
      `${MENU_IMPORT}const { cn } = require('@acme/ui')\nexport const A = [Menu, cn('block')]\n`,
      ENTRY,
      { keepFor: KEEP_FLEX },
    )
    const built = await run(takingApp('@acme/ui'), ENTRY, { keepFor: KEEP_FLEX })

    expect(required.error).toContain('your code takes that cx')
    expect(built.error?.startsWith(`${required.error}\n\n`), built.error).toBe(true)
    const rest = built.error!.slice(required.error!.length + 2)

    expect(rest).toBe(takeLine(rest, 'src/App.ts', '@acme/ui'))
    expect(rest).toContain(READS)
  })

  it('with createRequire imported under another name, fails naming the take', async () => {
    const code = `${MENU_IMPORT}import { createRequire as load } from 'node:module'\nconst { cn } = load(import.meta.url)('@acme/ui/cn.js')\nexport const A = [Menu, cn('block')]\n`
    const built = await run(code, { '@acme/ui': ACME }, { keepFor: KEEP_FLEX })

    expect(onlyTakeLineOf(built.error, 'src/App.ts', '@acme/ui/cn.js')).toContain(REMEDY)
  })

  it('followed, importing the same specifier, is judged by the route the import takes', async () => {
    const imported = `${MENU_IMPORT}import { cn } from '@acme/ui/cn.js'\nexport const A = [Menu, cn('block')]\n`
    const built = await run(imported, { '@acme/ui': ACME }, { keepFor: KEEP_FLEX })

    expect(built.error).toContain('your code takes that cx')
    expect(built.error).toContain('src/App.ts (cn)')
    expect(takeLine(built.error, 'src/App.ts', '@acme/ui/cn.js')).toBeUndefined()
  })
})

const ORDERS = [
  ['the client first', ['client', 'ssr']],
  ['the server first', ['ssr', 'client']],
] as const

/**
 * The app of a server build: a client importing `Menu`, and `server` as `src/entry-server.ts`,
 * over `@acme/ui` and, when given, an unlisted `@other/ui` that declares no core.
 */
function serverApp(server: string, other?: Record<string, string>): ScratchApp {
  const app = makeUsedApp(
    appFiles(
      { 'src/App.ts': `${MENU_IMPORT}export const A = Menu\n`, 'src/entry-server.ts': server },
      ['src/App.ts'],
    ),
    'copy',
  )
  addPackage(app, '@acme/ui', ACME)
  if (other) addPackage(app, '@other/ui', other, false)
  return app
}

const SERVER_TAKE = `${CREATE_REQUIRE}const { cn } = createRequire(import.meta.url)('@acme/ui/cn.js')\n`

const PLACEMENTS = [
  [
    'the server entry',
    `${SERVER_TAKE}export const render = () => cn('block')\n`,
    undefined,
    'src/entry-server.ts',
    {},
  ],
  [
    'an unlisted dependency the server transforms, declaring no core',
    "import { Other } from '@other/ui'\nexport const render = () => Other()\n",
    { 'index.js': `${SERVER_TAKE}export const Other = () => cn('block')\n` },
    'node_modules/@other/ui/index.js',
    { ssr: { noExternal: ['@other/ui'] } },
  ],
] as const

describe('AC-used-atoms-52 - row 57: the take in a server build', () => {
  const rows = PLACEMENTS.flatMap(([name, server, other, label, config]) =>
    ORDERS.map(
      ([order, sequence]) => [name, order, { server, other, label, config, sequence }] as const,
    ),
  )

  it.each(rows)('in %s, %s, fails naming the take', async (_, __, row) => {
    const app = serverApp(row.server, row.other)
    try {
      const built = await buildEnvironments(app, {
        order: row.sequence,
        options: { keepFor: KEEP_FLEX },
        config: row.config,
      })

      expect(onlyTakeLineOf(built.error, row.label, '@acme/ui/cn.js')).toContain(REMEDY)
    } finally {
      app.dispose()
    }
  })
})

const FIELDS = ['peerDependencies', 'dependencies', 'optionalDependencies'] as const

/**
 * `@other/ui`, listed nowhere, declaring core in `field`, its `cn.js` re-exporting Nave's `cx`.
 */
function other(field: (typeof FIELDS)[number]): Record<string, string> {
  return {
    'package.json': JSON.stringify({
      name: '@other/ui',
      version: '1.0.0',
      type: 'module',
      main: './index.js',
      [field]: { '@navecss/core': '*' },
    }),
    'index.js': "export const Other = 'o'\n",
    'cn.js': CN,
  }
}

describe('AC-used-atoms-52 - row 61: a package that uses Nave, unlisted, and the accepted cost', () => {
  const rows = FIELDS.flatMap((field) =>
    (
      [
        ['with', KEEP_FLEX],
        ['without', {}],
      ] as const
    ).map(([which, keepFor]) => [field, which, keepFor] as const),
  )

  it.each(rows)(
    'an unlisted package declaring core in %s, %s a keepFor entry for @acme/ui, fails naming the take',
    async (field, _, keepFor) => {
      const built = await run(
        takingApp('@other/ui/cn.js'),
        { '@acme/ui': ACME, '@other/ui': other(field) },
        { keepFor },
      )

      expect(onlyTakeLineOf(built.error, 'src/App.ts', '@other/ui/cn.js')).toContain(REMEDY)
      expect(built.error).not.toContain("'@other/ui'")
    },
  )

  it('a take of a listed module that hands nothing out fails the same way', async () => {
    const code = `${MENU_IMPORT}${CREATE_REQUIRE}const { Menu: M } = createRequire(import.meta.url)('@acme/ui/menu.js')\nexport const A = [Menu, M]\n`
    const built = await run(code, { '@acme/ui': ACME }, { keepFor: KEEP_FLEX })

    expect(onlyTakeLineOf(built.error, 'src/App.ts', '@acme/ui/menu.js')).toContain(REMEDY)
  })
})

/**
 * A package that declares no core: a CommonJS `legacy-lib`, and `@acme/ui-icons`, whose name
 * shares the listed name's prefix.
 */
const PLAIN = {
  'legacy-lib': {
    'package.json': JSON.stringify({ name: 'legacy-lib', version: '1.0.0', main: './index.js' }),
    'index.js': 'exports.pad = (s) => s\n',
  },
  '@acme/ui-icons': {
    'package.json': JSON.stringify({ name: '@acme/ui-icons', version: '1.0.0', main: './x.js' }),
    'x.js': "exports.icon = 'i'\n",
  },
}

describe('AC-used-atoms-52 - row 62: the controls of rows 57 and 61', () => {
  const OTHER_PEER = other('peerDependencies')
  const GREEN = [
    ['legacy-lib, which declares no core', 'legacy-lib'],
    ['@acme/ui-icons/x.js, a name sharing the listed prefix', '@acme/ui-icons/x.js'],
    ["the built-in 'node:fs'", 'node:fs'],
    ["the built-in 'fs'", 'fs'],
    ["'@acme/ui/package.json'", '@acme/ui/package.json'],
    ["'@other/ui/package.json'", '@other/ui/package.json'],
  ] as const

  it.each(GREEN)('a take of %s is green, with no plugin message', async (_, specifier) => {
    const code = `${MENU_IMPORT}${CREATE_REQUIRE}export const T = createRequire(import.meta.url)('${specifier}')\nexport const A = [Menu]\n`
    const built = await run(
      code,
      { '@acme/ui': ACME, '@other/ui': OTHER_PEER, ...PLAIN },
      {
        keepFor: KEEP_FLEX,
      },
    )

    expect(built.error).toBeUndefined()
    expect(built.warnings).toEqual([])
    expect(atomLayerAtoms(built.css)).toEqual(atoms('flex'))
  })

  it('a .resolve() of a listed module is not a take', async () => {
    const code = `${MENU_IMPORT}${CREATE_REQUIRE}export const where = createRequire(import.meta.url).resolve('@acme/ui/cn.js')\nexport const A = [Menu]\n`
    const built = await run(code, { '@acme/ui': ACME }, { keepFor: KEEP_FLEX })

    expect(built.error).toBeUndefined()
    expect(built.warnings).toEqual([])
  })

  it('the take in the application module is green under atomic: all, with block', async () => {
    const built = await run(
      takingApp('@acme/ui/cn.js'),
      { '@acme/ui': ACME },
      {
        keepFor: KEEP_FLEX,
        atomic: 'all',
      },
    )

    expect(built.error).toBeUndefined()
    expect(atomLayerAtoms(built.css)).toEqual(expect.arrayContaining(['block', 'flex']))
  })

  it.each(ORDERS)(
    'the take in the server entry is green under atomic: all, %s',
    async (_, order) => {
      const app = serverApp(`${SERVER_TAKE}export const render = () => cn('block')\n`)
      try {
        const built = await buildEnvironments(app, {
          order,
          options: { keepFor: KEEP_FLEX, atomic: 'all' },
        })

        expect(built.error).toBeUndefined()
        expect(atomLayerAtoms(built.client.css)).toEqual(expect.arrayContaining(['block', 'flex']))
      } finally {
        app.dispose()
      }
    },
  )
})

describe('AC-used-atoms-52 - row 63: the take beside other lines in one error', () => {
  it('beside a createRequire() of Nave’s cx in the same module, both are named, the cx one as before', async () => {
    const code = `${MENU_IMPORT}${CREATE_REQUIRE}const { cn } = createRequire(import.meta.url)('@acme/ui/cn.js')\nconst { cx } = createRequire(import.meta.url)('@navecss/core/cx')\nexport const A = [Menu, cn('block'), cx('grid')]\n`
    const built = await run(code, { '@acme/ui': ACME }, { keepFor: KEEP_FLEX })
    const lines = built.error?.split('\n') ?? []

    expect(lines.slice(0, 3)).toEqual([
      '1 module imports cx through a specifier the build does not follow, so the atoms its calls name would not ship:',
      'src/App.ts: imports cx through a specifier the build does not read.',
      "Import cx from '@navecss/core/cx' directly where it is called.",
    ])
    expect(
      takeLine(built.error, 'src/App.ts', '@acme/ui/cn.js') ?? 'no line for the take',
    ).toContain(READS)
  })

  it('two takes of packages that use Nave in one module are both named', async () => {
    const code = `${MENU_IMPORT}${CREATE_REQUIRE}const { cn } = createRequire(import.meta.url)('@acme/ui/cn.js')\nconst { cn: k } = createRequire(import.meta.url)('@other/ui/cn.js')\nexport const A = [Menu, cn('block'), k('grid')]\n`
    const built = await run(
      code,
      { '@acme/ui': ACME, '@other/ui': other('peerDependencies') },
      {
        keepFor: KEEP_FLEX,
      },
    )
    const line = built.error?.split('\n').find((one) => one.startsWith('src/App.ts: requires'))

    expect(line ?? 'no line for the takes', built.error).toContain("'@acme/ui/cn.js'")
    expect(line).toContain("'@other/ui/cn.js'")
    expect(built.error).not.toMatch(/imports? cx|modules? import/u)
  })

  it('beside a require() in another module, neither line suppresses the other', async () => {
    const OTHER_TS = "const { cn } = require('@acme/ui/cn.js')\nexport const O = cn('grid')\n"
    const alone = await runScenario({
      app: { 'src/other.ts': OTHER_TS },
      code: `${MENU_IMPORT}export const A = [Menu]\n`,
      options: { keepFor: KEEP_FLEX },
      packages: { '@acme/ui': ACME },
    })
    const both = await runScenario({
      app: { 'src/other.ts': OTHER_TS },
      code: takingApp('@acme/ui/cn.js'),
      options: { keepFor: KEEP_FLEX },
      packages: { '@acme/ui': ACME },
    })

    expect(alone.error).toContain(
      'src/other.ts (a require() or other import the build cannot read)',
    )
    expect(both.error?.startsWith(`${alone.error}\n\n`), both.error).toBe(true)
    expect(
      takeLine(both.error, 'src/App.ts', '@acme/ui/cn.js') ?? 'no line for the take',
    ).toContain(READS)
    expect(both.error).not.toContain('src/App.ts (')
  })
})

/**
 * `name`'s files: a manifest declaring `@navecss/core` with `main` as its entry, over `files`.
 */
function declaring(
  name: string,
  main: string,
  files: Record<string, string>,
): Record<string, string> {
  return {
    'package.json': JSON.stringify({
      name,
      version: '1.0.0',
      type: 'module',
      main,
      dependencies: { '@navecss/core': '*' },
    }),
    ...files,
  }
}

describe('AC-used-atoms-52 - rows 57, 61 and 62: the package and the file a take names', () => {
  it('a bare name holding a dot names a package, not a file, and fails naming the take', async () => {
    const built = await run(
      takingApp('acme.ui'),
      { '@acme/ui': ACME, 'acme.ui': declaring('acme.ui', './index.js', { 'index.js': CN }) },
      { keepFor: KEEP_FLEX },
    )

    expect(onlyTakeLineOf(built.error, 'src/App.ts', 'acme.ui')).toContain(REMEDY)
  })

  it('a bare package root that require() resolves to a .json file is not a JavaScript module', async () => {
    const code = `${MENU_IMPORT}${CREATE_REQUIRE}const data = createRequire(import.meta.url)('@data/ui')\nexport const A = [Menu, data]\n`
    const built = await run(
      code,
      { '@acme/ui': ACME, '@data/ui': declaring('@data/ui', './data.json', { 'data.json': '{}' }) },
      { keepFor: KEEP_FLEX },
    )

    expect(built.error).toBeUndefined()
    expect(atomLayerAtoms(built.css)).toEqual(atoms('flex'))
  })

  it('a package under the @navecss scope that declares core is a consumer like any other', async () => {
    const built = await run(
      takingApp('@navecss/ui-kit/cn.js'),
      {
        '@acme/ui': ACME,
        '@navecss/ui-kit': declaring('@navecss/ui-kit', './index.js', {
          'index.js': "export const K = 'k'\n",
          'cn.js': CN,
        }),
      },
      { keepFor: KEEP_FLEX },
    )

    expect(onlyTakeLineOf(built.error, 'src/App.ts', '@navecss/ui-kit/cn.js')).toContain(REMEDY)
  })

  it('a nested manifest with an empty name does not hide the owning package’s declaration', async () => {
    const specifier = '../node_modules/@other/ui/dist/cn.js'
    const built = await run(
      takingApp(specifier),
      {
        '@acme/ui': ACME,
        '@other/ui': declaring('@other/ui', './index.js', {
          'index.js': "export const Other = 'o'\n",
          'dist/package.json': '{"name":""}',
          'dist/cn.js': CN,
        }),
      },
      { keepFor: KEEP_FLEX },
    )

    expect(onlyTakeLineOf(built.error, 'src/App.ts', specifier)).toContain(REMEDY)
  })
})

describe('AC-used-atoms-52 - row 57: the take in a module worker', () => {
  const START =
    "export const w = new Worker(new URL('./w.js', import.meta.url), { type: 'module' })\n"

  /**
   * Builds the app with a module worker holding `worker`, the worker kept out of the page's graph.
   */
  function withWorker(worker: string): ReturnType<typeof runScenario> {
    return runScenario({
      app: { 'src/a.js': START, 'src/w.js': worker },
      code: `${MENU_IMPORT}export const A = [Menu]\n`,
      imports: ['src/App.ts', 'src/a.js'],
      options: { keepFor: KEEP_FLEX },
      packages: { '@acme/ui': ACME },
    })
  }

  it('fails the build naming the worker module and its take', async () => {
    const built = await withWorker(
      `${CREATE_REQUIRE}const { Menu: M } = createRequire(import.meta.url)('@acme/ui/menu.js')\npostMessage(String(M))\n`,
    )

    expect(onlyTakeLineOf(built.error, 'src/w.js', '@acme/ui/menu.js')).toContain(REMEDY)
  })

  it('control: the worker importing the same specifier builds green', async () => {
    const built = await withWorker(
      "import { Menu as M } from '@acme/ui/menu.js'\npostMessage(String(M))\n",
    )

    expect(built.error).toBeUndefined()
    expect(atomLayerAtoms(built.css)).toEqual(atoms('flex'))
  })
})
