/**
 * The order statement `@navecss/core/postcss` writes: which stylesheets get one, where it goes,
 * what it says, which stylesheets are left alone, and that nothing else in a stylesheet changes
 * (AC-layer-order-statement-01 to -05). Every output is compared whole. The same rows run through
 * `@navecss/prune/postcss` in prune's test of the same name, and base-ui's stylesheets in its own.
 */
import type { CssSyntaxError, Plugin, ProcessOptions, Result } from 'postcss'

import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import postcss from 'postcss'
import { describe, expect, it } from 'vitest'

import type { StatementRow } from './helpers/layer-order-statement-rows.ts'

import { navePlugin, type NavePluginOptions } from '../src/postcss.ts'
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
} from './helpers/layer-order-statement-diagnostics.ts'
import {
  expectedOf,
  INPUT_ROWS,
  LIST_ROWS,
  SETTLED_ROWS,
  STATEMENT,
  WHERE_ROWS,
  WHICH_ROWS,
} from './helpers/layer-order-statement-rows.ts'

const DIST = path.resolve(import.meta.dirname, '../dist')

async function run(css: string, options: NavePluginOptions = {}): Promise<string> {
  const result = await postcss([navePlugin(options)]).process(css, { from: '/proj/app.css' })
  return result.css
}

const titled = (rows: readonly StatementRow[]): [string, string, StatementRow][] =>
  rows.map((row) => [row.row, row.css, row])

describe('AC-layer-order-statement-01: a stylesheet with a rule that registers a Nave name gets one statement, and no other stylesheet gets one', () => {
  it.each(titled(WHICH_ROWS))('AC-layer-order-statement-01: row %s: %j', async (_row, css, row) => {
    expect(await run(css)).toBe(expectedOf(row))
  })

  it('AC-layer-order-statement-01: row g: a stylesheet with @nave and no @layer is expanded and gets no statement', async () => {
    expect(await run('.a { @nave flex; }')).toBe('.a { display: flex; }')
  })
})

describe('AC-layer-order-statement-02: the statement goes immediately before the first top-level rule that registers a Nave name or holds one that does', () => {
  it.each(titled(WHERE_ROWS))('AC-layer-order-statement-02: row %s: %j', async (_row, css, row) => {
    expect(await run(css)).toBe(expectedOf(row))
  })
})

describe('AC-layer-order-statement-03: when the first such rule is a list, the consumer’s own names are written into the statement in their places', () => {
  it.each(titled(LIST_ROWS))('AC-layer-order-statement-03: row %s: %j', async (_row, css, row) => {
    expect(await run(css)).toBe(expectedOf(row))
  })
})

describe('AC-layer-order-statement-04: a stylesheet that already settles the order is left alone', () => {
  it.each(titled(SETTLED_ROWS))('AC-layer-order-statement-04: %s: %j', async (_row, css, row) => {
    expect(await run(css)).toBe(expectedOf(row))
  })

  it('AC-layer-order-statement-04: every stylesheet core ships comes back byte for byte', async () => {
    const files = readdirSync(DIST).filter((file) => file.endsWith('.css'))
    const sheets = files.map((file) => readFileSync(path.join(DIST, file), 'utf8'))
    const isLayered = sheets.some((css) => css.includes('@layer'))

    expect(files.length).toBeGreaterThan(0)
    expect(isLayered).toBe(true)
    for (const [index, css] of sheets.entries()) expect(await run(css), files[index]).toBe(css)
  })

  it.each(titled(INPUT_ROWS))(
    'AC-layer-order-statement-04: the output of row %s, processed again, is unchanged: %j',
    async (_row, css) => {
      const once = await run(css)

      expect(await run(once)).toBe(once)
    },
  )

  it.each(titled(INPUT_ROWS))(
    'AC-layer-order-statement-04: listed twice in one run, the plugin writes one statement: row %s: %j',
    async (_row, css, row) => {
      const twice = await postcss([navePlugin(), navePlugin()]).process(css, { from: undefined })

      expect(twice.css).toBe(expectedOf(row))
    },
  )
})

/**
 * The stylesheet with the diagnostics, through core's plugin.
 */
async function process(
  onUnknown: NavePluginOptions['onUnknown'],
  options: ProcessOptions = {},
): Promise<Result> {
  return await postcss([navePlugin({ onUnknown: onUnknown!, printWarnings: false })]).process(
    DIAGNOSTIC_CSS,
    { from: '/proj/card.css', to: '/proj/card.out.css', ...options },
  )
}

/**
 * The error the stylesheet with the diagnostics throws, or `undefined` when it throws none.
 */
async function thrownUnder(
  onUnknown: NavePluginOptions['onUnknown'],
): Promise<CssSyntaxError | undefined> {
  try {
    await process(onUnknown)
    return
  } catch (error) {
    return error as CssSyntaxError
  }
}

describe('AC-layer-order-statement-05: nothing but the statement changes, and every @nave diagnostic and position is as it was', () => {
  it.each(['warn', 'ignore'] as const)(
    'AC-layer-order-statement-05: under %j the output is what it was, with the statement inserted',
    async (onUnknown) => {
      const { css } = await process(onUnknown)

      expect(css).toBe(DIAGNOSTIC_OUTPUT)
    },
  )

  it.each([
    [
      'the first rule of the stylesheet',
      '@layer components.consumer {\n  .a {\n    @nave hideDesktopUp;\n  }\n}\n',
    ],
    [
      'after another',
      '.x {\n  color: red;\n}\n\n@layer components.consumer {\n  .a {\n    @nave hideDesktopUp;\n  }\n}\n',
    ],
    ['on one line', '@layer components.consumer { .a { @nave hideDesktopUp; } }'],
    [
      'the rule around the layer',
      '.a {\n  @nave hideDesktopUp;\n  @layer components.consumer {\n    & {\n      color: red;\n    }\n  }\n}\n',
    ],
  ])(
    'AC-layer-order-statement-05: an expanded block has the whitespace it had, with the layer in %s',
    async (_where, css) => {
      // A name of the same length that is not Nave's: no statement is written for it.
      const other = css.replace('components', 'Components')
      const without = await run(other)
      const at = css.search(/@layer|\.a/u)
      const expected = without.replace('Components', 'components')

      expect(without).not.toContain(STATEMENT)
      expect(await run(css)).toBe(`${expected.slice(0, at)}${STATEMENT}${expected.slice(at)}`)
    },
  )

  it('AC-layer-order-statement-05: a layer an earlier plugin made, with no whitespace of its own, is written as it was', async () => {
    const maker: Plugin = {
      postcssPlugin: 'maker',
      Once(root, { atRule, decl, rule }) {
        const made = rule({ selector: '.made', nodes: [decl({ prop: 'color', value: 'red' })] })
        root.append(atRule({ name: 'layer', params: 'components.consumer', nodes: [made] }))
      },
    }
    const css = '.x {\n  @nave flex;\n}\n'
    const result = await postcss([maker, navePlugin()]).process(css, { from: undefined })

    expect(result.css).toBe(
      `.x {\n  display: flex;\n}\n${STATEMENT}@layer components.consumer {\n  .made {\n    color: red;\n  }\n}\n`,
    )
  })

  it('AC-layer-order-statement-05: under "warn" the warnings are what they were, in number, text and place', async () => {
    const result = await process('warn')
    const warnings = result.warnings()

    expect(warnings).toHaveLength(2)
    expect(isFinding(warnings[0]!, UNKNOWN_ATOM), warnings[0]!.toString()).toBe(true)
    expect(isFinding(warnings[1]!, ORDER_WARNING), warnings[1]!.toString()).toBe(true)
  })

  it('AC-layer-order-statement-05: under "error" it throws the error it threw', async () => {
    const thrown = await thrownUnder('error')

    expect(thrown?.name).toBe('CssSyntaxError')
    expect(
      isFinding(
        { text: thrown!.reason, line: thrown!.line!, column: thrown!.column! },
        UNKNOWN_ATOM,
      ),
      thrown?.message,
    ).toBe(true)
  })

  it('AC-layer-order-statement-05: a source map points every rule where it did, and the statement at the rule it precedes', async () => {
    const { places, sources } = await placesOf(await process('warn', { map: { inline: false } }))

    expect(sources).toEqual(['card.css'])
    expect(places).toEqual(RULE_PLACES)
  })

  it('AC-layer-order-statement-05: with a map from a second source, every rule and the statement point into that source', async () => {
    const result = await process('warn', { map: { inline: false, prev: incomingMap() } })
    const { places, sources } = await placesOf(result)

    expect(sources).toEqual(['card.scss'])
    expect(places).toEqual(tenLinesDown(RULE_PLACES))
  })
})
