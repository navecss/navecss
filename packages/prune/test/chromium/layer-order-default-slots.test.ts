/**
 * AC-layer-order-default-27 on real `next build` runs, read in Chromium: a parallel-route slot's
 * page is judged with the page it is shown beside, on every cell. One app holds the routes whose
 * slot's page is out of order or is silent, each under a root layout of its own, and a second app
 * holds a slot with no page of the same URL.
 */
import { describe, expect, it } from 'vitest'

import { nextOtherEntryStop } from '../../src/layer-order-stops.ts'
import { nextOtherEntry } from '../../src/layer-order-texts.ts'
import { HAS_CHROMIUM } from '../helpers/chromium.ts'
import {
  invertedRoutes,
  LAYERS_FIRST,
  listedIn,
  naveImports,
  pageIn,
  rootLayout,
  sheetImport,
  withGuarded,
} from '../helpers/layer-order-placed-apps.ts'
import { servedReading } from '../helpers/layer-order-placed-served.ts'
import { both, orderLines, textLines } from '../helpers/layer-order-strict-next.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells } from '../helpers/next-cells.ts'

const TIMEOUT = 900_000
const SKIP = SKIP_REASON ?? (HAS_CHROMIUM ? undefined : 'Chromium is not installed')
const suffix = SKIP === undefined ? '' : ` (skipped: ${SKIP})`

type Files = Record<string, string>

const byText = (a: string, b: string): number => a.localeCompare(b)

const DEFAULT = 'export default function Default() {\n  return null\n}\n'

/**
 * A root layout that shows the page before the slot, as `rootLayout` does not.
 */
function childrenFirst(imports: readonly string[]): string {
  return rootLayout(imports, true).replace('{side}{children}', '{children}{side}')
}

/**
 * A slot's page with `imports`. It has no probes, which the page beside it holds.
 */
function slotPage(imports: readonly string[]): string {
  return [...imports, '', 'export default function Side() {', '  return <aside />', '}', ''].join(
    '\n',
  )
}

/**
 * The imports of a slot's page: `overrides` alone, or `overrides` ahead of Nave's order statement.
 */
function slotImports(directory: string, isInverted: boolean): string[] {
  const overrides = sheetImport(directory, 'app/over.css')
  return isInverted ? [overrides, LAYERS_FIRST] : [overrides]
}

interface Row {
  readonly name: string
  readonly root: readonly string[]
  readonly page: boolean
  readonly slot: 'inverted' | 'none' | 'overrides'
  readonly isSlotFirst?: boolean
}

const ROWS: readonly Row[] = [
  { name: 'a', root: [], page: true, slot: 'inverted' },
  { name: 'a2', root: [], page: true, slot: 'inverted', isSlotFirst: true },
  { name: 'b', root: [], page: false, slot: 'inverted' },
  { name: 'd', root: [], page: true, slot: 'overrides' },
  { name: 'e', root: ['app/half.css'], page: true, slot: 'none' },
]

/**
 * The files of one row: a root layout in a group of its own, the page at the row's name, and the
 * slot's page beside it.
 */
function filesOf({ name, root, page, slot, isSlotFirst }: Row): Files {
  const group = `app/(${name})`
  const pages = `${group}/${name}`
  const slots = `${group}/@side/${name}`
  const imports = root.map((file) => sheetImport(group, file))
  return {
    [`${group}/layout.jsx`]: isSlotFirst ? rootLayout(imports, true) : childrenFirst(imports),
    [`${pages}/page.jsx`]: pageIn(pages, page ? naveImports(pages) : []),
    [`${slots}/page.jsx`]: slotPage(slot === 'none' ? [] : slotImports(slots, slot === 'inverted')),
    [`${group}/@side/default.jsx`]: DEFAULT,
  }
}

const OVERRIDES = { 'app/over.css': '@layer overrides {\n  .over {\n    color: red;\n  }\n}\n' }

const APP: Files = Object.assign(
  { 'app/half.css': '@layer tokens.defaults, tokens.presets, reset, atomic;\n' },
  OVERRIDES,
  ...ROWS.map((row) => filesOf(row)),
) as Files

const LISTED = ROWS.filter((row) => row.name !== 'e').map(
  ({ name }) => `/${name} (app/(${name})/@side/${name}/page)`,
)

/**
 * A slot with no page of the same URL, at `/only`.
 */
const NO_PAGE: Files = {
  ...OVERRIDES,
  'app/layout.jsx': childrenFirst([]),
  'app/page.jsx': pageIn('app', naveImports('app')),
  'app/default.jsx': DEFAULT,
  'app/@side/default.jsx': DEFAULT,
  'app/@side/only/page.jsx': slotPage(slotImports('app/@side/only', true)),
}

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-default-27: a slot’s page is judged with the page it is shown beside${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-default-27: ${cell.name}: each listed route once and nothing else, under either value, and the slot shown first is inverted`,
        async () => {
          await withGuarded(cell, APP, 'absent', async ({ run, said }, app) => {
            expect(run.code, both(run)).toBe(0)
            expect(orderLines(run.stdout), both(run)).toEqual([])
            const lines = textLines(run.stderr)
            expect(lines, both(run)).toHaveLength(1)
            const listed = listedIn(lines[0]!)
            expect(listed.toSorted(byText), both(run)).toEqual(LISTED.toSorted(byText))
            expect(lines[0]).toContain(nextOtherEntry(listed))
            expect(said.error).toEqual({ stops: [nextOtherEntryStop(listed)], warnings: [] })
            const { orders } = await servedReading(app, ['/a', '/a2'])
            expect(orders).toEqual({ '/a': 'holds', '/a2': 'inverted' })
          })
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-default-27: ${cell.name}: a slot with no page of the same URL stops the build`,
        async () => {
          expect.hasAssertions()
          await withGuarded(cell, NO_PAGE, 'absent', async ({ run }) => {
            expect(run.code, both(run)).not.toBe(0)
            expect(invertedRoutes(run.stderr), both(run)).toEqual(['/only'])
            expect(textLines(run.stderr), both(run)).toHaveLength(1)
            await Promise.resolve()
          })
        },
        TIMEOUT,
      )
    }
  },
)
