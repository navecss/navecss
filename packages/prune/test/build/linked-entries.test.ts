/**
 * An entry file that is a symbolic link to a file, on real builds and dev servers: the build ships
 * the atoms of everything Next.js bundles for it, from the real file's folder and from the link's,
 * and an edit to the file, to a module beside it or to the link itself reaches the next build and a
 * running `next dev`.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import type { NextApp, Run } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { rendering, unreadable } from '../helpers/linked-entries.ts'
import { dateFiles, dateTargets } from '../helpers/moved-links.ts'
import { createNextApp, SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { noteNextCrash, RETRY_ON_NEXT_CRASH } from '../helpers/next-crash.ts'
import { link, linkAll } from '../helpers/symlinks.ts'
import { until } from '../helpers/until.ts'

const TIMEOUT = 900_000

const apps: NextApp[] = []
afterEach(async () => {
  for (const app of apps) await app.remove()
  apps.length = 0
})

const CELLS = cells().map((cell) => [cell.name, cell] as const)
const WEBPACK_CELLS = CELLS.filter(([, cell]) => cell.bundler === 'webpack')

/**
 * A `next.config.mjs` that wraps `inner` with `withNave()` and `options`.
 */
function configOf(options = '{}', inner = '{}'): string {
  return `import { withNave } from '@navecss/prune'\n\nexport default withNave(${inner}, ${options})\n`
}

/**
 * webpack told to leave a symbolic link as it is, so an import resolves from the link's folder.
 */
const LINKS_KEPT = configOf(
  '{}',
  '{ webpack: (config) => { config.resolve.symlinks = false; return config } }',
)

/**
 * An app on the cell with `files` and `links`, removed after the test.
 */
async function linkedApp(
  cell: Cell,
  files: Record<string, string>,
  links: Readonly<Record<string, string>>,
  config = configOf(),
): Promise<NextApp> {
  const app = createNextApp(config, { nextRoot: await nextRootOf(cell) })
  apps.push(app)
  app.write(files)
  linkAll(app.dir, links)
  return app
}

/**
 * Builds the app on the cell's bundler and notes Next.js 16.2.0's crash if the build printed it.
 */
async function build(app: NextApp, cell: Cell): Promise<Run> {
  const run = await app.next(['build', ...cell.flags])
  noteNextCrash(run.output)
  return run
}

const ATOMS = [
  'absolute',
  'block',
  'gap',
  'grid',
  'hidden',
  'itemsEnd',
  'itemsStart',
  'relative',
] as const

/**
 * Which of `ATOMS` the build's CSS has a rule for. An atom's class is its name in kebab case.
 */
function shipped(app: NextApp): string[] {
  const css = app.builtCss()
  return ATOMS.filter((atom) => {
    const name = atom.replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`)
    return new RegExp(String.raw`\.nave-${name}(?![\w-])`, 'u').test(css)
  })
}

/**
 * The HTML the build wrote for the page at `/linked`.
 */
const builtPage = (app: NextApp): string =>
  readFileSync(path.join(app.dir, '.next/server/app/linked.html'), 'utf8')

/**
 * A module that renders one atom and shows the part beside it.
 */
function showingPart(atom: string, ...imports: readonly string[]): string {
  return rendering(atom, "import Part from './part'", ...imports).replace(' />', '><Part /></div>')
}

const DEP = {
  'node_modules/dep/index.js':
    "import { cx } from '@navecss/core/cx'\n\nexport const look = cx('relative')\n",
  'node_modules/dep/package.json': JSON.stringify({
    dependencies: { '@navecss/core': '*' },
    main: 'index.js',
    name: 'dep',
    type: 'module',
    version: '1.0.0',
  }),
}

const PAGE = 'app/linked/page.jsx'
const TARGET = 'shared/linked.jsx'
const OTHER_TARGET = 'shared/other.jsx'

/**
 * Waits until the running server's page at `/linked` holds the atom's class and links its rule.
 */
function untilServed(
  server: Awaited<ReturnType<NextApp['dev']>>,
  atom: string,
  nudge?: () => void,
): Promise<void> {
  const isServed = async (): Promise<boolean> => {
    const { text } = await server.get('/linked')
    const css = await server.css('/linked')
    return text.includes(`nave-${atom}`) && css.includes(`.nave-${atom}`)
  }
  return until(isServed, `/linked with the class and the rule of ${atom}`, {
    explain: async () => {
      const { status, text } = await server.get('/linked')
      const classes = Array.from(text.matchAll(/class="([^"]*)"/gu), ([, name]) => name)
      return `status ${status}, classes ${classes.join(' ')}\n${server.output().slice(-2000)}`
    },
    ...(nudge !== undefined && { nudge }),
  })
}

/**
 * The edits to a linked page: each names another atom, and a second write makes the same edit.
 */
const EDITS: readonly {
  readonly atom: string
  readonly edit: (app: NextApp) => void
  /**
   * Whether the edit points the link at another file. `next dev --webpack` does not notice that by
   * itself, with or without this package, so there the server is started again.
   */
  readonly isMove?: boolean
  readonly what: string
}[] = [
  {
    atom: 'block',
    edit: (app) => app.write({ [TARGET]: showingPart('block') }),
    what: 'the file it leads to',
  },
  {
    atom: 'hidden',
    edit: (app) => app.write({ 'shared/part.jsx': rendering('hidden') }),
    what: 'the module beside that file',
  },
  {
    atom: 'relative',
    edit: (app) => link(app.dir, PAGE, OTHER_TARGET),
    isMove: true,
    what: 'the link, moved to another file',
  },
  {
    atom: 'block',
    edit: (app) => link(app.dir, PAGE, TARGET),
    isMove: true,
    what: 'the link, moved back',
  },
]

/**
 * An app with a linked page to edit. On webpack its files have one modification date: a link moved
 * to a file with another date is noticed by webpack itself.
 */
async function editable(cell: Cell): Promise<NextApp> {
  const app = await linkedApp(
    cell,
    {
      [OTHER_TARGET]: rendering('relative'),
      'shared/part.jsx': rendering('gap'),
      [TARGET]: showingPart('grid'),
    },
    { [PAGE]: TARGET },
  )
  if (cell.bundler === 'webpack') dateFiles(app)
  return app
}

/**
 * Makes one of `EDITS`. On webpack, before a move, both files get the one date again.
 */
function makeEdit(
  app: NextApp,
  cell: Cell,
  { edit, isMove = false }: (typeof EDITS)[number],
): void {
  if (isMove && cell.bundler === 'webpack') dateTargets(app, [TARGET, OTHER_TARGET])
  edit(app)
}

describe.skipIf(SKIP_REASON !== undefined)(
  `an entry file that is a symbolic link to a file${SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`}`,
  () => {
    describe.each(CELLS)('%s', { retry: RETRY_ON_NEXT_CRASH }, (_name, cell) => {
      it(
        'AC-layer-order-default-32, AC-layer-order-default-34: the atoms of what it imports beside the real file ship, and those beside the link',
        async () => {
          const app = await linkedApp(
            cell,
            {
              ...DEP,
              'app/both/part.jsx': rendering('itemsStart'),
              'lib/alias.jsx': rendering('block'),
              'shared/both.jsx': showingPart('hidden'),
              'shared/part.jsx': rendering('gap'),
              'shared/s.css': '.s {\n  color: red;\n}\n',
              [TARGET]: showingPart(
                'grid',
                "import './s.css'",
                "import '@/lib/alias'",
                "import 'dep'",
              ),
              'other/part.jsx': rendering('absolute'),
              'other/legacy.jsx': showingPart('itemsEnd'),
            },
            {
              'app/both/page.jsx': 'shared/both.jsx',
              [PAGE]: TARGET,
              // Next.js does not build a linked file of `pages/` with Turbopack.
              ...(cell.bundler === 'webpack' && { 'pages/legacy.jsx': 'other/legacy.jsx' }),
            },
          )
          const run = await build(app, cell)

          expect(run.code, run.output).toBe(0)
          expect(shipped(app)).toEqual(
            ATOMS.filter(
              (atom) => cell.bundler === 'webpack' || !['absolute', 'itemsEnd'].includes(atom),
            ),
          )
        },
        TIMEOUT,
      )

      it(
        'AC-layer-order-default-32: row e: the atom of a page linked to a file with no extension ships',
        async () => {
          const view = [
            "import { cx } from '@navecss/core/cx'",
            "import { createElement } from 'react'",
            '',
            "export default () => createElement('div', { className: cx('grid') }, 'x')",
            '',
          ].join('\n')
          const app = await linkedApp(
            cell,
            { 'shared/view': view },
            { 'app/linked/page.js': 'shared/view' },
          )
          const run = await build(app, cell)

          expect(run.code, run.output).toBe(0)
          expect(shipped(app)).toEqual(['grid'])
        },
        TIMEOUT,
      )

      it(
        'AC-layer-order-default-34: a file in a package is that package’s code: its problem comes with its keepFor line, and keepFor stands in for it',
        async () => {
          const files = {
            'node_modules/acme/package.json': JSON.stringify({
              dependencies: { '@navecss/core': '*' },
              name: 'acme',
              type: 'module',
              version: '1.0.0',
            }),
            'node_modules/acme/page.js': [
              "import { createElement } from 'react'",
              unreadable("import { size } from './part.js'").replace(
                'export default look',
                "export default () => createElement('p', { className: look(size) })",
              ),
            ].join('\n'),
            'node_modules/acme/part.js': "export const size = 'grid'\n",
          }
          const app = await linkedApp(cell, files, {
            'app/linked/page.js': 'node_modules/acme/page.js',
          })
          const refused = await build(app, cell)

          expect(refused.code, refused.output).not.toBe(0)
          expect(refused.output).toContain('node_modules/acme/page.js')
          expect(refused.output).toContain("keepFor: { 'acme': ['<atom>'] }")
          expect(refused.output).not.toContain('cannot resolve')

          app.write({ 'next.config.mjs': configOf("{ keepFor: { acme: ['grid'] } }") })
          const listed = await build(app, cell)

          expect(listed.code, listed.output).toBe(0)
          expect(shipped(app)).toEqual(['grid'])
        },
        TIMEOUT,
      )

      it(
        'AC-layer-order-default-35: an edit to the file, beside it or to the link ships on the next warm build',
        async () => {
          const app = await editable(cell)
          const cold = await build(app, cell)
          expect(cold.code, cold.output).toBe(0)
          expect(shipped(app)).toEqual(['gap', 'grid'])

          for (const step of EDITS) {
            const { atom, what } = step
            makeEdit(app, cell, step)
            const warm = await build(app, cell)

            expect(warm.code, `${what}\n${warm.output}`).toBe(0)
            expect(shipped(app), what).toContain(atom)
            expect(builtPage(app), what).toContain(`nave-${atom}`)
          }
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-default-35: next dev serves the same edits${cell.bundler === 'webpack' ? ', once started again after the link is moved, which Next.js does not notice with webpack' : ' with no restart'}`,
        async () => {
          expect.hasAssertions()
          const app = await editable(cell)
          let server = await app.dev(cell.flags)
          await untilServed(server, 'grid')

          for (const step of EDITS) {
            const { atom, edit, isMove = false } = step
            makeEdit(app, cell, step)
            if (isMove && cell.bundler === 'webpack') {
              await server.stop()
              server = await app.dev(cell.flags)
            }
            await untilServed(server, atom, () => edit(app))
          }

          expect(await server.css('/linked')).not.toContain('.nave-relative')
        },
        TIMEOUT,
      )
    })

    describe.each(WEBPACK_CELLS)(
      '%s, resolve.symlinks: false',
      { retry: RETRY_ON_NEXT_CRASH },
      (_name, cell) => {
        it(
          'AC-layer-order-default-33: the atoms of each part webpack bundles from beside a link ship',
          async () => {
            const app = await linkedApp(
              cell,
              {
                'app/one/part.jsx': rendering('gap'),
                'app/two/part.jsx': rendering('block'),
                'app/only/part.jsx': rendering('hidden'),
                'app/shadowed/part.jsx': rendering('relative'),
                'shared/only.jsx': showingPart('grid'),
                'shared/twice.jsx': showingPart('grid'),
                'other/part.jsx': rendering('absolute'),
                'other/shadowed.jsx': showingPart('grid'),
              },
              {
                'app/one/page.jsx': 'shared/twice.jsx',
                'app/two/page.jsx': 'shared/twice.jsx',
                'app/only/page.jsx': 'shared/only.jsx',
                'app/shadowed/page.jsx': 'other/shadowed.jsx',
              },
              LINKS_KEPT,
            )
            const run = await build(app, cell)

            expect(run.code, run.output).toBe(0)
            expect(shipped(app)).toEqual(
              expect.arrayContaining(['block', 'gap', 'grid', 'hidden', 'relative']),
            )
          },
          TIMEOUT,
        )
      },
    )
  },
)
