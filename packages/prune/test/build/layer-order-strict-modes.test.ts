/* eslint-disable no-console, vitest/no-conditional-expect -- a cell that rejects an option is recorded in the test output, never skipped quietly, and some assertions hold only where a build was stopped */
/**
 * AC-layer-order-strict-18, -23 and -25 on real Next.js: `experimental.inlineCss` under the
 * opt-in, the option and `onUnknown` deciding separately, and the option changing nothing in
 * `next dev`.
 */
import { describe, expect, it } from 'vitest'

import type { Shape, Split } from '../helpers/layer-order-strict-next.ts'
import type { NextApp } from '../helpers/next-app.ts'
import type { Cell } from '../helpers/next-cells.ts'

import { NEXT_INLINE_CSS_STOP, nextSomeLayersStop } from '../../src/layer-order-stops.ts'
import { nextInversion, nextSomeLayers } from '../../src/layer-order-texts.ts'
import { writeFixture } from '../helpers/layer-order-next-apps.ts'
import { writeSomeLayers } from '../helpers/layer-order-strict-apps.ts'
import {
  both,
  buildSplit,
  configOf,
  INLINE_CSS,
  linesHolding,
  orderLines,
  STOP_LINE,
  stopCount,
  textLines,
} from '../helpers/layer-order-strict-next.ts'
import { writePagesOnly } from '../helpers/layer-order-strict-pages-apps.ts'
import { SKIP_REASON } from '../helpers/next-app.ts'
import { cells, nextRootOf } from '../helpers/next-cells.ts'
import { createUnorderedApp } from '../helpers/unordered-app.ts'

const TIMEOUT = 900_000
const suffix = SKIP_REASON === undefined ? '' : ` (skipped: ${SKIP_REASON})`

const NEWEST = cells(['newest'])
const INLINE_CSS_OFF = '{ experimental: { inlineCss: false } }'

/**
 * Builds the app `write` describes under `config` on the cell, then hands the run to `read`
 * before the app is removed.
 */
async function built<Result>(
  cell: Cell,
  config: string,
  write: (app: NextApp) => void,
  read: (run: Split) => Result | Promise<Result>,
): Promise<Result> {
  const app = createUnorderedApp(config, { nextRoot: await nextRootOf(cell) })
  try {
    write(app)
    return await read(await buildSplit(app, cell))
  } finally {
    await app.remove()
  }
}

/**
 * The inversion text of `bad`'s one route, as the build printed it.
 */
function inversionOf(run: Split): string {
  const stylesheet = /registered in (\S+\.css) before/u.exec(run.stderr)?.[1]
  expect(stylesheet, both(run)).toBeDefined()
  return nextInversion({
    conditions: [],
    layer: 'overrides',
    layout: 'app/layout',
    route: '/',
    stylesheet: stylesheet!,
  })
}

/**
 * Notes a cell whose Next.js did not take `experimental.inlineCss`, which no row skips quietly.
 */
function noteRejected(cell: Cell, run: Split): void {
  if (
    !run.stderr.includes('uncheckedLayerOrder') &&
    `${run.stdout}${run.stderr}`.includes('inlineCss')
  ) {
    console.warn(
      `AC-layer-order-strict-18 ${cell.name}: next build rejected experimental.inlineCss:\n${both(run)}`,
    )
  }
}

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-strict-18: experimental.inlineCss with the opt-in stops the build from its check${suffix}`,
  () => {
    for (const cell of cells()) {
      for (const fixture of ['bad', 'good'] as const) {
        it(
          `AC-layer-order-strict-18: ${cell.name}: ${fixture} with the flag stops under the opt-in with the inline-CSS text alone, and builds under the written default printing nothing`,
          async () => {
            await built(
              cell,
              configOf('opt-in', INLINE_CSS),
              (app) => writeFixture(app, fixture),
              (run) => {
                noteRejected(cell, run)
                expect(run.code, both(run)).not.toBe(0)
                expect(linesHolding(run.stderr, NEXT_INLINE_CSS_STOP), both(run)).toBe(1)
                expect(NEXT_INLINE_CSS_STOP).toContain('experimental.inlineCss')
                expect(NEXT_INLINE_CSS_STOP).toContain('uncheckedLayerOrder')
                expect(NEXT_INLINE_CSS_STOP).toContain("'error'")
                expect(textLines(run.stderr), both(run)).toHaveLength(1)
                expect(stopCount(run.stderr), both(run)).toBe(1)
              },
            )
            await built(
              cell,
              configOf('default', INLINE_CSS),
              (app) => writeFixture(app, fixture),
              (run) => {
                expect(run.code, both(run)).toBe(0)
                expect(orderLines(`${run.stdout}\n${run.stderr}`), both(run)).toEqual([])
              },
            )
          },
          TIMEOUT,
        )
      }

      it(
        `AC-layer-order-strict-18: ${cell.name}: with inlineCss set to false and the opt-in, good exits 0 in silence and bad stops with the inversion text alone`,
        async () => {
          await built(
            cell,
            configOf('opt-in', INLINE_CSS_OFF),
            (app) => writeFixture(app, 'good'),
            (run) => {
              expect(run.code, both(run)).toBe(0)
              expect(orderLines(`${run.stdout}\n${run.stderr}`), both(run)).toEqual([])
            },
          )
          await built(
            cell,
            configOf('opt-in', INLINE_CSS_OFF),
            (app) => writeFixture(app, 'bad'),
            (run) => {
              expect(run.code, both(run)).not.toBe(0)
              expect(linesHolding(run.stderr, inversionOf(run)), both(run)).toBe(1)
              expect(textLines(run.stderr), both(run)).toHaveLength(1)
              expect(run.stderr).not.toContain(NEXT_INLINE_CSS_STOP)
            },
          )
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-strict-18: ${cell.name}: an app of the Pages Router alone with the flag and the opt-in exits 0 in silence`,
        async () => {
          await built(cell, configOf('opt-in', INLINE_CSS), writePagesOnly, (run) => {
            expect(run.code, both(run)).toBe(0)
            expect(orderLines(`${run.stdout}\n${run.stderr}`), both(run)).toEqual([])
          })
        },
        TIMEOUT,
      )

      it(
        `AC-layer-order-strict-18: ${cell.name}: residual: a wrapper outside withNave() that sets the flag is not seen, so good exits 0 in silence and bad stops with the inversion text`,
        async () => {
          const outside = [
            "import { withNave } from '@navecss/prune'",
            '',
            "const nave = withNave({}, { uncheckedLayerOrder: 'error' })",
            '',
            'export default { ...nave, experimental: { ...nave.experimental, inlineCss: true } }',
            '',
          ].join('\n')
          await built(
            cell,
            outside,
            (app) => writeFixture(app, 'good'),
            (run) => {
              noteRejected(cell, run)
              expect(run.code, both(run)).toBe(0)
              expect(orderLines(`${run.stdout}\n${run.stderr}`), both(run)).toEqual([])
            },
          )
          await built(
            cell,
            outside,
            (app) => writeFixture(app, 'bad'),
            (run) => {
              expect(run.code, both(run)).not.toBe(0)
              expect(linesHolding(run.stderr, inversionOf(run)), both(run)).toBe(1)
              expect(run.stderr).not.toContain(NEXT_INLINE_CSS_STOP)
            },
          )
        },
        TIMEOUT,
      )
    }

    for (const cell of NEWEST) {
      it(
        `AC-layer-order-strict-18: ${cell.name}: next dev with the flag and the opt-in starts, serves good with status 200 and prints no layer order text`,
        async () => {
          const app = createUnorderedApp(configOf('opt-in', INLINE_CSS), {
            nextRoot: await nextRootOf(cell),
          })
          try {
            writeFixture(app, 'good')
            const server = await app.dev(cell.flags)
            const page = await server.get('/')
            expect(page.status, server.output()).toBe(200)
            expect(orderLines(server.output()), server.output()).toEqual([])
            expect(server.output()).not.toMatch(STOP_LINE)
          } finally {
            await app.remove()
          }
        },
        TIMEOUT,
      )
    }
  },
)

const ON_UNKNOWN = ['error', 'warn', 'ignore'] as const
const OPTION_SHAPES: readonly Shape[] = ['absent', 'default', 'opt-in']

/**
 * A config holding `onUnknown` and the option in the given shape.
 */
function pairConfig(onUnknown: string, shape: Shape): string {
  const option =
    shape === 'absent' ? '' : `, uncheckedLayerOrder: '${shape === 'default' ? 'warn' : 'error'}'`
  return `import { withNave } from '@navecss/prune'\n\nexport default withNave({}, { onUnknown: '${onUnknown}'${option} })\n`
}

const DIRECTIVE = '.c {\n  @nave hideDesktopUp flex;\n}\n'
const UNKNOWN = '.d {\n  @nave nope;\n}\n'

/**
 * A route registering only `components.consumer` and `overrides` (a layer order case that is not
 * checked), in a stylesheet that also holds a `@nave` directive printing the order warning, and,
 * for `isUnknown`, a `@nave` naming an unknown atom.
 */
function writeDirectiveApp(app: NextApp, isUnknown: boolean): void {
  writeSomeLayers(app)
  app.write({
    'app/directive.css': DIRECTIVE + (isUnknown ? UNKNOWN : ''),
    'app/(plain)/layout.jsx':
      "import '../directive.css'\nimport { Header } from '../header'\n\nexport default function RootLayout({ children }) {\n  return (\n    <html lang=\"en\">\n      <body><Header />{children}</body>\n    </html>\n  )\n}\n",
  })
}

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-strict-23: the option and onUnknown decide separately${suffix}`,
  () => {
    for (const cell of NEWEST) {
      for (const onUnknown of ON_UNKNOWN) {
        for (const shape of OPTION_SHAPES) {
          it(
            `AC-layer-order-strict-23: ${cell.name}: onUnknown ${onUnknown} with the option ${shape}: the order warning stays a warning, the unknown atom follows onUnknown, the layer order case follows the option`,
            async () => {
              const isStopping = shape === 'opt-in'
              await built(
                cell,
                pairConfig(onUnknown, shape),
                (app) => writeDirectiveApp(app, false),
                (run) => {
                  const output = `${run.stdout}\n${run.stderr}`
                  expect(linesHolding(output, 'nave-allow-override'), both(run)).toBe(1)
                  if (isStopping) {
                    expect(run.code, both(run)).not.toBe(0)
                    expect(
                      linesHolding(run.stderr, nextSomeLayersStop(['/plain'])),
                      both(run),
                    ).toBe(1)
                    expect(stopCount(run.stderr), both(run)).toBe(1)
                  } else {
                    expect(run.code, both(run)).toBe(0)
                    expect(linesHolding(output, nextSomeLayers(['/plain'])), both(run)).toBe(1)
                    expect(output).not.toMatch(STOP_LINE)
                  }
                },
              )
              await built(
                cell,
                pairConfig(onUnknown, shape),
                (app) => writeDirectiveApp(app, true),
                (run) => {
                  const output = `${run.stdout}\n${run.stderr}`
                  if (onUnknown === 'error') {
                    expect(run.code, both(run)).not.toBe(0)
                    expect(output).toContain('nope')
                    return
                  }
                  expect(linesHolding(output, 'unknown atom "nope"') > 0, both(run)).toBe(
                    onUnknown === 'warn',
                  )
                  expect(run.code === 0, both(run)).toBe(!isStopping)
                  expect(linesHolding(output, 'nave-allow-override'), both(run)).toBe(1)
                },
              )
            },
            TIMEOUT,
          )
        }
      }
    }
  },
)

describe.skipIf(SKIP_REASON !== undefined)(
  `AC-layer-order-strict-25: the option changes nothing in next dev${suffix}`,
  () => {
    for (const cell of NEWEST) {
      for (const shape of ['default', 'opt-in'] as const) {
        for (const name of ['app (a)', 'bad'] as const) {
          it(
            `AC-layer-order-strict-25: ${cell.name}: next dev serving ${name} under the ${shape} value serves status 200, keeps running and prints no layer order text`,
            async () => {
              const app = createUnorderedApp(configOf(shape), { nextRoot: await nextRootOf(cell) })
              try {
                if (name === 'bad') writeFixture(app, 'bad')
                else writeSomeLayers(app)
                const server = await app.dev(cell.flags)
                const page = await server.get('/')
                expect(page.status, server.output()).toBe(200)
                const again = await server.get('/')
                expect(again.status, server.output()).toBe(200)
                expect(orderLines(server.output()), server.output()).toEqual([])
                expect(server.output()).not.toMatch(STOP_LINE)
              } finally {
                await app.remove()
              }
            },
            TIMEOUT,
          )
        }
      }
    }
  },
)
