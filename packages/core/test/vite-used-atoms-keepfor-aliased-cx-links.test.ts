/**
 * AC-used-atoms-52 rows 55 and 60 where the project keeps Nave's `cx` behind a link: with Vite's
 * `resolve.preserveSymlinks` set, Vite names the link's path for the file while Node's `require()`
 * names the real one, and a `createRequire()` take is judged by the file Node loads. The cells
 * after them pin what a listed package's own `createRequire()` of its files and of a Vite-only
 * alias builds, as accepted residuals.
 */
import { describe, expect, it } from 'vitest'

import { atomLayerAtoms, atoms } from './helpers/used-atoms-app.ts'
import { KEEP_FLEX, KEEP_NONE, runScenario } from './helpers/used-atoms-keepfor.ts'
import { IMPORT } from './helpers/used-atoms-rows.ts'

const CREATE_REQUIRE = "import { createRequire } from 'node:module'\n"
const APP = "import { Menu, cn } from '@acme/ui'\nexport const A = [Menu, cn('block')]\n"
const MENU = `${IMPORT}export const Menu = () => cx('flex')\n`
const LINE = "node_modules/@acme/ui/index.js: imports cx from '#cx'."
const UNREAD = 'src/App.ts: imports cx through a specifier the build does not read.'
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

describe('AC-used-atoms-52 - row 60: accepted residual, a listed package’s createRequire() of its own file', () => {
  it.each(LISTS)(
    'a #cx that require maps to the package’s own wrapper of cx builds green, listed with %s',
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

      expect(built.error).toBeUndefined()
      expect(atomLayerAtoms(built.css)).toEqual(atoms('flex'))
    },
  )

  it.each(LISTS)(
    'a createRequire() of the package’s own wrapper of cx by its path builds green, listed with %s',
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

      expect(built.error).toBeUndefined()
      expect(atomLayerAtoms(built.css)).toEqual(atoms('flex'))
    },
  )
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
