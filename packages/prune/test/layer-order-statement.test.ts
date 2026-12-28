/**
 * The order statement `@navecss/prune/postcss` writes is core's: the rows of core's test of the
 * same name give the same bytes here (AC-layer-order-statement-01 to -05), on every path the plugin
 * takes and with what it records about `@nave` unchanged (AC-layer-order-statement-08). The last
 * rows hold the test-only plugin that takes the statement out again to its word: with it, each
 * stylesheet comes back as it went in.
 */
import { navePlugin } from '@navecss/core/postcss'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import postcss from 'postcss'
import { describe, expect, it, vi } from 'vitest'

import type { StatementRow } from '../../core/test/helpers/layer-order-statement-rows.ts'
import type { SheetRecord } from '../src/record.ts'
import type { PipelineOptions } from './helpers/plugin-run.ts'
import type { Project } from './helpers/project.ts'

import {
  DIAGNOSTIC_CSS,
  DIAGNOSTIC_OUTPUT,
  incomingMap,
  isFinding,
  ORDER_WARNING,
  placesOf,
  RULE_PLACES,
  tenLinesDown,
  UNKNOWN_ATOM,
} from '../../core/test/helpers/layer-order-statement-diagnostics.ts'
import {
  expectedOf,
  INPUT_ROWS,
  LIST_ROWS,
  SETTLED_ROWS,
  STATEMENT,
  WHERE_ROWS,
  WHICH_ROWS,
} from '../../core/test/helpers/layer-order-statement-rows.ts'
import { HANDOFF_VARIABLE } from '../src/handoff.ts'
import { orderRemover } from './helpers/order-remover.ts'
import {
  capturePrinted,
  coreOutput,
  makeProject,
  registerIsolation,
} from './helpers/plugin-fixtures.ts'
import { freshPrunePlugin, runSheets } from './helpers/plugin-run.ts'
import { CORE_ROOT } from './helpers/project.ts'

registerIsolation()

/**
 * What the plugin returns for each stylesheet, all through one instance with a hand-off.
 */
async function outputsOf(sheets: readonly string[], run: PipelineOptions = {}): Promise<string[]> {
  const files = sheets.map((css, index) => ({ css, file: `app/sheet-${index}.css` }))
  const results = await runSheets(makeProject(), files, run)
  return results.map((result) => result.css)
}

const cssOf = (rows: readonly StatementRow[]): string[] => rows.map((row) => row.css)
const expectedFrom = (rows: readonly StatementRow[]): string[] => rows.map((row) => expectedOf(row))

describe('AC-layer-order-statement-01 to -04: prune gives the bytes core gives', () => {
  it.each([
    ['AC-layer-order-statement-01: which stylesheets get a statement', WHICH_ROWS],
    ['AC-layer-order-statement-02: where the statement goes', WHERE_ROWS],
    ['AC-layer-order-statement-03: what the statement says for a list', LIST_ROWS],
    ['AC-layer-order-statement-04: which stylesheets are left alone', SETTLED_ROWS],
  ])('%s', async (_title, rows) => {
    expect(await outputsOf(cssOf(rows))).toEqual(expectedFrom(rows))
  })

  it('AC-layer-order-statement-01: row g: a stylesheet with @nave and no @layer is expanded and gets no statement', async () => {
    expect(await outputsOf(['.a { @nave flex; }'])).toEqual(['.a { display: flex; }'])
  })

  it('AC-layer-order-statement-04: every stylesheet core ships, its atom layer aside, comes back byte for byte', async () => {
    const dist = path.join(CORE_ROOT, 'dist')
    const sheets = readdirSync(dist)
      .filter((file) => file.endsWith('.css'))
      .map((file) => readFileSync(path.join(dist, file), 'utf8'))

    expect(sheets.length).toBeGreaterThan(0)
    // Without a hand-off no atom is trimmed, so the stylesheets that hold the atom layer count too.
    capturePrinted()
    expect(await outputsOf(sheets, { options: false })).toEqual(sheets)
  })

  it('AC-layer-order-statement-04: each output, processed again, is unchanged', async () => {
    const once = await outputsOf(cssOf(INPUT_ROWS))

    expect(await outputsOf(once)).toEqual(once)
  })

  it.each([
    ['core then prune', { before: [navePlugin()] }],
    ['prune then core', { after: [navePlugin()] }],
  ])('AC-layer-order-statement-04: %s in one run writes one statement', async (_name, run) => {
    expect(await outputsOf(cssOf(INPUT_ROWS), run)).toEqual(expectedFrom(INPUT_ROWS))
  })
})

const CARD = 'app/card.css'

/**
 * What the plugin recorded of one stylesheet.
 */
function sheetRecordOf(project: Project): SheetRecord {
  const cache = path.join(project.dir, '.next/cache')
  const records = readdirSync(cache, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.json'))
    .map((file) => JSON.parse(readFileSync(path.join(cache, file), 'utf8')) as SheetRecord)
  const found = records.find((record) => record.file === CARD)
  if (found === undefined) throw new Error(`no record of ${CARD}`)
  return found
}

/**
 * The unknown atom as this package records it: at its directive, where core points at the name.
 */
const RECORDED_ATOM = { ...UNKNOWN_ATOM, column: 5 }

describe('AC-layer-order-statement-05: every @nave finding and position is as it was', () => {
  it.each(['warn', 'ignore', 'error'] as const)(
    'AC-layer-order-statement-05: under %j the output has the statement and nothing else, and the record is what it was',
    async (onUnknown) => {
      const project = makeProject()
      const [result] = await runSheets(project, [{ css: DIAGNOSTIC_CSS, file: CARD }], {
        options: { onUnknown },
      })
      const { problems, warnings } = sheetRecordOf(project)
      const expected = {
        warn: { problems: [], warnings: [ORDER_WARNING, RECORDED_ATOM] },
        ignore: { problems: [], warnings: [ORDER_WARNING] },
        error: { problems: [RECORDED_ATOM], warnings: [ORDER_WARNING] },
      }[onUnknown]

      expect(result!.css).toBe(DIAGNOSTIC_OUTPUT)
      expect(problems).toHaveLength(expected.problems.length)
      expect(warnings).toHaveLength(expected.warnings.length)
      for (const [index, finding] of [...expected.problems, ...expected.warnings].entries())
        expect(isFinding([...problems, ...warnings][index]!, finding)).toBe(true)
    },
  )

  it.each([
    ['a source map', undefined, 'card.css', RULE_PLACES],
    ['with a map from a second source, it', incomingMap(), 'card.scss', tenLinesDown(RULE_PLACES)],
  ] as const)(
    'AC-layer-order-statement-05: %s points every rule where it did, and the statement at the rule it precedes',
    async (_name, prev, source, expected) => {
      const create = await freshPrunePlugin()
      capturePrinted()
      vi.stubEnv(HANDOFF_VARIABLE, undefined)
      const result = await postcss([create()]).process(DIAGNOSTIC_CSS, {
        from: '/proj/card.css',
        to: '/proj/card.out.css',
        map: { inline: false, ...(prev !== undefined && { prev }) },
      })
      const { places, sources } = await placesOf(result)

      expect(sources).toEqual([source])
      expect(places).toEqual(expected)
    },
  )
})

const BARE = '@layer components.consumer {}\n'
const WITH_NAVE = '@layer components.consumer {\n  .a {\n    @nave flex;\n  }\n}\n'
const UPPER = '@LAYER components.consumer {}\n'

const PATHS: readonly (readonly [string, string, PipelineOptions])[] = [
  ['a: with a hand-off', BARE, {}],
  ['b: with no hand-off', BARE, { options: false }],
  ['d: with an extend file that is missing', BARE, { options: { extend: './missing-atoms.mjs' } }],
  ['e: with onUnknown "ignore"', BARE, { options: { onUnknown: 'ignore' } }],
  ['f: @LAYER, with a hand-off', UPPER, {}],
  ['f: @LAYER, with no hand-off', UPPER, { options: false }],
]

describe('AC-layer-order-statement-08: prune adds core’s statement on every path', () => {
  it.each(PATHS)('AC-layer-order-statement-08: row %s', async (_name, bare, run) => {
    capturePrinted()
    const sheets = [bare, WITH_NAVE]
    const outputs = await outputsOf(sheets, run)

    expect(outputs[0]).toBe(`${STATEMENT}${bare}`)
    expect(outputs).toEqual(await Promise.all(sheets.map((css) => coreOutput(css, 'a.css'))))
  })

  it('AC-layer-order-statement-08: row c: with an unreadable hand-off', async () => {
    const printed = capturePrinted()
    const create = await freshPrunePlugin()
    vi.stubEnv(HANDOFF_VARIABLE, '{"not": "a hand-off"}')
    const outputs: string[] = []
    for (const css of [BARE, WITH_NAVE]) {
      const result = await postcss([create()]).process(css, { from: '/proj/a.css' })
      outputs.push(result.css)
    }

    expect(printed().some((line) => line.includes('cannot read what withNave() handed it'))).toBe(
      true,
    )
    expect(outputs).toEqual([await coreOutput(BARE, 'a.css'), await coreOutput(WITH_NAVE, 'a.css')])
    expect(outputs[0]).toBe(`${STATEMENT}${BARE}`)
  })

  it.each([
    ['a', {}, []],
    [
      'd',
      { options: { extend: './missing-atoms.mjs' } },
      [expect.stringContaining("expanded @nave with Nave's own atoms only")],
    ],
    ['e', { options: { onUnknown: 'ignore' } }, []],
  ] as const)(
    'AC-layer-order-statement-08: row %s: the record of the stylesheet without @nave holds no directive, problem or warning',
    async (_row, run, failures) => {
      const project = makeProject()
      const [result] = await runSheets(project, [{ css: BARE, file: CARD }], run)

      expect(result!.css).toBe(`${STATEMENT}${BARE}`)
      expect(sheetRecordOf(project)).toMatchObject({
        hasDirective: false,
        problems: [],
        warnings: [],
        failures,
      })
    },
  )

  it.each([
    [String.raw`@n\61ve`, true, 'display: flex;'],
    [String.raw`@NA\56 e`, true, 'display: flex;'],
    [String.raw`@nav\65 x`, false, String.raw`@nav\65 x flex;`],
  ])(
    'AC-layer-order-statement-08: a stylesheet with %s is recorded as holding a directive: %s',
    async (name, hasDirective, declaration) => {
      const project = makeProject()
      const css = `.a {\n  ${name} flex;\n}\n`
      const [result] = await runSheets(project, [{ css, file: CARD }])

      expect(result!.css).toBe(`.a {\n  ${declaration}\n}\n`)
      expect(sheetRecordOf(project)).toMatchObject({ hasDirective, problems: [] })
    },
  )

  it.each([
    ['@nave.flex;', true],
    ['@nave:flex;', true],
    ['@nave&flex;', true],
    ['@nave>flex;', true],
    ['@nave\u{A0}flex;', true],
    ['@nave\u{D7} flex;', true],
    [`${String.raw`@n\61`}\u{A0}ve flex;`, false],
  ])(
    'AC-layer-order-statement-08: prune reads the name of %j as core does: %s',
    async (directive, hasDirective) => {
      const project = makeProject()
      const css = `.a {\n  ${directive}\n}\n`
      const run = { options: { onUnknown: 'ignore' } } as const
      const [result] = await runSheets(project, [{ css, file: CARD }], run)

      expect(result!.css).toBe(hasDirective ? '.a {\n  display: flex;\n}\n' : css)
      expect(sheetRecordOf(project)).toMatchObject({ hasDirective })
    },
  )
})

describe('the remover the layer order check’s real builds list after Nave’s plugin', () => {
  it('gives back every stylesheet of AC-layer-order-statement-01 to -03 as it went in, after either plugin', async () => {
    const sheets = cssOf(INPUT_ROWS)
    const afterCore = await Promise.all(
      sheets.map(async (css) => {
        const plugins = [navePlugin(), orderRemover()]
        const result = await postcss(plugins).process(css, { from: undefined })
        return result.css
      }),
    )

    expect(afterCore).toEqual(sheets)
    expect(await outputsOf(sheets, { after: [orderRemover()] })).toEqual(sheets)
  })

  it('takes it out of a stylesheet that holds the atomic layer too, which the plugin parses again', async () => {
    const start = '@layer tokens.defaults, tokens.presets;\n@layer atomic {'
    const sheet = `/* c */\n${start}\n  .nave-hidden {\n    display: none;\n  }\n}\n`
    const [kept] = await outputsOf([sheet])
    const [removed] = await outputsOf([sheet], { after: [orderRemover()] })

    expect(kept).toContain(`${STATEMENT}${start}`)
    expect(removed).toBe(kept!.replace(STATEMENT, ''))
  })
})
