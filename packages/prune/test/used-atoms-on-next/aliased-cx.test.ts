/**
 * AC-nextjs-used-atoms-17 for AC-used-atoms-52 rows 64 and 65, on the plugin run over core's own
 * `atomic.css`: a listed package that takes Nave's `cx` through a subpath import of its own
 * (`#cx`) by a static import or an `export ... from`. Handed out, the take is held whatever the
 * application imports, and `keepFor` never clears it; only called, it is the package's own call.
 * A `#cx` that names the package's own function is not Nave's `cx`, and the literal specifier keeps
 * its own problem.
 */
import { describe, expect, it } from 'vitest'

import type { NaveOptions } from '../../src/options.ts'
import type { Read } from '../helpers/used-atoms-fixture.ts'

import { registerIsolation } from '../helpers/plugin-fixtures.ts'
import { dependency, useUsedAtoms } from '../helpers/used-atoms-fixture.ts'
import { IMPORT } from '../helpers/used-atoms-rows.ts'

registerIsolation()
const { read } = useUsedAtoms()

const LISTS = [
  ["['flex']", { '@acme/ui': ['flex'] }],
  ['[]', { '@acme/ui': [] }],
] as const
const TAKES_CN = "import { Menu, cn } from '@acme/ui'\nexport const A = [Menu, cn('block')]\n"
const TAKES_CX = "import { Menu, cx } from '@acme/ui'\nexport const A = [Menu, cx('block')]\n"
const ONLY_MENU = "import { Menu } from '@acme/ui'\nexport const A = [Menu]\n"

/**
 * The subpath import that names Nave's `cx` file as `#cx`.
 */
const CX_IMPORT = { '#cx': '@navecss/core/cx' }

/**
 * `@acme/ui` with `text` in its entry beside `Menu`, under the subpath imports `imports`.
 */
function acme(
  text: string,
  imports: Record<string, string> = CX_IMPORT,
  files: Record<string, string> = {},
): Record<string, string> {
  return dependency(
    '@acme/ui',
    {
      'index.js': `${text}export { Menu } from './menu.js'\n`,
      'menu.js': `${IMPORT}export const Menu = () => cx('flex')\n`,
      ...files,
    },
    { imports },
  )
}

/**
 * Reads `components/App.ts` holding `code` over `@acme/ui`'s `files`, listed with `keepFor`.
 */
function run(
  code: string,
  files: Record<string, string>,
  keepFor: NonNullable<NaveOptions['keepFor']>,
): Promise<Read> {
  return read({
    modules: { 'components/App.ts': code },
    packages: { '@acme/ui': files },
    importsPackages: false,
    options: { keepFor },
  })
}

const HANDED_OUT = [
  ["export { cx } from '#cx'", acme("export { cx } from '#cx'\n"), TAKES_CX],
  ["export { cx as cn } from '#cx'", acme("export { cx as cn } from '#cx'\n"), TAKES_CN],
  ["export * from '#cx'", acme("export * from '#cx'\n"), TAKES_CX],
  [
    "export * as n from '#cx'",
    acme("export * as n from '#cx'\n"),
    "import { Menu, n } from '@acme/ui'\nexport const A = [Menu, n.cx('block')]\n",
  ],
  [
    "import { cx } from '#cx', then export const cn = cx",
    acme("import { cx } from '#cx'\nexport const cn = cx\n"),
    TAKES_CN,
  ],
  [
    "import * as m from '#cx', then export const cn = m.cx",
    acme("import * as m from '#cx'\nexport const cn = m.cx\n"),
    TAKES_CN,
  ],
  [
    "export { cx as cn } from '#n/cx' under a pattern",
    acme("export { cx as cn } from '#n/cx'\n", { '#n/*': '@navecss/core/*' }),
    TAKES_CN,
  ],
] as const

describe('AC-nextjs-used-atoms-17: AC-used-atoms-52 row 64, a static take of cx through the package’s own specifier', () => {
  const rows = HANDED_OUT.flatMap(([name, files, app]) =>
    LISTS.flatMap(([list, keepFor]) =>
      (
        [
          ['takes the name', app],
          ['takes only Menu', ONLY_MENU],
        ] as const
      ).map(([taking, code]) => [name, list, taking, { code, files, keepFor }] as const),
    ),
  )

  it.each(rows)('%s, listed with %s, the app %s, is held', async (_, __, ___, row) => {
    const outcome = await run(row.code, row.files, row.keepFor)
    const line = outcome.remedies.find((one) => one.startsWith('@acme/ui'))

    expect(outcome.first).toMatch(/^1 problem in 1 file: /u)
    expect(outcome.problems[0]).toMatch(/^node_modules\/@acme\/ui\/index\.js:/u)
    expect(line).toContain('the keepFor entry does not stand in for that')
    expect(line).toContain('whatever your code takes from @acme/ui')
    expect(outcome.text).not.toContain('keepFor: {')
    expect(outcome.text).not.toContain('cxModules: [')
    expect(outcome.text).not.toContain("atomic: 'all'")
  })
})

const NAMESPACE_USES = [
  ['passed to a function', 'const wrap = (x) => x\nexport const u = wrap(m)\n'],
  ['its cx member exported', 'export const cn = m.cx\n'],
  ['its cx member bound', 'export const cn = m.cx.bind(null)\n'],
  ['a member by a computed key called', "export const f = (k) => m[k]('flex')\n"],
] as const

describe('AC-nextjs-used-atoms-17: AC-used-atoms-52 row 65, the controls of row 64', () => {
  const CALLS_ONLY = [
    [
      "import { cx } from '#cx', only called",
      acme("import { cx } from '#cx'\nexport const Pill = (v) => cx('flex', v)\n"),
    ],
    [
      "import * as m from '#cx', only called through m.cx",
      acme("import * as m from '#cx'\nexport const Pill = (v) => m.cx('flex', v)\n"),
    ],
    ["export {} from '#cx', which forwards no name", acme("export {} from '#cx'\n")],
  ] as const
  const rows = CALLS_ONLY.flatMap(([name, files]) =>
    LISTS.map(([list, keepFor]) => [name, list, { files, keepFor }] as const),
  )

  it.each(rows)('%s, listed with %s, is green', async (_, __, row) => {
    const outcome = await run(ONLY_MENU, row.files, row.keepFor)

    expect(outcome.report).toBeUndefined()
    expect(outcome.atoms).toEqual(['flex'])
  })

  it.each(LISTS)(
    "the literal export { cx as cn } from '@navecss/core/cx', listed with %s, keeps its cxModules problem",
    async (_, keepFor) => {
      const outcome = await run(
        TAKES_CN,
        acme("export { cx as cn } from '@navecss/core/cx'\n"),
        keepFor,
      )

      expect(outcome.text).toContain(
        'a re-export of cx, which the build follows only from a module listed in cxModules',
      )
      expect(outcome.text).not.toContain('the keepFor entry does not stand in for that')
    },
  )

  it.each(NAMESPACE_USES)(
    "import * as m from '#cx', %s, is held when the app takes only Menu",
    async (_, use) => {
      const outcome = await run(ONLY_MENU, acme(`import * as m from '#cx'\n${use}`), {
        '@acme/ui': ['flex'],
      })

      expect(outcome.first).toMatch(/^1 problem in 1 file: /u)
      expect(outcome.text).toContain('the keepFor entry does not stand in for that')
    },
  )

  it.each(LISTS)(
    "a '#cx' that names the package's own join function, listed with %s, is green",
    async (_, keepFor) => {
      const files = acme(
        "export { cx as cn } from '#cx'\n",
        { '#cx': './join.js' },
        {
          'join.js': "export const cx = (...a) => a.join(' ')\n",
        },
      )
      const outcome = await run(TAKES_CN, files, keepFor)

      expect(outcome.report).toBeUndefined()
      expect(outcome.atoms).toEqual(['flex'])
    },
  )
})
