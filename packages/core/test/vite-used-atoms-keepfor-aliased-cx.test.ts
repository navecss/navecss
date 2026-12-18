/**
 * AC-used-atoms-52 rows 60, 64 and 65 cover: R17 on Vite for a package `keepFor` lists that takes
 * Nave's `cx` through a specifier of its own that resolves to the same file (a subpath import,
 * `#cx`), by `require()`, `createRequire()`, a dynamic import, a static import or an `export ...
 * from`. Used as calls only, the take is the
 * package's own call, which `keepFor` stands in for. Any other use hands `cx` out where the build
 * cannot follow it, and fails the build whatever the application imports, with the line an
 * application module importing through that specifier gets; no `keepFor` entry clears it, and
 * `atomic: 'all'` builds it.
 */
import { describe, expect, it } from 'vitest'

import { atomLayerAtoms, atoms } from './helpers/used-atoms-app.ts'
import { KEEP_FLEX, KEEP_NONE, run, runScenario } from './helpers/used-atoms-keepfor.ts'
import { IMPORT } from './helpers/used-atoms-rows.ts'

const APP = "import { Menu, cn } from '@acme/ui'\nexport const A = [Menu, cn('block')]\n"
const CALLING_APP = "import { Menu } from '@acme/ui'\nexport const A = [Menu]\n"
const MENU = `${IMPORT}export const Menu = () => cx('flex')\n`
const CREATE_REQUIRE = "import { createRequire } from 'node:module'\n"
const LINE = "node_modules/@acme/ui/index.js: imports cx from '#cx'."

/**
 * The files of `@acme/ui`, whose `#cx` names Nave's `cx`: `index` as its entry beside `menu.js`.
 */
function acme(index: string, isModule: boolean): Record<string, string> {
  return {
    'package.json': JSON.stringify({
      name: '@acme/ui',
      version: '1.0.0',
      main: './index.js',
      ...(isModule && { type: 'module' }),
      imports: { '#cx': '@navecss/core/cx' },
      dependencies: { '@navecss/core': '*' },
    }),
    'index.js': index,
    'menu.js': MENU,
  }
}

const HANDED_OUT = [
  [
    'require() in CommonJS',
    acme(
      "exports.cn = require('#cx').cx\nmodule.exports.Menu = require('./menu.js').Menu\n",
      false,
    ),
  ],
  [
    'createRequire()',
    acme(
      `${CREATE_REQUIRE}export const cn = createRequire(import.meta.url)('#cx').cx\nexport { Menu } from './menu.js'\n`,
      true,
    ),
  ],
  [
    'a dynamic import',
    acme("export const cn = (await import('#cx')).cx\nexport { Menu } from './menu.js'\n", true),
  ],
] as const

const CALLED = [
  [
    'require() in CommonJS',
    acme(
      "const { cx } = require('#cx')\nexports.Menu = () => cx('flex')\nexports.cn = () => ''\n",
      false,
    ),
  ],
  [
    'require() in CommonJS, a member bound to a name',
    acme("const cx = require('#cx').cx\nexports.Menu = () => cx('flex')\n", false),
  ],
  [
    'require() in CommonJS, called through the module',
    acme("const m = require('#cx')\nexports.Menu = (v) => m.cx('flex', v)\n", false),
  ],
  [
    'createRequire()',
    acme(
      `${CREATE_REQUIRE}const { cx } = createRequire(import.meta.url)('#cx')\nexport const Menu = () => cx('flex')\n`,
      true,
    ),
  ],
  [
    'a dynamic import',
    acme("const { cx } = await import('#cx')\nexport const Menu = () => cx('flex')\n", true),
  ],
] as const

const LISTS = [
  ["['flex']", KEEP_FLEX],
  ['[]', KEEP_NONE],
] as const

describe('AC-used-atoms-52 - row 60: a listed package that hands out cx through its own specifier', () => {
  const apps = [
    ['takes cn', APP],
    ['takes only Menu', CALLING_APP],
  ] as const
  const rows = HANDED_OUT.flatMap(([name, files]) =>
    LISTS.flatMap(([list, keepFor]) =>
      apps.map(([taking, app]) => [name, list, taking, { app, files, keepFor }] as const),
    ),
  )

  it.each(rows)('%s, listed with %s, the app %s, fails', async (_, __, ___, row) => {
    const built = await run(row.app, { '@acme/ui': row.files }, { keepFor: row.keepFor })

    expect((built.error ?? 'green, no error').split('\n'), built.error).toContain(LINE)
    expect(built.error).not.toMatch(/keepFor/u)
  })

  it.each(HANDED_OUT)('%s is green with atomic: all set', async (_, files) => {
    const built = await run(APP, { '@acme/ui': files }, { keepFor: KEEP_FLEX, atomic: 'all' })

    expect(built.error).toBeUndefined()
    expect(atomLayerAtoms(built.css)).toEqual(expect.arrayContaining(['block', 'flex']))
  })

  it.each(CALLED)(
    '%s, only called, listed with [flex], is green and ships flex',
    async (_, files) => {
      const built = await run(CALLING_APP, { '@acme/ui': files }, { keepFor: KEEP_FLEX })

      expect(built.error).toBeUndefined()
      expect(built.warnings).toEqual([])
      expect(atomLayerAtoms(built.css)).toEqual(atoms('flex'))
    },
  )

  it.each(CALLED)('%s, only called, listed with [], is green', async (_, files) => {
    const built = await run(CALLING_APP, { '@acme/ui': files }, { keepFor: KEEP_NONE })

    expect(built.error).toBeUndefined()
    expect(built.warnings).toEqual([])
  })
})

/**
 * `@acme/ui` whose `#cx` names Nave's `cx` file under the `require` condition only, with `index`
 * as its entry beside `menu.js`.
 */
function acmeRequireOnly(index: string, isModule: boolean): Record<string, string> {
  return {
    ...acme(index, isModule),
    'package.json': JSON.stringify({
      name: '@acme/ui',
      version: '1.0.0',
      main: './index.js',
      ...(isModule && { type: 'module' }),
      imports: { '#cx': { require: '@navecss/core/cx' } },
      dependencies: { '@navecss/core': '*' },
    }),
  }
}

describe('AC-used-atoms-52 - row 60 (iv): a listed package whose #cx is mapped under require only', () => {
  const HANDED = [
    [
      'require() in CommonJS',
      acmeRequireOnly(
        "exports.cn = require('#cx').cx\nmodule.exports.Menu = require('./menu.js').Menu\n",
        false,
      ),
    ],
    [
      'createRequire()',
      acmeRequireOnly(
        `${CREATE_REQUIRE}export const cn = createRequire(import.meta.url)('#cx').cx\nexport { Menu } from './menu.js'\n`,
        true,
      ),
    ],
  ] as const
  const rows = HANDED.flatMap(([name, files]) =>
    LISTS.map(([list, keepFor]) => [name, list, { files, keepFor }] as const),
  )

  it.each(rows)('%s, listed with %s, handed out, is held and never a crash', async (_, __, row) => {
    const built = await run(APP, { '@acme/ui': row.files }, { keepFor: row.keepFor })

    expect((built.error ?? 'green, no error').split('\n'), built.error).toContain(LINE)
    expect(built.error).not.toMatch(/keepFor/u)
  })

  it.each(LISTS)(
    'createRequire() of #cx only called, listed with %s, is green and ships what keepFor stands in for',
    async (list, keepFor) => {
      const files = acmeRequireOnly(
        `${CREATE_REQUIRE}const { cx } = createRequire(import.meta.url)('#cx')\nexport const Menu = (v) => cx('flex', v)\n`,
        true,
      )
      const built = await run(CALLING_APP, { '@acme/ui': files }, { keepFor })

      expect(built.error).toBeUndefined()
      expect(built.warnings).toEqual([])
      expect(atomLayerAtoms(built.css)).toEqual(list === '[]' ? [] : atoms('flex'))
    },
  )
})

/**
 * The subpath import that names Nave's `cx` file as `#cx`.
 */
const CX_IMPORT = { '#cx': '@navecss/core/cx' }

/**
 * `@acme/ui` as an ES module whose `index.js` holds `text` beside `export { Menu }`, under the
 * subpath imports `imports`, with more `files` beside it.
 */
function acmeStatic(
  text: string,
  imports: Record<string, unknown> = CX_IMPORT,
  files: Record<string, string> = {},
): Record<string, string> {
  return {
    ...acme(`${text}export { Menu } from './menu.js'\n`, true),
    'package.json': JSON.stringify({
      name: '@acme/ui',
      version: '1.0.0',
      main: './index.js',
      type: 'module',
      imports,
      dependencies: { '@navecss/core': '*' },
    }),
    ...files,
  }
}

const TAKES_CX = "import { Menu, cx } from '@acme/ui'\nexport const A = [Menu, cx('block')]\n"

const STATIC_HANDED_OUT = [
  ["export { cx } from '#cx'", acmeStatic("export { cx } from '#cx'\n"), TAKES_CX, '#cx'],
  ["export { cx as cn } from '#cx'", acmeStatic("export { cx as cn } from '#cx'\n"), APP, '#cx'],
  ["export * from '#cx'", acmeStatic("export * from '#cx'\n"), TAKES_CX, '#cx'],
  [
    "export * as n from '#cx'",
    acmeStatic("export * as n from '#cx'\n"),
    "import { Menu, n } from '@acme/ui'\nexport const A = [Menu, n.cx('block')]\n",
    '#cx',
  ],
  [
    "import { cx } from '#cx', then export const cn = cx",
    acmeStatic("import { cx } from '#cx'\nexport const cn = cx\n"),
    APP,
    '#cx',
  ],
  [
    "import * as m from '#cx', then export const cn = m.cx",
    acmeStatic("import * as m from '#cx'\nexport const cn = m.cx\n"),
    APP,
    '#cx',
  ],
  [
    "export { cx as cn } from '#n/cx' under a pattern",
    acmeStatic("export { cx as cn } from '#n/cx'\n", { '#n/*': '@navecss/core/*' }),
    APP,
    '#n/cx',
  ],
] as const

describe('AC-used-atoms-52 - row 64: a listed package that hands out cx through its own specifier by a static take', () => {
  const apps = [
    ['takes the name', undefined],
    ['takes only Menu', CALLING_APP],
  ] as const
  const rows = STATIC_HANDED_OUT.flatMap(([name, files, app, specifier]) =>
    LISTS.flatMap(([list, keepFor]) =>
      apps.map(
        ([taking, only]) =>
          [name, list, taking, { app: only ?? app, files, keepFor, specifier }] as const,
      ),
    ),
  )

  it.each(rows)('%s, listed with %s, the app %s, is held', async (_, __, ___, row) => {
    const built = await run(row.app, { '@acme/ui': row.files }, { keepFor: row.keepFor })

    expect((built.error ?? 'green, no error').split('\n'), built.error).toContain(
      `node_modules/@acme/ui/index.js: imports cx from '${row.specifier}'.`,
    )
    expect(built.error).not.toMatch(/keepFor/u)
  })

  it("export { cx as cn } from '#cx' with cxModules: ['@acme/ui'] added still fails, and no line says the entry clears it", async () => {
    const built = await run(
      APP,
      { '@acme/ui': STATIC_HANDED_OUT[1][1] },
      {
        keepFor: KEEP_FLEX,
        cxModules: ['@acme/ui'],
      },
    )

    expect((built.error ?? 'green, no error').split('\n'), built.error).toContain(LINE)
    expect(built.error).not.toMatch(/keepFor|cxModules/u)
  })

  it.each(STATIC_HANDED_OUT)('%s is green with atomic: all set', async (_, files, app) => {
    const built = await run(app, { '@acme/ui': files }, { keepFor: KEEP_FLEX, atomic: 'all' })

    expect(built.error).toBeUndefined()
    expect(atomLayerAtoms(built.css)).toEqual(expect.arrayContaining(['block', 'flex']))
  })
})

const NAMESPACE_USES = [
  ['passed to a function', 'const wrap = (x) => x\nexport const u = wrap(m)\n', 'u'],
  ['its cx member exported', 'export const cn = m.cx\n', 'cn'],
  ['its cx member bound', 'export const cn = m.cx.bind(null)\n', 'cn'],
  ['a member by a computed key called', "export const f = (k) => m[k]('flex')\n", 'f'],
  ['a member other than cx called on it', "export const f = (v) => m.cn('flex', v)\n", 'f'],
] as const

describe('AC-used-atoms-52 - row 65: the controls of row 64', () => {
  const CALLS_ONLY = [
    [
      "import { cx } from '#cx', only called",
      acmeStatic("import { cx } from '#cx'\nexport const Pill = (v) => cx('flex', v)\n"),
    ],
    [
      "import * as m from '#cx', only called through m.cx",
      acmeStatic("import * as m from '#cx'\nexport const Pill = (v) => m.cx('flex', v)\n"),
    ],
    [
      "import * as m from '#cx', only called through m?.cx",
      acmeStatic("import * as m from '#cx'\nexport const Pill = (v) => m?.cx('flex', v)\n"),
    ],
    ["export {} from '#cx', which forwards no name", acmeStatic("export {} from '#cx'\n")],
  ] as const
  const rows = CALLS_ONLY.flatMap(([name, files]) =>
    LISTS.map(([list, keepFor]) => [name, list, { files, keepFor }] as const),
  )

  it.each(rows)('%s, listed with %s, is green', async (_, __, row) => {
    const built = await run(CALLING_APP, { '@acme/ui': row.files }, { keepFor: row.keepFor })

    expect(built.error).toBeUndefined()
    expect(built.warnings).toEqual([])
    expect(atomLayerAtoms(built.css)).toEqual(atoms('flex'))
  })

  it.each(LISTS)(
    "the literal export { cx as cn } from '@navecss/core/cx', listed with %s, keeps its cxModules problem",
    async (_, keepFor) => {
      const built = await run(
        APP,
        { '@acme/ui': acmeStatic("export { cx as cn } from '@navecss/core/cx'\n") },
        { keepFor },
      )

      expect(built.error).toContain(
        'a re-export of cx, which the build follows only from a module listed in cxModules.',
      )
      expect(built.error).not.toContain(LINE)
    },
  )

  const TAKING = [
    ['takes only Menu', () => CALLING_APP],
    [
      'takes the name handed out',
      (name: string) =>
        `import { Menu, ${name} } from '@acme/ui'\nexport const A = [Menu, ${name}]\n`,
    ],
  ] as const
  const namespaceRows = NAMESPACE_USES.flatMap(([use, text, name]) =>
    LISTS.flatMap(([list, keepFor]) =>
      TAKING.map(
        ([taking, app]) => [use, list, taking, { app: app(name), keepFor, text }] as const,
      ),
    ),
  )

  it.each(namespaceRows)(
    "import * as m from '#cx', %s, listed with %s, the app %s, is held with no keepFor line",
    async (_, __, ___, row) => {
      const files = acmeStatic(`import * as m from '#cx'\n${row.text}`)
      const built = await run(row.app, { '@acme/ui': files }, { keepFor: row.keepFor })

      expect((built.error ?? 'green, no error').split('\n'), built.error).toContain(LINE)
      expect(built.error).not.toMatch(/keepFor/u)
    },
  )

  it.each(LISTS)(
    "a '#cx' that names the package's own join function, listed with %s, is green",
    async (_, keepFor) => {
      const files = acmeStatic(
        "export { cx as cn } from '#cx'\n",
        { '#cx': './join.js' },
        {
          'join.js': "export const cx = (...a) => a.join(' ')\n",
        },
      )
      const built = await run(APP, { '@acme/ui': files }, { keepFor })

      expect(built.error).toBeUndefined()
      expect(built.warnings).toEqual([])
      expect(atomLayerAtoms(built.css)).toEqual(atoms('flex'))
    },
  )
})

/**
 * `#cx` where Node's `require()` and Vite's `import` resolution name different files: `require`
 * (and `default`) name `required`, `import` names `imported`.
 */
function splitCx(imported: string, required: string): Record<string, unknown> {
  return { '#cx': { import: imported, require: required } }
}

describe('AC-used-atoms-52 - row 60: a listed package whose #cx maps require and import to different files', () => {
  const SPLIT = splitCx('./fake.js', '@navecss/core/cx')
  const FAKE = { 'fake.js': "export const cx = (...a) => a.join(' ')\n" }
  const HANDED = [
    [
      'createRequire()',
      acmeStatic(
        `${CREATE_REQUIRE}export const cn = createRequire(import.meta.url)('#cx').cx\n`,
        SPLIT,
        FAKE,
      ),
    ],
    [
      'require() in CommonJS',
      {
        ...acme(
          "exports.cn = require('#cx').cx\nexports.Menu = require('./menu.js').Menu\n",
          false,
        ),
        ...FAKE,
        'package.json': JSON.stringify({
          name: '@acme/ui',
          version: '1.0.0',
          main: './index.js',
          imports: SPLIT,
          dependencies: { '@navecss/core': '*' },
        }),
      },
    ],
  ] as const
  const rows = HANDED.flatMap(([name, files]) =>
    LISTS.map(([list, keepFor]) => [name, list, { files, keepFor }] as const),
  )

  it.each(rows)(
    '%s, require to Nave’s cx and import to another file, listed with %s, is held',
    async (_, __, row) => {
      const built = await run(APP, { '@acme/ui': row.files }, { keepFor: row.keepFor })

      expect((built.error ?? 'green, no error').split('\n'), built.error).toContain(LINE)
      expect(built.error).not.toMatch(/keepFor/u)
    },
  )

  it.each(LISTS)(
    'createRequire(), require to another file and import to Nave’s cx, listed with %s, fails as a take of its own file it hands on: Node loads the other file',
    async (_, keepFor) => {
      const files = acmeStatic(
        `${CREATE_REQUIRE}export const cn = createRequire(import.meta.url)('#cx').cx\n`,
        splitCx('@navecss/core/cx', './fake.js'),
        FAKE,
      )
      const built = await run(APP, { '@acme/ui': files }, { keepFor })

      expect(built.error, 'green, no error').toContain(
        "node_modules/@acme/ui/index.js: requires '#cx' through createRequire() and hands on what it returns.",
      )
      expect(built.error).not.toContain(LINE)
    },
  )

  it.each(LISTS)(
    "export { cx as cn } from '#cx', import to Nave's cx and require to another file, listed with %s, is held: Vite bundles it",
    async (_, keepFor) => {
      const files = acmeStatic(
        "export { cx as cn } from '#cx'\n",
        splitCx('@navecss/core/cx', './fake.js'),
        FAKE,
      )
      const built = await run(APP, { '@acme/ui': files }, { keepFor })

      expect((built.error ?? 'green, no error').split('\n'), built.error).toContain(LINE)
    },
  )
})

describe('AC-used-atoms-52 - row 55: a createRequire() take of #cx in the application, judged by the file Node loads', () => {
  const UNREAD = 'src/App.ts: imports cx through a specifier the build does not read.'
  const CALLS = `import { Menu } from '@acme/ui'\n${CREATE_REQUIRE}const { cx } = createRequire(import.meta.url)('#cx')\nexport const A = [Menu, cx('block')]\n`
  const FAKE = { 'src/fake.js': "export const cx = (...a) => a.join(' ')\n" }
  const manifestWith = (conditions: unknown): Record<string, string> => ({
    'package.json': JSON.stringify({
      private: true,
      type: 'module',
      imports: { '#cx': conditions },
    }),
    ...FAKE,
  })

  it.each([
    [
      'import to another file and default to Nave’s cx',
      { import: './src/fake.js', default: '@navecss/core/cx' },
    ],
    ['one file, Nave’s cx', '@navecss/core/cx'],
  ] as const)('#cx mapped with %s, fails naming the module', async (_, conditions) => {
    const built = await runScenario({
      app: manifestWith(conditions),
      code: CALLS,
      imports: ['src/App.ts'],
      options: { keepFor: KEEP_FLEX },
      packages: {
        '@acme/ui': { 'index.js': "export { Menu } from './menu.js'\n", 'menu.js': MENU },
      },
    })

    expect((built.error ?? 'green, no error').split('\n'), built.error).toContain(UNREAD)
  })

  it('#cx mapped with import to Nave’s cx and default to another file is not a take of cx: Node loads the application’s own file', async () => {
    const built = await runScenario({
      app: manifestWith({ import: '@navecss/core/cx', default: './src/fake.js' }),
      code: CALLS,
      imports: ['src/App.ts'],
      options: { keepFor: KEEP_FLEX },
      packages: {
        '@acme/ui': { 'index.js': "export { Menu } from './menu.js'\n", 'menu.js': MENU },
      },
    })

    expect(built.error).toContain("src/App.ts: requires '#cx' through createRequire()")
    expect(built.error).not.toContain('imports cx through')
  })
})
