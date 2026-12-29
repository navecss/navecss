/**
 * The layer order check on real Turbopack builds of an app where another entry shares the page's
 * file through a link: of the entries that share it, those Next.js shows with the page are judged
 * and named, as they are when each is a real file.
 */
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { Cell } from '../helpers/next-cells.ts'
import type { AppFiles } from '../helpers/symlinks.ts'

import {
  invertedRoutes,
  LAYERS_FIRST,
  listedIn,
  naveImports,
  pageIn,
  sheetImport,
  withGuarded,
} from '../helpers/layer-order-placed-apps.ts'
import { both } from '../helpers/layer-order-strict-next.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells } from '../helpers/next-cells.ts'
import { RETRY_ON_NEXT_CRASH } from '../helpers/next-crash.ts'

const TIMEOUT = 900_000
const suffix = SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`

const PHOTO = 'app/photo'
const M = 'app/@modal'
const PAGE = `${PHOTO}/page.jsx`
const NOTHING = 'export default function Default() {\n  return null\n}\n'

/**
 * A page in `directory` that registers `overrides` and `components.consumer` ahead of Nave's layers.
 */
const invertedPage = (directory: string): string =>
  pageIn(directory, [sheetImport(directory, 'app/early.css'), ...naveImports(directory)])

/**
 * A root layout with a plain stylesheet, which shows the slot `modal`.
 */
const ROOT = [
  "import './plain.css'",
  '',
  'export default function RootLayout({ children, modal }) {',
  '  return (',
  '    <html lang="en">',
  '      <body>',
  '        {children}',
  '        {modal}',
  '      </body>',
  '    </html>',
  '  )',
  '}',
  '',
].join('\n')

const BASE: AppFiles = {
  'app/plain.css': '.plain {\n  color: blue;\n}\n',
  'app/layout.jsx': ROOT,
  [PAGE]: invertedPage(PHOTO),
}

const MODAL_DEFAULT: AppFiles = { [`${M}/default.jsx`]: NOTHING }

interface Row {
  /**
   * The route's listing when the page is listed, not stopped on.
   */
  readonly listed?: string
  /**
   * The app, with `place` as a link to the page's file.
   */
  readonly files: AppFiles
  readonly place: string
}

const ROWS: Readonly<Record<string, Row>> = {
  // The modal registers Nave's layers ahead of its own, so only /photo is out of order.
  a: {
    files: {
      ...BASE,
      ...MODAL_DEFAULT,
      [`${M}/layout.jsx`]: `${LAYERS_FIRST}\n\nexport default function M({ children }) {\n  return children\n}\n`,
    },
    place: `${M}/(.)photo/page.jsx`,
  },
  d: { files: { ...BASE, ...MODAL_DEFAULT }, place: 'app/default.jsx' },
  e: {
    files: {
      ...BASE,
      [`${M}/photo/page.jsx`]: 'export default function P() {\n  return null\n}\n',
    },
    place: `${M}/default.jsx`,
  },
  g: { files: BASE, place: `${M}/default.jsx`, listed: `/photo (${M}/default)` },
}

/**
 * The app with its link, or with a real file of the same code in the link's place.
 */
function filesOf({ files, place }: Row, isLinked: boolean): AppFiles {
  const real = invertedPage(path.posix.dirname(place))
  return { ...files, [place]: isLinked ? { linkTo: PAGE } : real }
}

/**
 * Builds the app and checks what it says of `/photo`: stopped on, or listed.
 */
async function expectOutcome(cell: Cell, row: Row, isLinked: boolean): Promise<void> {
  await withGuarded(cell, filesOf(row, isLinked), 'absent', async ({ run, said }) => {
    if (row.listed === undefined) {
      expect(run.code, both(run)).not.toBe(0)
      expect(invertedRoutes(run.stderr), both(run)).toEqual(['/photo'])
      expect(said.warn.warnings).toEqual([])
    } else {
      expect(run.code, both(run)).toBe(0)
      expect(invertedRoutes(run.stderr), both(run)).toEqual([])
      expect(said.warn.warnings.flatMap((text) => listedIn(text))).toEqual([row.listed])
      expect(said.error.stops.flatMap((text) => listedIn(text))).toEqual([row.listed])
    }
    await Promise.resolve()
  })
}

describe.skipIf(SKIP_REASON !== undefined)(
  `entries that share a file, on real builds${suffix}`,
  () => {
    describe.each(
      cells()
        .filter((cell) => cell.bundler === 'turbopack')
        .map((cell) => [cell.name, cell] as const),
    )('%s', { retry: RETRY_ON_NEXT_CRASH }, (_name, cell) => {
      it.each(Object.entries(ROWS))(
        'AC-layer-order-default-37: row %s: the linked app is judged as the app with real files',
        async (_letter, row) => {
          expect.hasAssertions()
          await expectOutcome(cell, row, true)
          await expectOutcome(cell, row, false)
        },
        TIMEOUT,
      )
    })
  },
)
