/**
 * AC-used-atoms-52 rows 53 to 55 cover: R17 on Vite, for a dependency that takes Nave's own `cx` by
 * a CommonJS require (`require()`, TypeScript's `import x = require()`, or a `createRequire()`
 * result), now that `@navecss/core/cx` loads through `require()`. A require used as calls only is
 * the package's own call, which `keepFor` stands in for; any other use hands `cx` out where the
 * build cannot follow it, and fails the build whatever the application imports, with no `keepFor`
 * entry that clears it. Outside a listed package (an unlisted dependency, or the application), each
 * `require()` and `import x = require()` form keeps the line it printed before: an import of `cx`
 * through a specifier the build does not follow. Each `createRequire()` form prints that same line:
 * Vite leaves a module required that way out of the graph, so the take is read from the requiring
 * module's own parse and judged as a plain `require()` of the same specifier.
 */
import { describe, expect, it } from 'vitest'

import { atomLayerAtoms, atoms } from './helpers/used-atoms-app.ts'
import { KEEP_FLEX, KEEP_NONE, run } from './helpers/used-atoms-keepfor.ts'
import { IMPORT } from './helpers/used-atoms-rows.ts'

const ONLY_MENU = "import { Menu } from '@acme/ui'\nexport const A = [Menu]\n"
const MENU_ESM = `${IMPORT}export const Menu = () => cx('flex')\n`
const REQUIRE_CX = "require('@navecss/core/cx')"
const CREATE_REQUIRE = "import { createRequire } from 'node:module'\n"
const RENAMED_REQUIRE = "import { createRequire as load } from 'node:module'\n"
const RENAMED_BARE_REQUIRE = "import { createRequire as load } from 'module'\n"

type Files = Record<string, string>

/**
 * One form, and the files of `@acme/ui` that hold it: CommonJS beside an ES module `menu.js` that
 * calls `cx`, or an ES module for `createRequire()` and TypeScript's `import x = require()`.
 */
interface Form {
  readonly name: string
  readonly files: Files
  /**
   * The form as an application module writes it: its file name and its text.
   */
  readonly app: readonly [string, string]
}

function manifest(main: string, isModule: boolean): string {
  return JSON.stringify({
    name: '@acme/ui',
    version: '1.0.0',
    main,
    ...(isModule && { type: 'module' }),
    dependencies: { '@navecss/core': '*' },
  })
}

/**
 * A CommonJS `index.js` that writes `text` beside the `Menu` it passes on from `menu.js`.
 */
function commonJs(name: string, text: string): Form {
  return {
    name,
    files: {
      'package.json': manifest('./index.js', false),
      'index.js': `${text}\nmodule.exports.Menu = require('./menu.js').Menu\n`,
      'menu.js': MENU_ESM,
    },
    app: ['src/extra.cjs', `${text}\n`],
  }
}

/**
 * An ES module `index.js` (or `index.ts`) that writes `text` and passes `Menu` on from `menu.js`.
 */
function esModule(name: string, text: string, file = 'index.js'): Form {
  return {
    name,
    files: {
      'package.json': manifest(`./${file}`, true),
      [file]: `${text}\nexport { Menu } from './menu.js'\n`,
      'menu.js': MENU_ESM,
    },
    app: [file === 'index.ts' ? 'src/extra.ts' : 'src/extra.js', `${text}\n`],
  }
}

/**
 * A CommonJS `index.js` whose own `Menu` takes `cx` by `take` and calls it through `call`.
 */
function calling(name: string, take: string, call: string): Form {
  const text = `${take}\nexports.Menu = () => ${call}('flex')\n`
  return {
    name,
    files: { 'package.json': manifest('./index.js', false), 'index.js': text },
    app: ['src/extra.cjs', text],
  }
}

/**
 * An ES module `index.js` (or `index.ts`) whose own `Menu` takes `cx` by `take` and calls it.
 */
function callingModule(name: string, take: string, call: string, file = 'index.js'): Form {
  const text = `${take}\nexport const Menu = () => ${call}('flex')\n`
  return {
    name,
    files: { 'package.json': manifest(`./${file}`, true), [file]: text },
    app: [file === 'index.ts' ? 'src/extra.ts' : 'src/extra.js', text],
  }
}

const HANDED_OUT: readonly Form[] = [
  commonJs('exports.cn = require(cx).cx', `exports.cn = ${REQUIRE_CX}.cx`),
  commonJs('module.exports = require(cx)', `module.exports = ${REQUIRE_CX}`),
  commonJs('a required module stored on exports', `const m = ${REQUIRE_CX}\nexports.m = m`),
  commonJs('a destructured cx stored on exports', `const { cx } = ${REQUIRE_CX}\nexports.k = cx`),
  commonJs(
    'a destructured cx passed on',
    `const { cx } = ${REQUIRE_CX}\nexports.f = memo(cx)\nfunction memo(f) { return f }`,
  ),
  commonJs(
    'a member that returns the module, valueOf, called',
    `const m = ${REQUIRE_CX}\nexports.t = m.valueOf()`,
  ),
  commonJs(
    'a member called by a computed key',
    `const m = ${REQUIRE_CX}\nexports.t = m[globalThis.k]()`,
  ),
  esModule(
    'import x = require(cx) exported, in TypeScript',
    "import x = require('@navecss/core/cx')\nexport const k = x",
    'index.ts',
  ),
  esModule(
    'a createRequire() result exported',
    `${CREATE_REQUIRE}export const m = createRequire(import.meta.url)('@navecss/core/cx')`,
  ),
  esModule(
    'a createRequire() imported under another name, exported',
    `${RENAMED_REQUIRE}export const m = load(import.meta.url)('@navecss/core/cx')`,
  ),
  esModule(
    'a createRequire() imported under another name from module, exported',
    `${RENAMED_BARE_REQUIRE}export const m = load(import.meta.url)('@navecss/core/cx')`,
  ),
]

const CALLED: readonly Form[] = [
  calling('a destructured cx', `const { cx } = ${REQUIRE_CX}`, 'cx'),
  calling('a member bound to a name', `const cx = ${REQUIRE_CX}.cx`, 'cx'),
  calling('a module called through a member', `const m = ${REQUIRE_CX}`, 'm.cx'),
  callingModule(
    'import x = require(cx), in TypeScript',
    "import x = require('@navecss/core/cx')",
    'x.cx',
    'index.ts',
  ),
  callingModule(
    'a createRequire() result destructured',
    `${CREATE_REQUIRE}const { cx } = createRequire(import.meta.url)('@navecss/core/cx')`,
    'cx',
  ),
  callingModule(
    'a createRequire() imported under another name, destructured',
    `${RENAMED_REQUIRE}const { cx } = load(import.meta.url)('@navecss/core/cx')`,
    'cx',
  ),
]

const LISTS = [
  ["['flex']", KEEP_FLEX],
  ['[]', KEEP_NONE],
] as const

/**
 * The line the build prints for a dependency file whose take of `cx` it cannot follow, or
 * `undefined`.
 */
function heldLineOf(error: string | undefined): string | undefined {
  return error?.split('\n').find((line) => line.includes(' uses cx in '))
}

/**
 * Each form with its name first, for the test title.
 */
function named(forms: readonly Form[]): (readonly [string, Form])[] {
  return forms.map((form) => [form.name, form] as const)
}

const UNFOLLOWED = 'imports cx through a specifier the build does not'
const UNREAD = 'imports cx through a specifier the build does not read.'

describe('AC-used-atoms-52 - row 53: a listed dependency that hands out a cx it requires', () => {
  const rows = HANDED_OUT.flatMap((form) =>
    LISTS.map(([list, keepFor]) => [form.name, list, keepFor, form] as const),
  )

  it.each(rows)('%s, listed with %s, fails closed', async (_, __, keepFor, form) => {
    const built = await run(ONLY_MENU, { '@acme/ui': form.files }, { keepFor })

    expect(heldLineOf(built.error), built.error).toContain('node_modules/@acme/ui/index.')
  })

  it.each(named(HANDED_OUT))('%s is green with atomic: all set', async (_, form) => {
    const built = await run(
      ONLY_MENU,
      { '@acme/ui': form.files },
      {
        keepFor: KEEP_FLEX,
        atomic: 'all',
      },
    )

    expect(built.error).toBeUndefined()
    expect(atomLayerAtoms(built.css)).toEqual(expect.arrayContaining(['block', 'flex']))
  })
})

describe('AC-used-atoms-52 - row 54: a listed dependency that requires cx and only calls it', () => {
  it.each(named(CALLED))('%s, listed with [flex], is green and ships flex', async (_, form) => {
    const built = await run(ONLY_MENU, { '@acme/ui': form.files }, { keepFor: KEEP_FLEX })

    expect(built.error).toBeUndefined()
    expect(built.warnings).toEqual([])
    expect(atomLayerAtoms(built.css)).toEqual(atoms('flex'))
  })

  it.each(named(CALLED))('%s, listed with [], is green with no plugin message', async (_, form) => {
    const built = await run(ONLY_MENU, { '@acme/ui': form.files }, { keepFor: KEEP_NONE })

    expect(built.error).toBeUndefined()
    expect(built.warnings).toEqual([])
  })
})

describe('AC-used-atoms-52 - row 55: the same forms outside a listed package keep their line', () => {
  const forms = [...HANDED_OUT, ...CALLED]
  const others = [
    ['no keepFor entry', {}],
    ['a keepFor entry for another package', { keepFor: { '@other/ui': ['flex'] } }],
  ] as const
  const rows = forms.flatMap((form) =>
    others.map(([label, options]) => [form.name, label, options, form] as const),
  )

  it.each(rows)('%s in an unlisted dependency, %s', async (_, __, options, form) => {
    const built = await run(ONLY_MENU, { '@acme/ui': form.files }, options)
    const entry = Object.keys(form.files).find((file) => file.startsWith('index.'))

    expect(built.error, built.error).toContain(UNFOLLOWED)
    expect(built.error?.split('\n'), built.error).toContain(
      `node_modules/@acme/ui/${entry}: ${UNREAD}`,
    )
    expect(heldLineOf(built.error)).toBeUndefined()
  })

  it.each(rows)('%s in the application, %s', async (_, __, options, form) => {
    const [file, text] = form.app
    const code = `import './${file.slice('src/'.length)}'\n${ONLY_MENU}`
    const packages = {
      '@acme/ui': { 'package.json': manifest('./index.js', true), 'index.js': MENU_ESM },
    }
    const built = await run(code, packages, options, { [file]: text })

    expect(built.error, built.error).toContain(UNFOLLOWED)
    expect(heldLineOf(built.error)).toBeUndefined()
  })

  const lineRows = forms.map((form) => [form.name, form] as const)

  it.each(lineRows)('%s in the application prints the line naming the module', async (_, form) => {
    const [file, text] = form.app
    const code = `import './${file.slice('src/'.length)}'\n${ONLY_MENU}`
    const packages = {
      '@acme/ui': { 'package.json': manifest('./index.js', true), 'index.js': MENU_ESM },
    }
    const built = await run(code, packages, {}, { [file]: text })

    expect(built.error?.split('\n'), built.error).toContain(`${file}: ${UNREAD}`)
  })
})
