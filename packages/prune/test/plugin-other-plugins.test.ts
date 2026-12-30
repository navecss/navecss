/**
 * `@navecss/prune/postcss` in a list with other PostCSS plugins that work in visitors: each of them
 * does what it does without prune, wherever prune is listed. What they do without prune is read from
 * the same list over the stylesheet core's plugin alone writes, since prune expands `@nave` and
 * writes the order statement before any visitor runs. A plugin that missed a node, or ran on one
 * twice, gives another output.
 */
import type { AcceptedPlugin, Node, Plugin } from 'postcss'

import { navePlugin, type NavePluginOptions } from '@navecss/core/postcss'
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import postcss from 'postcss'
import mixins from 'postcss-mixins'
import nested from 'postcss-nested'
import simpleVars from 'postcss-simple-vars'
import { describe, expect, it } from 'vitest'

import type { SheetRecord } from '../src/record.ts'
import type { PipelineOptions } from './helpers/plugin-run.ts'
import type { Project } from './helpers/project.ts'

import { linkTailwindInto, tailwind, TRIGGER } from '../../core/test/helpers/beside-tailwind.ts'
import { expandDirectives } from '../src/directive.ts'
import { makeProject, registerIsolation } from './helpers/plugin-fixtures.ts'
import { runSheets } from './helpers/plugin-run.ts'

registerIsolation()

const SHEET = 'app/globals.css'
const EXTEND = { mine: { declarations: { color: 'red' } } }

type PluginList = () => AcceptedPlugin[]

/**
 * `postcss-simple-vars`, whose own types say it returns `any`.
 */
const variables = (options?: { readonly variables: Record<string, string> }): Plugin =>
  simpleVars(options) as Plugin

const ALL: PluginList = () => [mixins(), variables(), nested()]

const LISTS: readonly (readonly [string, PluginList])[] = [
  ['postcss-nested', () => [nested()]],
  ['postcss-simple-vars', () => [variables()]],
  ['postcss-mixins', () => [mixins()]],
  ['all three', ALL],
]

/**
 * What each of the three plugins has work in.
 */
const OTHERS = `$c: red;
@define-mixin box $w: 1px { width: $w; .x & { left: 0 } }
/* a comment */
.a { color: $c; .b & { top: 0 } /* another */ }
.d { @mixin box 2px; @media print { color: $c } }
`

interface Row {
  readonly name: string
  readonly css: string
  readonly extend?: NavePluginOptions['extend'] & object
}

const NAVE: Row = { name: '@nave', css: `${OTHERS}.c { @nave flex; .e & { @nave gap; } }\n` }
const LAYER: Row = {
  name: '@layer and no @nave',
  css: `${OTHERS}@layer components.nave { .c { color: $c; .e & { @mixin box; } } }\n`,
}
const BOTH: Row = {
  name: '@nave and @layer',
  css: `${OTHERS}@layer components.nave { .c { color: $c; @nave flex; .e & { @mixin box; } } }\n`,
}
const NEITHER: Row = { name: 'neither', css: OTHERS }
const ROWS: readonly Row[] = [
  NAVE,
  LAYER,
  BOTH,
  NEITHER,
  { name: 'neither, with atoms of its own in extend', css: OTHERS, extend: EXTEND },
]

/**
 * Where prune is listed among the others.
 */
const PLACES = [
  ['first', (others: AcceptedPlugin[]) => ({ after: others })],
  ['last', (others: AcceptedPlugin[]) => ({ before: others })],
] as const

const optionsOf = ({ extend }: Row): NavePluginOptions => (extend === undefined ? {} : { extend })

/**
 * What prune and the plugins of `run` make of the row.
 */
async function withPrune(row: Row, run: PipelineOptions, project = makeProject()): Promise<string> {
  const [result] = await runSheets(project, [{ css: row.css, file: SHEET }], {
    options: optionsOf(row),
    ...run,
  })
  return result!.css
}

/**
 * What `others` make of the row with no prune in the list, given what core's plugin writes.
 */
async function withoutPrune(
  row: Row,
  others: AcceptedPlugin[],
  from = path.join(makeProject().dir, SHEET),
): Promise<string> {
  const { css } = await postcss([navePlugin(optionsOf(row))]).process(row.css, { from })
  const result = await postcss(others).process(css, { from })
  return result.css
}

/**
 * A plugin that notes each visit PostCSS makes, in order.
 */
function visitor(): { readonly plugin: Plugin; readonly visits: string[] } {
  const visits: string[] = []
  const note = (event: string) => (node: Node) => {
    visits.push(`${event} ${node.toString().replaceAll(/\s+/gu, ' ').trim()}`)
  }
  return {
    visits,
    plugin: {
      postcssPlugin: 'visitor',
      Root: note('Root'),
      RootExit: note('RootExit'),
      Rule: note('Rule'),
      RuleExit: note('RuleExit'),
      AtRule: note('AtRule'),
      AtRuleExit: note('AtRuleExit'),
      Declaration: note('Declaration'),
      Comment: note('Comment'),
    },
  }
}

/**
 * What the plugin recorded of the one stylesheet of a project.
 */
function sheetRecordOf(project: Project): SheetRecord {
  const cache = path.join(project.dir, '.next/cache/navecss-prune-sheets')
  const [file, ...more] = readdirSync(cache)
  if (file === undefined || more.length > 0) throw new Error('expected one record')
  return JSON.parse(readFileSync(path.join(cache, file), 'utf8')) as SheetRecord
}

describe.each(PLACES)('prune listed %s: the other plugins work as without it', (_place, among) => {
  describe.each(ROWS)('a stylesheet with $name', (row) => {
    it.each(LISTS)('%s', async (_name, others) => {
      const actual = await withPrune(row, among(others()))

      expect(actual).toBe(await withoutPrune(row, others()))
    })

    it('with no hand-off from withNave()', async () => {
      const plain = { name: row.name, css: row.css }
      const actual = await withPrune(plain, { ...among(ALL()), options: false })

      expect(actual).toBe(await withoutPrune(plain, ALL()))
    })

    it('all three leave none of their syntax', async () => {
      const css = await withPrune(row, among(ALL()))

      expect(css).not.toMatch(/\$|mixin|&/u)
      expect(css).toContain('.b .a')
      expect(css).toContain('width: 2px')
    })
  })

  it.each([...ROWS, { name: 'nothing, with atoms of its own in extend', css: '', extend: EXTEND }])(
    'each node of a stylesheet with $name is visited as often, and in the same order',
    async (row) => {
      const beside = visitor()
      const alone = visitor()
      await withPrune(row, among([beside.plugin]))
      await withoutPrune(row, [alone.plugin])

      expect(alone.visits.length).toBeGreaterThan(0)
      expect(beside.visits).toEqual(alone.visits)
    },
  )
})

const withTailwind: PluginList = () => [tailwind(), ...ALL()]

describe('prune beside Tailwind CSS 4 and the other plugins', () => {
  it.each(
    [NAVE, LAYER, BOTH].flatMap((row) => [
      { ...row, name: `${row.name}, which Tailwind leaves alone` },
      { ...row, name: `${row.name}, which Tailwind compiles`, css: `${TRIGGER}${row.css}` },
    ]),
  )('listed first, in a stylesheet with $name', async (row) => {
    const project = makeProject()
    linkTailwindInto(project.dir)
    const from = path.join(project.dir, SHEET)
    const actual = await withPrune(row, { after: withTailwind() }, project)

    expect(actual).toBe(await withoutPrune(row, withTailwind(), from))
    expect(actual).not.toMatch(/\$|mixin/u)
  })
})

describe('what prune does itself is the same beside the other plugins', () => {
  it.each(PLACES)(
    'listed %s, it records the same problems at the same places',
    async (_, among) => {
      const row = {
        name: 'a problem',
        css: `${OTHERS}.c {\n  @nave flx;\n  .e & { @nave gp; }\n}\n`,
      }
      const alone = makeProject()
      const beside = makeProject()
      await withPrune(row, {}, alone)
      await withPrune(row, among(ALL()), beside)

      expect(sheetRecordOf(alone).problems).toHaveLength(2)
      expect(sheetRecordOf(beside)).toEqual(sheetRecordOf(alone))
    },
  )

  it.each([
    {
      name: 'a mixin written in JavaScript holds',
      css: '.a { @mixin js; }',
      left: '.a { @nave gap {} }',
      found: [],
    },
    {
      name: 'a mixin in the stylesheet holds',
      css: '@define-mixin m { @nave gap; } .a { @mixin m; }',
      left: '.a { }',
      found: ['@nave must be the direct child of a CSS rule selector block'],
    },
    {
      name: 'names its atom with a variable',
      css: '$x: gap; .a { @nave $x; }',
      left: '.a { }',
      found: ['@nave: unexpected "$"', '@nave: unknown atom "x"'],
    },
  ])('does not expand a @nave that $name', async ({ css, left, found }) => {
    const plugins = [mixins({ mixins: { js: { '@nave gap': {} } } }), variables()]
    for (const [, among] of PLACES) {
      const project = makeProject()
      const row = { name: '', css: `${css} .c { @nave flex; }` }

      expect(await withPrune(row, among(plugins), project)).toBe(`${left} .c { display: flex; }`)
      const texts = sheetRecordOf(project).problems.map(({ text }) => text)
      expect(texts).toEqual(found.map((text) => expect.stringContaining(text) as string))
    }
  })

  it('a run of the directives that fails leaves the stylesheet to the other plugins', async () => {
    const failing: Plugin = {
      postcssPlugin: 'failing',
      AtRule() {
        throw new Error('stopped')
      },
    }
    const host: Plugin = {
      postcssPlugin: 'host',
      async Once(root) {
        await expect(expandDirectives(root, { from: undefined, plugin: failing })).rejects.toThrow(
          'stopped',
        )
      },
    }
    const css = '.a { color: $c; } .b { @nave flex; }'
    const plugins = [host, variables({ variables: { c: 'red' } })]
    const result = await postcss(plugins).process(css, { from: undefined })

    expect(result.css).toBe('.a { color: red; } .b { @nave flex; }')
  })
})
