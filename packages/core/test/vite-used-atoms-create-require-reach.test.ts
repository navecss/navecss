/**
 * AC-used-atoms-52 rows 57, 61 and 62 cover: R17 and R5 on Vite for a `createRequire()` take that
 * names a file in a place the build resolves differently from Node, and the packages that count as
 * using Nave. A `#` or relative specifier names the file Node's `require()` loads from the
 * requiring module, under the `require` conditions, and Vite's resolver only where Node resolves
 * none; a file is JavaScript unless it ends in `.json` or `.node`; a package uses Nave when
 * `keepFor` lists it, when it declares `@navecss/core`, or when it declares a package that does,
 * each found from the declaring package's own directory; a package of the `@navecss/` scope is
 * Nave's own; and a file outside `node_modules` is judged by its nearest `package.json`, the
 * build's own root package always using Nave. A take that resolves under neither Node's rules nor
 * Vite's is not judged, and a package whose `exports` has only a `require` entry is never a crash.
 */
import { describe, expect, it } from 'vitest'

import {
  ACME,
  acmeWith,
  CN,
  CREATE_REQUIRE,
  declaring,
  JOIN,
  MENU_IMPORT,
  onlyTakeLineOf,
  REMEDY,
  takingApp,
} from './helpers/create-require-rows.ts'
import { atomLayerAtoms, atoms } from './helpers/used-atoms-app.ts'
import { KEEP_FLEX, run, runScenario } from './helpers/used-atoms-keepfor.ts'
import { IMPORT } from './helpers/used-atoms-rows.ts'

const APP_ONLY = ['src/App.ts']
const FROM_CJS = "exports.cn = require('@navecss/core/cx').cx\n"
const REQUIRE_ONLY = {
  ...ACME,
  'package.json': JSON.stringify({
    name: '@acme/ui',
    version: '1.0.0',
    type: 'module',
    main: './index.js',
    exports: { '.': './index.js', './cn': { require: './cn.cjs' } },
    dependencies: { '@navecss/core': '*' },
  }),
  'cn.cjs': FROM_CJS,
}

/**
 * The application's `package.json`, holding the subpath imports `imports` and `fields`.
 */
function applicationManifest(
  imports: Record<string, unknown>,
  fields: Record<string, unknown> = {},
): Record<string, string> {
  return {
    'package.json': JSON.stringify({ private: true, type: 'module', imports, ...fields }),
  }
}

/**
 * A package that declares no core and nothing that does, its `cn.js` a plain join.
 */
function plainLib(name: string): Record<string, string> {
  return declaring(name, './cn.js', { 'cn.js': JOIN }, {})
}

/**
 * A package that declares only `dependencies`, its `cn.js` re-exporting `cn` from `from`.
 */
function forwarding(
  name: string,
  dependencies: Record<string, string>,
  from: string,
): Record<string, string> {
  return declaring(
    name,
    './index.js',
    {
      'index.js': "export const F = 'f'\n",
      'cn.js': `export { cn } from '${from}'\n`,
      'util.js': 'export const pad = (s) => s\n',
    },
    { dependencies },
  )
}

describe('AC-used-atoms-52 - row 57: a take whose file Node resolves from the requiring module', () => {
  const SUBPATH_CELLS = [
    [
      'C1, a conditional #ui, import to a local file and default to the listed package',
      { import: './src/local.js', default: '@acme/ui/cn.js' },
      { 'src/local.js': JOIN },
      { '@acme/ui': ACME },
    ],
    [
      'C1b, a conditional #ui, import to a package that declares no core and default to the listed one',
      { import: 'plain-lib/cn.js', default: '@acme/ui/cn.js' },
      {},
      { '@acme/ui': ACME, 'plain-lib': plainLib('plain-lib') },
    ],
  ] as const

  it.each(SUBPATH_CELLS)('%s, fails naming the take', async (_, conditions, files, packages) => {
    const built = await runScenario({
      app: { ...applicationManifest({ '#ui': conditions }), ...files },
      code: takingApp('#ui'),
      imports: APP_ONLY,
      options: { keepFor: KEEP_FLEX },
      packages,
    })

    expect(onlyTakeLineOf(built.error, 'src/App.ts', '#ui')).toContain(REMEDY)
  })

  it('C4, a file of a listed package with an extension of its own, fails naming the take', async () => {
    const built = await run(
      takingApp('@acme/ui/cn.es6'),
      { '@acme/ui': { ...ACME, 'cn.es6': FROM_CJS } },
      { keepFor: KEEP_FLEX },
    )

    expect(onlyTakeLineOf(built.error, 'src/App.ts', '@acme/ui/cn.es6')).toContain(REMEDY)
  })

  it('an extensionless file of a listed package fails naming the take', async () => {
    const built = await run(
      takingApp('@acme/ui/lib/cn'),
      { '@acme/ui': acmeWith({}, { 'lib/cn': FROM_CJS }) },
      { keepFor: KEEP_FLEX },
    )

    expect(onlyTakeLineOf(built.error, 'src/App.ts', '@acme/ui/lib/cn')).toContain(REMEDY)
  })

  it('R1b, a subpath exported under require only, fails naming the take, and atomic: all builds it', async () => {
    const taken = takingApp('@acme/ui/cn')
    const built = await run(taken, { '@acme/ui': REQUIRE_ONLY }, { keepFor: KEEP_FLEX })
    const shipped = await run(
      taken,
      { '@acme/ui': REQUIRE_ONLY },
      { keepFor: KEEP_FLEX, atomic: 'all' },
    )

    expect(onlyTakeLineOf(built.error, 'src/App.ts', '@acme/ui/cn')).toContain(REMEDY)
    expect(shipped.error).toBeUndefined()
    expect(atomLayerAtoms(shipped.css)).toEqual(expect.arrayContaining(['block', 'flex']))
  })

  it('R1b followed by its first remedy, an import of that subpath, fails Vite’s own resolution', async () => {
    const imported = `${MENU_IMPORT}import { cn } from '@acme/ui/cn'\nexport const A = [Menu, cn('block')]\n`
    const built = await run(imported, { '@acme/ui': REQUIRE_ONLY }, { keepFor: KEEP_FLEX })

    expect(built.error).toContain('is not exported under the conditions')
  })
})

describe('AC-used-atoms-52 - row 61: a package that depends on a package that uses Nave', () => {
  const FORWARDER = { '@fwd/ui': forwarding('@fwd/ui', { '@acme/ui': '*' }, '@acme/ui/cn.js') }
  const TWO_HOPS = {
    ...FORWARDER,
    '@fwd2/ui': forwarding('@fwd2/ui', { '@fwd/ui': '*' }, '@fwd/ui/cn.js'),
  }
  const CELLS = [
    ["(c) C2, '@fwd/ui/cn.js', beside a keepFor entry for @acme/ui", '@fwd/ui/cn.js', FORWARDER],
    ["(c) '@fwd/ui/cn.js', with no keepFor entry", '@fwd/ui/cn.js', FORWARDER, {}],
    ["(c) two hops, '@fwd2/ui/cn.js'", '@fwd2/ui/cn.js', TWO_HOPS, {}],
    ["(d) the cost, '@fwd/ui/util.js', which hands nothing on", '@fwd/ui/util.js', FORWARDER],
  ] as const

  it.each(CELLS)(
    '%s, fails naming the take',
    async (_, specifier, packages, keepFor = KEEP_FLEX) => {
      const built = await run(takingApp(specifier), { '@acme/ui': ACME, ...packages }, { keepFor })

      expect(onlyTakeLineOf(built.error, 'src/App.ts', specifier)).toContain(REMEDY)
      expect(built.error).not.toMatch(/'@fwd2?\/ui'/u)
    },
  )
})

describe('AC-used-atoms-52 - row 61: a file outside node_modules, judged by its nearest package.json', () => {
  const HELPER = { 'src/helper.js': `${IMPORT}export const cn = () => cx('block')\n` }
  const IMPORTS = { '#helper': './src/helper.js' }

  it.each([
    [
      '(e) C3, the application’s #helper, its package.json declaring core',
      { dependencies: { '@navecss/core': '*' } },
    ],
    ['(e) C3, the application’s #helper, its package.json declaring core in no field', {}],
  ] as const)('%s, fails naming the take', async (_, fields) => {
    const built = await runScenario({
      app: { ...applicationManifest(IMPORTS, fields), ...HELPER },
      code: `${MENU_IMPORT}${CREATE_REQUIRE}const { cn } = createRequire(import.meta.url)('#helper')\nexport const A = [Menu, cn()]\n`,
      imports: APP_ONLY,
      options: { keepFor: KEEP_FLEX },
      packages: { '@acme/ui': ACME },
    })

    expect(onlyTakeLineOf(built.error, 'src/App.ts', '#helper')).toContain(REMEDY)
  })

  it('(e) C7, a listed package laid out at packages/ui, fails naming the take', async () => {
    const built = await runScenario({
      app: {
        'packages/ui/package.json': JSON.stringify({
          name: '@acme/ui',
          version: '1.0.0',
          type: 'module',
          dependencies: { '@navecss/core': '*' },
        }),
        'packages/ui/cn.js': CN,
      },
      code: takingApp('../packages/ui/cn.js'),
      imports: APP_ONLY,
      options: { keepFor: KEEP_FLEX },
      packages: { '@acme/ui': ACME },
    })

    expect(onlyTakeLineOf(built.error, 'src/App.ts', '../packages/ui/cn.js')).toContain(REMEDY)
  })

  it('(e) the cost, a plain file of the application taken by a relative specifier, fails naming the take', async () => {
    const built = await runScenario({
      app: { 'src/util.js': 'export const pad = (s) => s\n' },
      code: takingApp('./util.js'),
      imports: APP_ONLY,
      options: { keepFor: KEEP_FLEX },
      packages: { '@acme/ui': ACME },
    })

    expect(onlyTakeLineOf(built.error, 'src/App.ts', './util.js')).toContain(REMEDY)
  })
})

/**
 * `src/App.ts` beside `Menu`, holding a `createRequire()` take of `specifier` that it keeps.
 */
function keepingTake(specifier: string): string {
  return `${MENU_IMPORT}${CREATE_REQUIRE}export const T = createRequire(import.meta.url)('${specifier}')\nexport const A = [Menu]\n`
}

/**
 * What a build that is green says: no error, no warning, the atoms its layer holds.
 */
function outcomeOf(built: Awaited<ReturnType<typeof run>>): {
  readonly atoms: string[]
  readonly error: string | undefined
  readonly warnings: readonly string[] | undefined
} {
  return { atoms: atomLayerAtoms(built.css), error: built.error, warnings: built.warnings }
}

const GREEN_FLEX = { atoms: atoms('flex'), error: undefined, warnings: [] }

describe('AC-used-atoms-52 - row 62: the controls of the take rules', () => {
  const PACKAGES = {
    '@acme/ui': { ...ACME, 'addon.node': '' },
    'legacy-req': {
      'package.json': JSON.stringify({
        name: 'legacy-req',
        version: '1.0.0',
        exports: { '.': { require: './index.cjs' } },
      }),
      'index.cjs': 'exports.pad = (s) => s\n',
    },
    '@navecss/eslint-plugin': declaring(
      '@navecss/eslint-plugin',
      './index.js',
      { 'index.js': "export const meta = { name: 'nave' }\n" },
      { peerDependencies: { '@navecss/core': '>=0.1.0 <1.0.0' } },
    ),
    '@tool/lint': declaring(
      '@tool/lint',
      './index.js',
      { 'index.js': "export const L = 'l'\n" },
      { dependencies: { '@navecss/eslint-plugin': '*' } },
    ),
    'cycle-a': declaring(
      'cycle-a',
      './index.js',
      { 'index.js': 'exports.a = 1\n' },
      {
        dependencies: { 'cycle-b': '*' },
      },
    ),
    'cycle-b': declaring(
      'cycle-b',
      './index.js',
      { 'index.js': 'exports.b = 1\n' },
      {
        dependencies: { 'cycle-a': '*' },
      },
    ),
    'plain-lib': plainLib('plain-lib'),
  }

  it.each([
    ['N1, @navecss/eslint-plugin, which peers on core', '@navecss/eslint-plugin'],
    [
      'a package that declares only @navecss/eslint-plugin, the scope stopping the walk',
      '@tool/lint',
    ],
    ['R3, legacy-req, whose exports has a require entry only and declares no core', 'legacy-req'],
    ['two packages declaring each other and neither declaring core, one taken', 'cycle-a'],
    [
      "a .node file, which Node does not load as JavaScript, '@acme/ui/addon.node'",
      '@acme/ui/addon.node',
    ],
    [
      'an uninstalled missing-pkg, which resolves under no rules and is never a crash',
      'missing-pkg',
    ],
  ] as const)('%s, is green with no plugin message', async (_, specifier) => {
    const built = await run(keepingTake(specifier), PACKAGES, { keepFor: KEEP_FLEX })

    expect(outcomeOf(built)).toEqual(GREEN_FLEX)
  })

  it('R4, legacy-req alone, with no keepFor and no Menu, is green and never a crash', async () => {
    const code = `${CREATE_REQUIRE}const { pad } = createRequire(import.meta.url)('legacy-req')\nexport const A = [pad('x')]\n`
    const built = await run(code, { 'legacy-req': PACKAGES['legacy-req'] }, {})

    expect(built.error).toBeUndefined()
    expect(built.warnings).toEqual([])
  })

  it('packages/plain, outside node_modules and declaring no core, taken by a relative specifier, is green', async () => {
    const built = await runScenario({
      app: {
        'packages/plain/package.json': JSON.stringify({ name: 'plain', version: '1.0.0' }),
        'packages/plain/x.js': 'export const x = 1\n',
      },
      code: keepingTake('../packages/plain/x.js'),
      imports: APP_ONLY,
      options: { keepFor: KEEP_FLEX },
      packages: { '@acme/ui': ACME },
    })

    expect(outcomeOf(built)).toEqual(GREEN_FLEX)
  })

  it('the converse of C1b, import to the listed package and default to a plain one, is green: Node loads the plain one', async () => {
    const built = await runScenario({
      app: applicationManifest({ '#ui': { import: '@acme/ui/cn.js', default: 'plain-lib/cn.js' } }),
      code: keepingTake('#ui'),
      imports: APP_ONLY,
      options: { keepFor: KEEP_FLEX },
      packages: { '@acme/ui': ACME, 'plain-lib': plainLib('plain-lib') },
    })

    expect(outcomeOf(built)).toEqual(GREEN_FLEX)
  })
})
