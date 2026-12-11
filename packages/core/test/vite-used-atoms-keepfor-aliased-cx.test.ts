/**
 * AC-used-atoms-52 row 60 covers: R17 on Vite for a package `keepFor` lists that takes Nave's `cx`
 * through a specifier of its own that resolves to the same file (a subpath import, `#cx`), by
 * `require()`, `createRequire()` or a dynamic import. Used as calls only, the take is the
 * package's own call, which `keepFor` stands in for. Any other use hands `cx` out where the build
 * cannot follow it, and fails the build whatever the application imports, with the line an
 * application module importing through that specifier gets; no `keepFor` entry clears it, and
 * `atomic: 'all'` builds it.
 */
import { describe, expect, it } from 'vitest'

import { atomLayerAtoms, atoms } from './helpers/used-atoms-app.ts'
import { KEEP_FLEX, KEEP_NONE, run } from './helpers/used-atoms-keepfor.ts'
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

    expect(built.error?.split('\n'), built.error).toContain(LINE)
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
 * A static import, or an `export ... from`, of the package's own specifier is not read yet: the
 * build is green and the atoms the app's calls through it name are missing. These rows record that
 * known gap, and a change that reads the form flips them.
 */
const STATIC_HANDED_OUT = [
  [
    'export { cx as cn } from',
    acme("export { cx as cn } from '#cx'\nexport { Menu } from './menu.js'\n", true),
  ],
  [
    'import { cx }, then export const cn = cx',
    acme(
      "import { cx } from '#cx'\nexport const cn = cx\nexport { Menu } from './menu.js'\n",
      true,
    ),
  ],
] as const

describe('AC-used-atoms-52 - row 60: a static import of the package specifier is a known gap', () => {
  const rows = STATIC_HANDED_OUT.flatMap(([name, files]) =>
    LISTS.map(([list, keepFor]) => [name, list, { files, keepFor }] as const),
  )

  it.each(rows)('%s, listed with %s, builds green with block missing', async (_, __, row) => {
    const built = await run(APP, { '@acme/ui': row.files }, { keepFor: row.keepFor })

    expect(built.error).toBeUndefined()
    expect(built.warnings).toEqual([])
    expect(atomLayerAtoms(built.css)).toContain('flex')
    expect(atomLayerAtoms(built.css)).not.toContain('block')
  })
})
