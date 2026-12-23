/**
 * AC-layer-order-default-08 on real `next build` runs, read in Chromium: the fix the other-entry
 * texts print clears the listing on every cell, for a plain stylesheet and a CSS Module and every
 * kind of file, a Server Component `template` on webpack included. The files of one build are
 * independent: each has a route of its own under a root layout of its own, or a segment of its own.
 */
import { describe, expect, it } from 'vitest'

import type { EntryKind, EntrySpec, Style } from '../helpers/layer-order-placed-apps.ts'
import type { Order } from '../helpers/layer-order-placed-served.ts'
import type { Split } from '../helpers/layer-order-strict-next.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { routeManifests } from '../../src/layer-order-manifests.ts'
import { nextOtherEntryStop } from '../../src/layer-order-stops.ts'
import { nextOtherEntry } from '../../src/layer-order-texts.ts'
import { HAS_CHROMIUM } from '../helpers/chromium.ts'
import {
  DECLARED,
  ENTRY_KINDS,
  entryFiles,
  entryNames,
  LAYERS_FIRST,
  LAYERS_IMPORT,
  listedIn,
  naveImports,
  nestedLayout,
  pageIn,
  rootLayout,
  sheetImport,
  STYLES,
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

/**
 * A route of a batch, with the one file outside its layouts and page that brings a stylesheet.
 */
interface Placed {
  readonly files: Files
  readonly kind: EntryKind
  readonly listed: string
  readonly route: string
}

const nameOf = (kind: EntryKind, style: Style): string =>
  `${kind.replaceAll(/\W+/gu, '-').replace(/-$/u, '')}-${style}`

/**
 * A route whose page alone brings Nave's layers, with an entry that registers
 * `components.consumer`: at the segment of its own root layout, or of a segment below a root layout
 * the nested ones share.
 */
function placedBelow(kind: EntryKind, style: Style, isNested: boolean, isFixed: boolean): Placed {
  const name = `${isNested ? 'nested' : 'root'}-${nameOf(kind, style)}`
  const directory = isNested ? `app/(nested)/${name}` : `app/(${name})`
  const pages = isNested ? directory : `${directory}/${name}`
  const isSlot = kind === 'slot'
  const spec: EntrySpec = {
    directory,
    kind,
    style,
    layer: 'components.consumer',
    ...(isSlot && !isNested && { slotFiles: [`${name}/page`] }),
  }
  const root = isFixed ? [LAYERS_FIRST] : []
  return {
    files: {
      ...entryFiles(spec),
      [`${pages}/page.jsx`]: pageIn(pages, naveImports(pages)),
      ...(isNested
        ? { 'app/(nested)/layout.jsx': rootLayout(root) }
        : { [`${directory}/layout.jsx`]: rootLayout(root, isSlot) }),
      ...(isNested && isSlot && { [`${directory}/layout.jsx`]: nestedLayout([], true) }),
    },
    kind,
    listed: `/${name} (${entryNames(spec)[0]})`,
    route: `/${name}`,
  }
}

/**
 * Every kind of file, each with a plain stylesheet and with a CSS Module, at a root layout's
 * segment and below it.
 */
function everyPlaced(isFixed: boolean): Placed[] {
  return [false, true].flatMap((isNested) =>
    ENTRY_KINDS.flatMap((kind) =>
      STYLES.map((style) => placedBelow(kind, style, isNested, isFixed)),
    ),
  )
}

const filesOf = (batch: readonly Placed[]): Files =>
  Object.assign({}, ...batch.map((placed) => placed.files)) as Files

/**
 * The one other-entry text of a build lists each route of the batch with its entry.
 */
function expectListed(
  run: Split,
  batch: readonly Placed[],
  text: typeof nextOtherEntry = nextOtherEntry,
): void {
  const lines = textLines(run.stderr).filter((line) => line.includes('Each entry beside a route'))
  expect(lines, both(run)).toHaveLength(1)
  const listed = listedIn(lines[0]!)
  expect(listed.toSorted(byText), both(run)).toEqual(
    batch.map((placed) => placed.listed).toSorted(byText),
  )
  expect(lines[0]).toContain(text(listed))
}

function expectSilent(run: Split): void {
  expect(run.code, both(run)).toBe(0)
  expect([...orderLines(run.stdout), ...orderLines(run.stderr)], both(run)).toEqual([])
}

const everyRoute = <Value>(batch: readonly Placed[], value: Value): Record<string, Value> =>
  Object.fromEntries(batch.map((placed) => [placed.route, value]))

const kindsOf = (batch: readonly Placed[]): Record<string, EntryKind> =>
  Object.fromEntries(batch.map((placed) => [placed.route, placed.kind]))

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-default-08: the printed fix clears the listing${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-default-08: ${cell.name}: as written, each of ${everyPlaced(false).length} routes is listed with its file, a Server Component template with a CSS Module among them`,
        async () => {
          expect.hasAssertions()
          const batch = everyPlaced(false)
          expect(batch.map((placed) => placed.route)).toContain('/root-template-server-module')
          await withGuarded(cell, filesOf(batch), 'absent', async ({ run }) => {
            expect(run.code, both(run)).toBe(0)
            expectListed(run, batch)
            await Promise.resolve()
          })
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-default-08: ${cell.name}: as written, the opt-in stops on the same routes and files`,
        async () => {
          expect.hasAssertions()
          const batch = everyPlaced(false)
          await withGuarded(cell, filesOf(batch), 'opt-in', async ({ run }) => {
            expect(run.code, both(run)).not.toBe(0)
            expectListed(run, batch, nextOtherEntryStop)
            await Promise.resolve()
          })
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-default-08: ${cell.name}: with @navecss/core/layers the first import of each root layout and no other edit, nothing is printed, each route holds and each file, shown, computes its class’s value (a Server Component template with a CSS Module among them)`,
        async () => {
          const batch = everyPlaced(true)
          await withGuarded(cell, filesOf(batch), 'absent', async ({ run }, app) => {
            expectSilent(run)
            const served = await servedReading(
              app,
              batch.map((placed) => placed.route),
              kindsOf(batch),
            )
            expect(served.orders).toEqual(everyRoute<Order>(batch, 'holds'))
            expect(served.colours).toEqual(everyRoute(batch, DECLARED))
          })
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-default-08: ${cell.name}: the fixed app builds under the opt-in too, and prints nothing`,
        async () => {
          expect.hasAssertions()
          await withGuarded(cell, filesOf(everyPlaced(true)), 'opt-in', async ({ run }) => {
            expectSilent(run)
            await Promise.resolve()
          })
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-default-08: ${cell.name}: control: importing the module from the root layout too leaves a Server Component template’s own copy on webpack, which the check before this one listed`,
        async () => {
          const spec: EntrySpec = {
            directory: 'app',
            kind: 'template (server)',
            style: 'module',
            layer: 'components.consumer',
          }
          const files = {
            ...entryFiles(spec),
            'app/layout.jsx': rootLayout([
              LAYERS_FIRST,
              sheetImport('app', 'app/template.module.css'),
            ]),
            'app/page.jsx': pageIn('app', naveImports('app')),
          }
          await withGuarded(cell, files, 'absent', async ({ run }, app) => {
            const route = routeManifests(app.dir, '.next').find((found) => found.route === '/')!
            const chained = new Set(route.chain.flatMap((entry) => entry.files))
            const own = route.others.flatMap((entry) => entry.files)
            // A file of the template's own is what the earlier check warned about, whatever it held.
            expect(own.some((file) => !chained.has(file))).toBe(cell.bundler === 'webpack')
            expectSilent(run)
            await Promise.resolve()
          })
        },
        TIMEOUT,
      )
    }
  },
)

/**
 * The four states of an app whose entry is above the root layout: as written, each step of the
 * printed fix alone, and both.
 */
type Step = 'both' | 'first' | 'second' | 'written'

const STEPS: readonly Step[] = ['written', 'first', 'second', 'both']

/**
 * The root layouts below an entry: in a route group, or under a dynamic segment.
 */
const ROOTS = [
  { below: '(root)', name: 'group', suffix: '' },
  { below: '[lang]', name: 'lang', suffix: '/[lang]' },
] as const

/**
 * The entry's segment holds no layout: the root layout is in the segment `root` below it. The root
 * layout's stylesheet registers the two token layers and `atomic` only. A slot there brings its
 * stylesheet from its `default`, since Next.js asks a slot's `page` for a root layout of its own.
 */
function placedAbove(
  spec: Pick<EntrySpec, 'directory' | 'kind' | 'style'>,
  step: Step,
  below: { readonly root: string; readonly route: string },
): Placed {
  const root = `${spec.directory}/${below.root}`
  const entry: EntrySpec = {
    ...spec,
    layer: 'components.consumer',
    ...((step === 'second' || step === 'both') && { opening: LAYERS_IMPORT }),
    ...(spec.kind === 'slot' && { slotFiles: ['default'] }),
  }
  const isFirst = step === 'first' || step === 'both'
  return {
    files: {
      ...entryFiles(entry),
      'app/some.css':
        '@layer tokens.defaults, tokens.presets;\n@layer atomic {\n  .nave-hidden {\n    display: none;\n  }\n}\n',
      [`${root}/layout.jsx`]: rootLayout([
        ...(isFirst ? [LAYERS_FIRST] : []),
        sheetImport(root, 'app/some.css'),
      ]),
      [`${root}/page.jsx`]: pageIn(root),
    },
    kind: spec.kind,
    listed: `${below.route} (${entryNames(entry)[0]})`,
    route: below.route,
  }
}

/**
 * Every kind of file with each kind of stylesheet, in a segment of its own for each step and each
 * kind of root layout.
 */
function everyAbove(steps: readonly Step[]): Placed[] {
  return ROOTS.flatMap((root) =>
    steps.flatMap((step) =>
      ENTRY_KINDS.flatMap((kind) =>
        STYLES.map((style) => {
          const name = `${step}-${root.name}-${nameOf(kind, style)}`
          return placedAbove({ directory: `app/${name}`, kind, style }, step, {
            root: root.below,
            route: `/${name}${root.suffix}`,
          })
        }),
      ),
    ),
  )
}

/**
 * Whether the first step alone clears a slot. Turbopack on Next.js 16.2.0 lists the root layout's
 * stylesheet under the slot's `default` as well, ahead of the slot's own, so once the root layout
 * opens with the layers the slot orders itself.
 */
const isSelfOrdering = (cell: Cell, { kind, route }: Placed): boolean =>
  cell.bundler === 'turbopack' &&
  cell.version === 'floor' &&
  kind === 'slot' &&
  route.startsWith('/first-')

/**
 * The address of a route, a dynamic segment filled in.
 */
const addressOf = ({ route }: Placed): string => route.replace('[lang]', 'en')

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-default-08: above the root layout, both steps clear the listing and neither does alone${suffix}`,
  () => {
    for (const cell of cells()) {
      it(
        `AC-layer-order-default-08: ${cell.name}: as written, with the first step alone and with the second alone, each route is listed with its file${cell.name === 'turbopack, 16.2.0' ? ', a slot’s but not with the first step, which holds' : ''}; the template’s is inverted until its stylesheet is opened`,
        async () => {
          const batch = everyAbove(['written', 'first', 'second'])
          const listed = batch.filter((placed) => !isSelfOrdering(cell, placed))
          await withGuarded(cell, filesOf(batch), 'absent', async ({ run, said }, app) => {
            expect(run.code, both(run)).toBe(0)
            expectListed(run, listed)
            expect(said.error.stops.map((text) => listedIn(text).length)).toContain(listed.length)
            const read = batch.filter(
              (placed) => placed.kind.startsWith('template') || !listed.includes(placed),
            )
            const { orders } = await servedReading(
              app,
              read.map((placed) => addressOf(placed)),
            )
            expect(orders).toEqual(
              Object.fromEntries(
                read.map((placed): [string, Order] => [
                  addressOf(placed),
                  placed.route.startsWith('/second-') || !listed.includes(placed)
                    ? 'holds'
                    : 'inverted',
                ]),
              ),
            )
          })
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-default-08: ${cell.name}: with both, or the second alone where the root layout already opens with the layers, nothing is printed under either value and each route holds`,
        async () => {
          const batch = everyAbove(['both'])
          await withGuarded(cell, filesOf(batch), 'absent', async ({ run, said }, app) => {
            expectSilent(run)
            expect(said.error).toEqual({ stops: [], warnings: [] })
            const { orders } = await servedReading(
              app,
              batch.map((placed) => addressOf(placed)),
            )
            expect(orders).toEqual(
              Object.fromEntries(batch.map((placed) => [addressOf(placed), 'holds'])),
            )
          })
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-default-08: ${cell.name}: the same four states with app/template above app/[lang]/layout`,
        async () => {
          expect.hasAssertions()
          for (const step of STEPS) {
            const placed = placedAbove(
              { directory: 'app', kind: 'template (server)', style: 'plain' },
              step,
              { root: '[lang]', route: '/[lang]' },
            )
            await withGuarded(cell, placed.files, 'absent', async ({ run }, app) => {
              if (step === 'both') expectSilent(run)
              else expectListed(run, [placed])
              const { orders } = await servedReading(app, ['/en'])
              const isOpened = step === 'second' || step === 'both'
              expect(orders, step).toEqual({ '/en': isOpened ? 'holds' : 'inverted' })
            })
          }
        },
        TIMEOUT,
      )
    }
  },
)
