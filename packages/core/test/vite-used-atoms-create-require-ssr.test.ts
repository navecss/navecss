/**
 * AC-used-atoms-52 rows 56, 58 and 59 cover: R17 on Vite for a module outside a listed package that
 * takes Nave's `cx` through `createRequire()`, in a server environment built beside the client.
 * Vite leaves a module required that way out of the graph, so the take is read from the requiring
 * module's own parse and judged as a plain `require()` of the same specifier is: it fails the build
 * with the line that names the module, in either build order. A `.resolve()` is not a take, a
 * dependency the server leaves external keeps its warning, `atomic: 'all'` clears it, a
 * `createRequire` imported under another name is read as `createRequire` is, and one assigned to
 * another name is the one form pinned as not read.
 */
import { stripVTControlCharacters } from 'node:util'
import { parseAst } from 'vite'
import { describe, expect, it } from 'vitest'

import type { AstNode } from '../src/vite-ast.ts'
import type { ScratchApp } from './helpers/vite-app.ts'

import { createRequireSpecifiersIn } from '../src/vite-require-takes.ts'
import {
  addPackage,
  appFiles,
  atomLayerAtoms,
  buildEnvironments,
  makeUsedApp,
} from './helpers/used-atoms-app.ts'
import { IMPORT } from './helpers/used-atoms-rows.ts'

const CREATE_REQUIRE = "import { createRequire } from 'node:module'\n"
const TAKE = `${CREATE_REQUIRE}const { cx } = createRequire(import.meta.url)('@navecss/core/cx')\n`
const RENAMED_TAKE =
  "import { createRequire as load } from 'node:module'\nconst { cx } = load(import.meta.url)('@navecss/core/cx')\n"
const RENDER = "export const render = () => cx('block')\n"
const CLIENT = "import { Menu } from '@acme/ui'\nexport const A = Menu\n"
const ACME = { 'index.js': `${IMPORT}export const Menu = () => cx('flex')\n` }
const OTHER_SERVER = "import { Other } from '@other/ui'\nexport const render = () => Other()\n"
const OTHER = { 'index.js': `${TAKE}export const Other = () => cx('block')\n` }
const UNREAD_DEPENDENCY =
  '[plugin nave:collect] @other/ui depends on @navecss/core, but no environment of this build transforms it, so the atoms its cx() calls name are not read. Add it to ssr.noExternal in your Vite config so the build reads it, or list the atoms its calls can produce under its name in keepFor in navePlugin().'
const HEADER = 'cx through a specifier the build does not follow'
const ORDER_ERROR = 'The build read atoms after it wrote the CSS'
const ORDERS = [
  ['the client first', ['client', 'ssr']],
  ['the server first', ['ssr', 'client']],
] as const

interface Server {
  readonly client?: string
  readonly server: string
  readonly app?: Record<string, string>
  readonly other?: boolean
}

/**
 * The app: a client importing `Menu` from an unlisted `@acme/ui`, and a server entry.
 */
function serverApp(input: Server): ScratchApp {
  const app = makeUsedApp(
    appFiles(
      { 'src/App.ts': input.client ?? CLIENT, 'src/entry-server.ts': input.server, ...input.app },
      ['src/App.ts'],
    ),
    'copy',
  )
  addPackage(app, '@acme/ui', ACME)
  if (input.other === true) addPackage(app, '@other/ui', OTHER)
  return app
}

/**
 * Builds the client and the server of `input` in `order`, with `config` merged over the fixture's.
 */
async function build(
  input: Server,
  order: readonly ('client' | 'ssr')[],
  settings: { readonly atomic?: 'all'; readonly config?: Record<string, unknown> } = {},
): ReturnType<typeof buildEnvironments> {
  const app = serverApp(input)
  try {
    return await buildEnvironments(app, {
      order,
      ...(settings.config && { config: settings.config }),
      ...(settings.atomic && { options: { atomic: settings.atomic } }),
    })
  } finally {
    app.dispose()
  }
}

/**
 * What the plugin printed as warnings, without the colour Vite adds where the terminal shows it.
 */
function pluginWarnings(warnings: readonly string[]): string[] {
  return warnings
    .map((message) => stripVTControlCharacters(message))
    .filter((message) => message.includes('[plugin nave'))
}

const NO_EXTERNAL = { ssr: { noExternal: ['@other/ui'] } }

const TAKERS = [
  ['the server entry', { server: `${TAKE}${RENDER}` }, 'src/entry-server.ts', undefined],
  [
    'a module the server entry imports',
    {
      server: "import { render as r } from './render.ts'\nexport const render = r\n",
      app: { 'src/render.ts': `${TAKE}${RENDER}` },
    },
    'src/render.ts',
    undefined,
  ],
  [
    'the server entry, createRequire imported under another name',
    { server: `${RENAMED_TAKE}${RENDER}` },
    'src/entry-server.ts',
    undefined,
  ],
  [
    'a module the server entry imports, createRequire imported under another name',
    {
      server: "import { render as r } from './render.ts'\nexport const render = r\n",
      app: { 'src/render.ts': `${RENAMED_TAKE}${RENDER}` },
    },
    'src/render.ts',
    undefined,
  ],
  [
    'an unlisted dependency the server transforms',
    { server: OTHER_SERVER, other: true },
    'node_modules/@other/ui/index.js',
    NO_EXTERNAL,
  ],
] as const

const ROWS = TAKERS.flatMap(([name, input, label, config]) =>
  ORDERS.map(([order, sequence]) => [name, order, { input, label, config, sequence }] as const),
)

describe('AC-used-atoms-52 - row 56: a server module that takes cx through createRequire()', () => {
  it.each(ROWS)('%s, %s, fails naming the module', async (_, __, row) => {
    const { config, input, label, sequence } = row
    const built = await build(input, sequence, config ? { config } : {})

    expect(built.error, built.error).toContain(HEADER)
    expect(built.error).toContain(
      `${label}: imports cx through a specifier the build does not read.`,
    )
    expect(built.error).not.toContain(ORDER_ERROR)
  })
})

describe('AC-used-atoms-52 - row 58: the controls of rows 55 to 57', () => {
  const IMPORTING = { server: `${IMPORT}${RENDER}` }

  it('the server importing cx, the client first, keeps its order error', async () => {
    const built = await build(IMPORTING, ['client', 'ssr'])

    expect(built.error, built.error).toContain(ORDER_ERROR)
    expect(built.error).toContain('src/entry-server.ts: names block')
    expect(built.error).not.toContain(HEADER)
  })

  it('the server importing cx, the server first, is green and ships block', async () => {
    const built = await build(IMPORTING, ['ssr', 'client'])

    expect(built.error).toBeUndefined()
    expect(atomLayerAtoms(built.client.css)).toEqual(expect.arrayContaining(['block', 'flex']))
  })

  it.each(ORDERS)(
    'an unlisted dependency the server leaves external, %s, keeps its warning',
    async (_, order) => {
      const built = await build({ server: OTHER_SERVER, other: true }, order)

      expect(built.error).toBeUndefined()
      expect(pluginWarnings(built.warnings)).toEqual([UNREAD_DEPENDENCY])
    },
  )

  const RESOLVES = [
    [
      'createRequire().resolve()',
      `${CREATE_REQUIRE}export const where = createRequire(import.meta.url).resolve('@navecss/core/cx')\n`,
    ],
    ['require.resolve()', "export const where = require.resolve('@navecss/core/cx')\n"],
  ] as const
  const PLACES = RESOLVES.flatMap(([name, text]): (readonly [string, string, Server])[] => [
    [
      name,
      'in an application module',
      {
        client: `import './where.ts'\n${CLIENT}`,
        server: "export const render = () => ''\n",
        app: { 'src/where.ts': text },
      },
    ],
    [name, 'in the server entry', { server: text }],
  ])

  it.each(PLACES)('%s %s is not a take', async (_, __, input) => {
    const built = await build(input, ['ssr', 'client'])

    expect(built.error).toBeUndefined()
    expect(pluginWarnings(built.warnings)).toEqual([])
  })

  it.each(ORDERS)('the server entry under atomic: all, %s, is green', async (_, order) => {
    const built = await build({ server: `${TAKE}${RENDER}` }, order, { atomic: 'all' })

    expect(built.error).toBeUndefined()
    expect(atomLayerAtoms(built.client.css)).toEqual(expect.arrayContaining(['block', 'flex']))
  })
})

describe('AC-used-atoms-52 - row 59: createRequire assigned to another name is not read', () => {
  const ALIAS = `${CREATE_REQUIRE}const cr = createRequire\nconst { cx } = cr(import.meta.url)('@navecss/core/cx')\n${RENDER}`

  const PLACES = [
    ['in the server entry', { server: ALIAS }],
    [
      'in an application module',
      {
        client: `import './alias.ts'\n${CLIENT}`,
        server: "export const render = () => ''\n",
        app: { 'src/alias.ts': ALIAS },
      },
    ],
  ] as const

  it.each(PLACES)('%s, is green with block missing', async (_, input) => {
    const built = await build(input, ['ssr', 'client'])

    expect(built.error).toBeUndefined()
    expect(pluginWarnings(built.warnings)).toEqual([])
    expect(atomLayerAtoms(built.client.css)).toContain('flex')
    expect(atomLayerAtoms(built.client.css)).not.toContain('block')
  })
})

describe('AC-used-atoms-52 - row 56: a createRequire() result under a type assertion is read as a take', () => {
  const ASSERTED = [
    ['as NodeRequire', 'createRequire(import.meta.url) as NodeRequire'],
    ['satisfies NodeRequire', 'createRequire(import.meta.url) satisfies NodeRequire'],
    ['the non-null !', 'createRequire(import.meta.url)!'],
    ['parentheses around an assertion', '(createRequire(import.meta.url) as NodeRequire)!'],
  ] as const

  it.each(ASSERTED)('a result under %s is read', (_, init) => {
    const code = `${CREATE_REQUIRE}const r = ${init}\nconst { cx } = r('@navecss/core/cx')\n`
    const program = parseAst(code, { lang: 'ts' }) as unknown as AstNode

    expect(createRequireSpecifiersIn(program)).toEqual(['@navecss/core/cx'])
  })

  const CALLED = [
    [
      'a bound name as NodeRequire',
      'const r = createRequire(import.meta.url)',
      '(r as NodeRequire)',
    ],
    [
      'a bound name satisfies',
      'const r = createRequire(import.meta.url)',
      '(r satisfies NodeRequire)',
    ],
    ['a bound name with the non-null !', 'const r = createRequire(import.meta.url)', 'r!'],
    [
      'a bound name under nested parentheses',
      'const r = createRequire(import.meta.url)',
      '((r as NodeRequire))',
    ],
    ['a call as NodeRequire', '', '(createRequire(import.meta.url) as NodeRequire)'],
    ['a call satisfies', '', '(createRequire(import.meta.url) satisfies NodeRequire)'],
    ['a call with the non-null !', '', 'createRequire(import.meta.url)!'],
  ] as const

  it.each(CALLED)('%s, asserted where it is called, is read', (_, binding, callee) => {
    const code = `${CREATE_REQUIRE}${binding}\nconst { cx } = ${callee}('@navecss/core/cx')\n`
    const program = parseAst(code, { lang: 'ts' }) as unknown as AstNode

    expect(createRequireSpecifiersIn(program)).toEqual(['@navecss/core/cx'])
  })
})
