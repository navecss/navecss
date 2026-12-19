/**
 * AC-used-atoms-52 rows 55 and 60 where the project keeps Nave's `cx` behind a link: with Vite's
 * `resolve.preserveSymlinks` set, Vite names the link's path for the file while Node's `require()`
 * names the real one, and a `createRequire()` take is judged by the file Node loads. The cells
 * after them pin what a listed package's own `createRequire()` of its files builds: a file it
 * hands on fails the build, one it only calls, a `.json` file and a Vite-only alias build green.
 */
import { describe, expect, it } from 'vitest'

import { atomLayerAtoms, atoms, type Built } from './helpers/used-atoms-app.ts'
import { KEEP_FLEX, KEEP_NONE, runScenario } from './helpers/used-atoms-keepfor.ts'
import { IMPORT } from './helpers/used-atoms-rows.ts'

const CREATE_REQUIRE = "import { createRequire } from 'node:module'\n"
const APP = "import { Menu, cn } from '@acme/ui'\nexport const A = [Menu, cn('block')]\n"
const MENU = `${IMPORT}export const Menu = () => cx('flex')\n`
const LINE = "node_modules/@acme/ui/index.js: imports cx from '#cx'."
const UNREAD = 'src/App.ts: imports cx through a specifier the build does not read.'
const MODULE = 'node_modules/@acme/ui/index.js'
const LINKED = (): Record<string, unknown> => ({ resolve: { preserveSymlinks: true } })
const WRAPPER = { 'cx-wrap.cjs': "module.exports = require('@navecss/core/cx')\n" }
const LISTS = [
  ['[flex]', KEEP_FLEX],
  ['[]', KEEP_NONE],
] as const

/**
 * `@acme/ui` as an ES module that declares core, under the subpath imports `imports`: `index` is
 * its entry beside `menu.js`, with more `files` beside it.
 */
function acme(
  index: string,
  imports: Record<string, unknown>,
  files: Record<string, string> = {},
): Record<string, string> {
  return {
    'package.json': JSON.stringify({
      name: '@acme/ui',
      version: '1.0.0',
      main: './index.js',
      type: 'module',
      imports,
      dependencies: { '@navecss/core': '*' },
    }),
    'index.js': `${index}export { Menu } from './menu.js'\n`,
    'menu.js': MENU,
    ...files,
  }
}

const HANDING_OUT = `${CREATE_REQUIRE}export const cn = createRequire(import.meta.url)('#cx').cx\n`

describe('AC-used-atoms-52 - rows 55 and 60 with resolve.preserveSymlinks set', () => {
  it('row 55: createRequire() of #cx in the application, called, fails naming the module', async () => {
    const built = await runScenario({
      app: {
        'package.json': JSON.stringify({
          private: true,
          type: 'module',
          imports: { '#cx': '@navecss/core/cx' },
        }),
      },
      code: `import { Menu } from '@acme/ui'\n${CREATE_REQUIRE}const { cx } = createRequire(import.meta.url)('#cx')\nexport const A = [Menu, cx('block')]\n`,
      config: LINKED,
      imports: ['src/App.ts'],
      options: { keepFor: KEEP_FLEX },
      packages: {
        '@acme/ui': { 'index.js': "export { Menu } from './menu.js'\n", 'menu.js': MENU },
      },
    })

    expect((built.error ?? 'green, no error').split('\n'), built.error).toContain(UNREAD)
  })

  it.each([
    ['mapped for every condition', { '#cx': '@navecss/core/cx' }],
    ['mapped under require only', { '#cx': { require: '@navecss/core/cx' } }],
  ] as const)(
    'row 60: a listed package that hands out createRequire() of #cx, %s, is held',
    async (_, imports) => {
      const built = await runScenario({
        app: {},
        code: APP,
        config: LINKED,
        options: { keepFor: KEEP_FLEX },
        packages: { '@acme/ui': acme(HANDING_OUT, imports) },
      })

      expect((built.error ?? 'green, no error').split('\n'), built.error).toContain(LINE)
    },
  )
})

/**
 * The line the build prints for the module of the listed package and its one take of `specifier`
 * through `createRequire()` whose result it hands on.
 */
function ownFileLine(specifier: string): string {
  return `${MODULE}: requires '${specifier}' through createRequire() and hands on what it returns. That specifier names a file of the package this module is in, and keepFor stands in for that package's own calls, but the build does not read what createRequire() reaches, so it cannot tell whether what this module hands on is Nave's cx. If it is, a call your code makes through it names classes that ship with no rule, and no keepFor or cxModules entry changes that. Import that specifier instead. If this package is not yours to change, or that specifier does not load through import, ship every atom with atomic: 'all' in navePlugin().`
}

describe('AC-used-atoms-52 - row 60: a listed package’s createRequire() of its own file that it hands on', () => {
  it.each(LISTS)(
    'a #cx that require maps to the package’s own wrapper of cx fails naming the module and the specifier, listed with %s',
    async (_, keepFor) => {
      const files = acme(
        HANDING_OUT,
        { '#cx': { import: '@navecss/core/cx', require: './cx-wrap.cjs' } },
        WRAPPER,
      )
      const built = await runScenario({
        app: {},
        code: APP,
        options: { keepFor },
        packages: { '@acme/ui': files },
      })

      expect((built.error ?? 'green, no error').split('\n'), built.error).toContain(
        ownFileLine('#cx'),
      )
    },
  )

  it.each(LISTS)(
    'a createRequire() of the package’s own wrapper of cx by its path fails naming the module and the specifier, listed with %s',
    async (_, keepFor) => {
      const files = acme(
        `${CREATE_REQUIRE}export const cn = createRequire(import.meta.url)('./cx-wrap.cjs').cx\n`,
        { '#cx': '@navecss/core/cx' },
        WRAPPER,
      )
      const built = await runScenario({
        app: {},
        code: APP,
        options: { keepFor },
        packages: { '@acme/ui': files },
      })

      expect((built.error ?? 'green, no error').split('\n'), built.error).toContain(
        ownFileLine('./cx-wrap.cjs'),
      )
    },
  )
})

describe('AC-used-atoms-52 - row 60: a listed package’s createRequire() of its own file that it does not hand on', () => {
  const MENU_ONLY = "import { Menu } from '@acme/ui'\nexport const A = [Menu]\n"

  it.each(LISTS)(
    'a file taken by its path and only called builds green with the application’s atoms, listed with %s',
    async (_, keepFor) => {
      const files = acme(
        `${CREATE_REQUIRE}const { cx } = createRequire(import.meta.url)('./cx-wrap.cjs')\nexport const Own = () => cx('flex')\n`,
        { '#cx': '@navecss/core/cx' },
        WRAPPER,
      )
      const built = await runScenario({
        app: {},
        code: MENU_ONLY,
        options: { keepFor },
        packages: { '@acme/ui': files },
      })

      expect(built.error).toBeUndefined()
      expect(atomLayerAtoms(built.css)).toEqual(atoms('flex'))
    },
  )

  it('a .json file of its own, handed on, builds green', async () => {
    const files = acme(
      `${CREATE_REQUIRE}export const data = createRequire(import.meta.url)('./data.json')\n`,
      { '#cx': '@navecss/core/cx' },
      { 'data.json': '{"a":1}' },
    )
    const built = await runScenario({
      app: {},
      code: MENU_ONLY,
      options: { keepFor: KEEP_FLEX },
      packages: { '@acme/ui': files },
    })

    expect(built.error).toBeUndefined()
    expect(atomLayerAtoms(built.css)).toEqual(atoms('flex'))
  })

  it('a file of its own that only a Vite alias names, handed on, builds green', async () => {
    const files = acme(
      `${CREATE_REQUIRE}export const cn = createRequire(import.meta.url)('~wrap').cx\n`,
      { '#cx': '@navecss/core/cx' },
      WRAPPER,
    )
    const built = await runScenario({
      app: {},
      code: APP,
      config: (root) => ({
        resolve: { alias: { '~wrap': `${root}/node_modules/@acme/ui/cx-wrap.cjs` } },
      }),
      options: { keepFor: KEEP_FLEX },
      packages: { '@acme/ui': files },
    })

    expect(built.error).toBeUndefined()
    expect(atomLayerAtoms(built.css)).toEqual(atoms('flex'))
  })
})

describe('AC-used-atoms-52 - row 60: which calls of a listed package’s own createRequire() take build', () => {
  const MENU_ONLY = "import { Menu } from '@acme/ui'\nexport const A = [Menu]\n"
  const TAKE = "createRequire(import.meta.url)('./cx-wrap.cjs')"
  const WRAPPER_WITH_CN = {
    'cx-wrap.cjs': "const { cx } = require('@navecss/core/cx')\nmodule.exports = { cx, cn: cx }\n",
  }

  function ownTake(index: string, keepFor: typeof KEEP_FLEX | typeof KEEP_NONE): Promise<Built> {
    return runScenario({
      app: {},
      code: MENU_ONLY,
      options: { keepFor },
      packages: {
        '@acme/ui': acme(
          `${CREATE_REQUIRE}${index}`,
          { '#cx': '@navecss/core/cx' },
          WRAPPER_WITH_CN,
        ),
      },
    })
  }

  it.each([
    ['calling the result directly', `export const Own = () => ${TAKE}('flex')\n`],
    [
      'binding the result to a name and calling it',
      `const cn = ${TAKE}\nexport const Own = () => cn('flex')\n`,
    ],
    [
      'calling a member other than cx on the result',
      `export const Own = () => ${TAKE}.cn('flex')\n`,
    ],
    [
      'calling a member other than cx on the result bound to a name',
      `const m = ${TAKE}\nexport const Own = () => m.cn('flex')\n`,
    ],
  ] as const)(
    'a file of its own taken by its path and used by %s fails naming the module and the specifier',
    async (_, index) => {
      const built = await ownTake(index, KEEP_FLEX)

      expect((built.error ?? 'green, no error').split('\n'), built.error).toContain(
        ownFileLine('./cx-wrap.cjs'),
      )
    },
  )

  it.each(LISTS)(
    'a file taken by its path with a non-cx export taken out by name and called builds green, listed with %s',
    async (_, keepFor) => {
      const built = await ownTake(
        `const { cn } = ${TAKE}\nexport const Own = () => cn('flex')\n`,
        keepFor,
      )

      expect(built.error).toBeUndefined()
      expect(atomLayerAtoms(built.css)).toEqual(atoms('flex'))
    },
  )
})

describe('AC-used-atoms-52 - row 60: a listed package’s createRequire() of a dependency installed inside it', () => {
  const NESTED = {
    'node_modules/left-pad/index.js': 'module.exports = (s) => s\n',
    'node_modules/left-pad/package.json': JSON.stringify({ name: 'left-pad', version: '1.0.0' }),
  }
  const MENU_ONLY = "import { Menu } from '@acme/ui'\nexport const A = [Menu]\n"

  it.each(LISTS)(
    'a nested dependency handed on builds green with the application’s atoms, listed with %s',
    async (_, keepFor) => {
      const files = acme(
        `${CREATE_REQUIRE}export const pad = createRequire(import.meta.url)('left-pad')\n`,
        { '#cx': '@navecss/core/cx' },
        NESTED,
      )
      const built = await runScenario({
        app: {},
        code: MENU_ONLY,
        options: { keepFor },
        packages: { '@acme/ui': files },
      })

      expect(built.error).toBeUndefined()
      expect(atomLayerAtoms(built.css)).toEqual(atoms('flex'))
    },
  )

  it('a file of the package itself taken by its own name, handed on, still fails', async () => {
    const files = acme(
      `${CREATE_REQUIRE}export const cn = createRequire(import.meta.url)('@acme/ui/cx-wrap.cjs').cx\n`,
      { '#cx': '@navecss/core/cx' },
      {
        ...WRAPPER,
        ...NESTED,
        'package.json': JSON.stringify({
          name: '@acme/ui',
          version: '1.0.0',
          type: 'module',
          exports: { '.': './index.js', './cx-wrap.cjs': './cx-wrap.cjs' },
          dependencies: { '@navecss/core': '*' },
        }),
      },
    )
    const built = await runScenario({
      app: {},
      code: APP,
      options: { keepFor: KEEP_FLEX },
      packages: { '@acme/ui': files },
    })

    expect((built.error ?? 'green, no error').split('\n'), built.error).toContain(
      ownFileLine('@acme/ui/cx-wrap.cjs'),
    )
  })
})

describe('AC-used-atoms-52 - row 60: a createRequire() of a name only Vite knows', () => {
  it('a Vite alias to Nave’s cx taken by createRequire() in a listed package builds green with no message', async () => {
    const built = await runScenario({
      app: {},
      code: APP,
      config: (root) => ({
        resolve: { alias: { '~cx': `${root}/node_modules/@navecss/core/dist/cx.js` } },
      }),
      options: { keepFor: KEEP_FLEX },
      packages: {
        '@acme/ui': acme(
          `${CREATE_REQUIRE}export const cn = createRequire(import.meta.url)('~cx').cx\n`,
          { '#cx': '@navecss/core/cx' },
        ),
      },
    })

    expect(built.error).toBeUndefined()
    expect(built.warnings).toEqual([])
    expect(atomLayerAtoms(built.css)).toEqual(atoms('flex'))
  })
})
