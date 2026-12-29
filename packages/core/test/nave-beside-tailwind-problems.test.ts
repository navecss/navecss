/**
 * What `@navecss/core/postcss` reports with `@tailwindcss/postcss` in the list: a problem reads as
 * it does without Tailwind, a directive Tailwind removed is reported with what to do about it, and
 * so is each one lost to the wrong plugin order (AC-nave-beside-tailwind-03, -04 and -05).
 */
import type { AcceptedPlugin, CssSyntaxError, Document, ProcessOptions } from 'postcss'

import postcss from 'postcss'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { NavePluginOptions } from '../src/postcss.ts'

import { navePlugin } from '../src/postcss.ts'
import {
  absentSheet,
  idle,
  LINE_COMMENTS,
  LOST_SHEET,
  PROBLEM_SHEET,
  rejectionOf,
  strip,
  swap,
  tailwind,
  themeWriter,
  through,
  TRIGGER,
  unsourced,
  writer,
} from './helpers/beside-tailwind.ts'
import { inlineMap, mapInto } from './helpers/postcss-problem.ts'

type OnUnknown = NonNullable<NavePluginOptions['onUnknown']>
type List = (nave: (options?: NavePluginOptions) => AcceptedPlugin) => AcceptedPlugin[]

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

interface Entry {
  readonly at: readonly [line: number, column: number]
  readonly text: string
}

/**
 * The plugins of `list`, Nave's with this `onUnknown`.
 */
const listed = (list: List, onUnknown: OnUnknown): AcceptedPlugin[] =>
  list((options) => navePlugin({ onUnknown, ...options }))

/**
 * Every warning a list raises over `css`.
 */
async function warned(list: List, css: string, options: ProcessOptions = {}): Promise<Entry[]> {
  const result = await through(listed(list, 'warn'), css, options)
  return result.warnings().map(({ line, column, text }) => ({ at: [line, column], text }))
}

/**
 * The one error a list throws over `css`.
 */
async function thrown(list: List, css: string): Promise<Entry> {
  const error = await rejectionOf(through(listed(list, 'error'), css))
  const { line, column, reason } = error as CssSyntaxError
  return { at: [line!, column!], text: reason }
}

const AVAILABLE = '\nAvailable: '

/**
 * The one report of `entries`: each text's own `Available:` line is left out but for one, last.
 */
function reportOf(entries: readonly Entry[]): Entry {
  const [first, ...rest] = entries.map(({ at, text }) => ({ at, parts: text.split(AVAILABLE) }))
  const lines = [first!.parts[0]!]
  if (rest.length > 0) lines.push(`${rest.length} more in this stylesheet:`)
  for (const { at, parts } of rest) lines.push(`${at.join(':')}: ${parts[0]!.slice(7)}`)
  const available = [first!, ...rest].find(({ parts }) => parts.length > 1)?.parts[1]
  return { at: first!.at, text: lines.join('\n') + (available ? AVAILABLE + available : '') }
}

const NAVE_ALONE: List = (nave) => [nave()]
const NAVE_FIRST: List = (nave) => [nave(), tailwind()]
const NAVE_LAST: List = (nave) => [tailwind(), nave()]
const WITH_IDLE: List = (nave) => [nave(), tailwind(), idle]
const NAVE_AROUND: List = (nave) => [nave(), tailwind(), nave()]
const WITH_STRIP: List = (nave) => [nave(), strip, tailwind()]
const WITH_WRITER: List = (nave) => [nave(), writer, tailwind()]
/**
 * A stand-in for prune's plugin, which core does not depend on.
 */
const PRUNE_FIRST: List = (nave) => [
  { postcssPlugin: 'postcss-nave-prune', Once: () => {} },
  tailwind(),
  nave(),
]
const BEHIND_THEME: List = (nave) => [themeWriter, tailwind(), nave()]
const SWAP_AHEAD: List = (nave) => [nave(), swap, tailwind(), idle]
const SWAP_BEHIND: List = (nave) => [nave(), tailwind(), swap, idle]
const BEHIND_UNSOURCED: List = (nave) => [tailwind(), unsourced, nave()]

describe('AC-nave-beside-tailwind-03: with no plugin that works in visitors, a problem reads as it does without Tailwind', () => {
  it('AC-nave-beside-tailwind-03: one error, with the same text, order and position', async () => {
    const alone = await thrown(NAVE_ALONE, PROBLEM_SHEET)

    expect(alone.text).toContain('3 more in this stylesheet:')
    expect(await thrown(NAVE_FIRST, PROBLEM_SHEET)).toEqual(alone)
  })

  it('AC-nave-beside-tailwind-03: the same warnings in the same order, and the good atom of a rule expanded', async () => {
    const alone = await warned(NAVE_ALONE, PROBLEM_SHEET)
    const { css } = await through(listed(NAVE_FIRST, 'warn'), PROBLEM_SHEET)

    expect(alone).toHaveLength(4)
    expect(await warned(NAVE_FIRST, PROBLEM_SHEET)).toEqual(alone)
    expect(css).toMatch(/\.b \{\s*display: flex;\s*\}/)
  })

  it('AC-nave-beside-tailwind-03: nothing under ignore', async () => {
    for (const list of [NAVE_ALONE, NAVE_FIRST]) {
      const result = await through(listed(list, 'ignore'), PROBLEM_SHEET)
      expect(result.warnings()).toHaveLength(0)
    }
  })

  it('AC-nave-beside-tailwind-03: a plugin made with `prepare` counts as one that works in visitors', async () => {
    const css = `${TRIGGER}.a { @nave nope; }`

    expect(await warned(WITH_IDLE, css)).not.toEqual(await warned(NAVE_ALONE, css))
  })
})

const LOST = '@nave: Tailwind CSS removed this directive before Nave could expand it.'
const own = (text: string): string => `${LOST} Fix this first: ${text}`
const OTHER = `${LOST} Fix the other @nave problem in this rule first.`
const MOVE = `${LOST} Move it to a rule of its own, with no at-rule of another PostCSS plugin in or around it.`
const FLX = 'unknown atom "flx". Did you mean "flex"?'
const BLOCK = 'a directive with a {} block is not supported'
const OWN_ATOM = 'If it is an atom of your own, pass it in the extend option.'
const PARENT = '@nave must be the direct child of a CSS rule selector block'

/**
 * The `Available:` line today's text ends with.
 */
const { text: unhinted } = await thrown(NAVE_ALONE, '.a { @nave qqq; }')
const available = AVAILABLE + unhinted.split(AVAILABLE)[1]!

interface LostRow {
  readonly css: string
  readonly entries: readonly Entry[]
  readonly list: List
  readonly row: string
}

// Every stylesheet's first line is the import, so the source sits on line 2.
const ROWS: readonly LostRow[] = [
  {
    row: 'a',
    list: WITH_IDLE,
    css: '.a { @nave flx; }',
    entries: [{ at: [2, 6], text: own(FLX) }],
  },
  {
    row: 'a, the root replaced after Tailwind',
    list: SWAP_BEHIND,
    css: '.a { @nave flx; }',
    entries: [{ at: [2, 6], text: own(FLX) }],
  },
  {
    row: 'a, the root replaced ahead of Tailwind',
    list: SWAP_AHEAD,
    css: '.a { @nave flx; }',
    entries: [{ at: [2, 6], text: own(FLX) }],
  },
  { row: 'b', list: WITH_IDLE, css: '@nave flex;', entries: [{ at: [2, 1], text: own(PARENT) }] },
  {
    row: 'b, directly in @-webkit-keyframes',
    list: WITH_IDLE,
    css: '@-webkit-keyframes k { @nave flex; }',
    entries: [{ at: [2, 24], text: own(PARENT) }],
  },
  {
    row: 'b, directly in @keyframes',
    list: WITH_IDLE,
    css: '@keyframes k { @nave flex; }',
    entries: [{ at: [2, 16], text: own(PARENT) }],
  },
  {
    row: 'c',
    list: WITH_IDLE,
    css: '.a { @nave flx blockk; }',
    entries: [
      { at: [2, 6], text: own(`${FLX} Also: unknown atom "blockk". Did you mean "block"?`) },
    ],
  },
  {
    row: 'd',
    list: WITH_IDLE,
    css: '.a { @nave qqq zzz; }',
    entries: [
      {
        at: [2, 6],
        text: own(
          `unknown atom "qqq". ${OWN_ATOM} Also: unknown atom "zzz". ${OWN_ATOM}${available}`,
        ),
      },
    ],
  },
  {
    row: 'e',
    list: WITH_IDLE,
    css: '.a { @nave flex; @nave flx; }',
    entries: [
      { at: [2, 6], text: OTHER },
      { at: [2, 18], text: own(FLX) },
    ],
  },
  {
    row: 'f',
    list: WITH_IDLE,
    css: '.a { @nave flex; .b { @nave flx; } }',
    entries: [
      { at: [2, 6], text: OTHER },
      { at: [2, 23], text: own(FLX) },
    ],
  },
  {
    row: 'g',
    list: WITH_IDLE,
    css: '.a { @nave flex; @nave flex { color: red } }',
    entries: [
      { at: [2, 6], text: OTHER },
      { at: [2, 18], text: `@nave: ${BLOCK}` },
    ],
  },
  {
    row: 'h',
    list: WITH_WRITER,
    css: '.a { @mixin m; @nave flex; }',
    entries: [{ at: [2, 16], text: MOVE }],
  },
  {
    row: 'h, the other at-rule in a nested rule',
    list: WITH_WRITER,
    css: '.a { .b { @mixin m; } @nave flex; }',
    entries: [{ at: [2, 23], text: MOVE }],
  },
  {
    row: 'i',
    list: WITH_WRITER,
    css: '.a { @mixin m; @nave flx; }',
    entries: [{ at: [2, 16], text: own(FLX) }],
  },
  {
    row: 'j',
    list: WITH_WRITER,
    css: '.a { @mixin m; @nave flex; @nave flx; }',
    entries: [
      { at: [2, 16], text: OTHER },
      { at: [2, 28], text: own(FLX) },
    ],
  },
  {
    row: 'k',
    list: WITH_WRITER,
    css: '.a { @mixin m; @nave flex; }\n.b { @nave flx; }',
    entries: [
      { at: [2, 16], text: MOVE },
      { at: [3, 6], text: own(FLX) },
    ],
  },
  {
    row: 'l',
    list: WITH_IDLE,
    css: '.a { @nave qqq; }\n.b { @nave zzz; }\n.c { @nave flex; }',
    entries: [
      { at: [2, 6], text: own(`unknown atom "qqq". ${OWN_ATOM}${available}`) },
      { at: [3, 6], text: own(`unknown atom "zzz". ${OWN_ATOM}${available}`) },
    ],
  },
  {
    row: 'm',
    list: WITH_IDLE,
    css: '.a { @nave flex {} }',
    entries: [{ at: [2, 6], text: own(BLOCK) }],
  },
  {
    row: 'm, a comment in the block',
    list: WITH_IDLE,
    css: '.a { @nave flex { /* c */ } }',
    entries: [{ at: [2, 6], text: own(BLOCK) }],
  },
  {
    row: 'n',
    list: WITH_IDLE,
    css: '@define-mixin m { @nave flex; }',
    entries: [{ at: [2, 19], text: MOVE }],
  },
  {
    row: 'n, a style rule between the directive and the other at-rule',
    list: WITH_WRITER,
    css: '@define-mixin m { .x { @nave flx; } }',
    entries: [{ at: [2, 24], text: own(FLX) }],
  },
  {
    row: 'o',
    list: WITH_IDLE,
    css: '.a { @if $x { @nave flex; } @nave block; }',
    entries: [
      { at: [2, 15], text: MOVE },
      { at: [2, 29], text: MOVE },
    ],
  },
]
const TITLED = ROWS.map((row): [string, string, LostRow] => [row.row, row.css, row])

describe('AC-nave-beside-tailwind-04: a directive Tailwind removed is reported, with what to do about it', () => {
  it.each(TITLED)(
    'AC-nave-beside-tailwind-04: row %s: %j: each is one warning under warn',
    async (_row, css, { entries, list }) => {
      expect(await warned(list, TRIGGER + css)).toEqual(entries)
    },
  )

  it.each(TITLED)(
    'AC-nave-beside-tailwind-04: row %s: %j: all are one error under error',
    async (_row, css, { entries, list }) => {
      expect(await thrown(list, TRIGGER + css)).toEqual(reportOf(entries))
    },
  )

  it.each(TITLED)(
    'AC-nave-beside-tailwind-04: row %s: %j: nothing under ignore',
    async (_row, css, { list }) => {
      const result = await through(listed(list, 'ignore'), TRIGGER + css)

      expect(result.warnings()).toHaveLength(0)
    },
  )

  it.each(TITLED)(
    'AC-nave-beside-tailwind-04: row %s: %j: each is printed once under Turbopack',
    async (_row, css, { entries, list }) => {
      vi.stubEnv('TURBOPACK', '1')
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const from = absentSheet()

      expect(await warned(list, TRIGGER + css, { from })).toEqual([])
      expect(warn.mock.calls.map(([line]) => String(line))).toEqual(
        entries.map(({ at, text }) => `${from}:${at.join(':')}: ${text}`),
      )
    },
  )

  it('AC-nave-beside-tailwind-04: row l: the clean rule beside the two is expanded, and the report has one Available line, last', async () => {
    const { css } = ROWS.find(({ row }) => row === 'l')!
    const result = await through(listed(WITH_IDLE, 'warn'), TRIGGER + css)
    const { text } = await thrown(WITH_IDLE, TRIGGER + css)
    const lines = text.split('\n')

    expect(result.css).toContain('display: flex')
    expect(lines.filter((line) => line.startsWith('Available: '))).toHaveLength(1)
    expect(lines.at(-1)).toMatch(/^Available: /)
  })

  it('AC-nave-beside-tailwind-04: control: a stylesheet with no problem raises nothing', async () => {
    expect(await warned(NAVE_FIRST, `${TRIGGER}.a { @nave flex; }`)).toEqual([])
    expect(await warned(WITH_IDLE, `${TRIGGER}.a { @nave flex; }`)).toEqual([])
  })

  it('AC-nave-beside-tailwind-04: control: a stylesheet Tailwind leaves alone gives today’s text', async () => {
    expect(await warned(WITH_IDLE, '.a { @nave flx; }')).toEqual([
      { at: [1, 12], text: `@nave: ${FLX}` },
    ])
  })

  // Tailwind compiles such a stylesheet, finds nothing of its own in it and leaves it as it is.
  it('AC-nave-beside-tailwind-04: control: a directive still there after Tailwind ran is left to the visit', async () => {
    const remote = "@import url('https://example.com/x.css');\n"
    const result = await through(
      listed(WITH_WRITER, 'warn'),
      `${remote}.a { @mixin m; @nave flex; }`,
    )

    expect(await warned(WITH_IDLE, `${remote}.a { @nave flx; }`)).toEqual([
      { at: [2, 12], text: `@nave: ${FLX}` },
    ])
    expect(result.warnings()).toHaveLength(0)
    expect(result.css).toContain('display: flex')
  })

  it('AC-nave-beside-tailwind-04: control: a rule another plugin removes on purpose is not reported', async () => {
    expect(await warned(WITH_STRIP, '.dead { @nave flx; }')).toEqual([])
  })
})

/**
 * One document holding a root for each of `sheets`, all from one file, as a syntax that reads the
 * `<style>` blocks of an HTML file gives.
 */
function documentOf(...sheets: readonly string[]): Document {
  const document = postcss.document()
  const from = absentSheet()
  for (const css of sheets) document.append(postcss.parse(css, { from }))
  return document
}

describe('AC-nave-beside-tailwind-03 and -04: each root of a document has its problems reported', () => {
  const sheets = [`${TRIGGER}.a { @nave flx; }`, `${TRIGGER}.b { @nave blockk; }`] as const
  const BLOCKK = 'unknown atom "blockk". Did you mean "block"?'

  it.each([
    {
      column: 12,
      list: NAVE_FIRST,
      row: '03',
      texts: [`@nave: ${FLX}`, `@nave: ${BLOCKK}`],
      what: 'no plugin that works in visitors',
    },
    {
      column: 6,
      list: WITH_IDLE,
      row: '04',
      texts: [own(FLX), own(BLOCKK)],
      what: 'a plugin that works in visitors',
    },
  ])(
    'AC-nave-beside-tailwind-$row: two roots, $what: two reports',
    async ({ column, list, texts }) => {
      const entries = texts.map((text): Entry => ({ at: [2, column], text }))
      const warnings = await through(listed(list, 'warn'), documentOf(...sheets))
      const error = await rejectionOf(through(listed(list, 'error'), documentOf(...sheets)))

      expect(warnings.warnings().map(({ text }) => text)).toEqual(texts)
      expect((error as CssSyntaxError).reason).toBe(reportOf(entries).text)
    },
  )
})

const LAST =
  '@nave: Tailwind CSS removed this directive before Nave could expand it. List @navecss/core/postcss before @tailwindcss/postcss in your PostCSS config.'

/**
 * Entries that all carry the text for the wrong order.
 */
const lastAt = (...places: (readonly [number, number])[]): Entry[] =>
  places.map((at) => ({ at, text: LAST }))

const WORD_ONLY = String.raw`/* @nave x; */ .a { content: "@nave x;" } .\@nave { color: red }`

describe('AC-nave-beside-tailwind-05: Nave listed after Tailwind is reported, and only then', () => {
  it('AC-nave-beside-tailwind-05: row a: each lost directive is reported where it is, once', async () => {
    const entries = lastAt([3, 3], [6, 3])

    expect(await warned(NAVE_LAST, LOST_SHEET)).toEqual(entries)
    expect(await thrown(NAVE_LAST, LOST_SHEET)).toEqual(reportOf(entries))
    const ignored = await through(listed(NAVE_LAST, 'ignore'), LOST_SHEET)
    expect(ignored.warnings()).toHaveLength(0)
  })

  it('AC-nave-beside-tailwind-05: row a: each is printed once under Turbopack', async () => {
    vi.stubEnv('TURBOPACK', '1')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const from = absentSheet()

    expect(await warned(NAVE_LAST, LOST_SHEET, { from })).toEqual([])
    expect(warn.mock.calls.map(([line]) => String(line))).toEqual([
      `${from}:3:3: ${LAST}`,
      `${from}:6:3: ${LAST}`,
    ])
  })

  it('AC-nave-beside-tailwind-05: row b: a Nave plugin ahead of Tailwind expands it, and the one behind says nothing', async () => {
    const css = `${TRIGGER}.a { @nave flex; }`
    const result = await through(listed(NAVE_AROUND, 'warn'), css)

    expect(result.css).toContain('display: flex')
    expect(result.warnings()).toHaveLength(0)
  })

  it('AC-nave-beside-tailwind-05: row c: the word in a comment, a string or a selector is not a directive', async () => {
    expect(await warned(NAVE_LAST, TRIGGER + WORD_ONLY)).toEqual([])
  })

  it('AC-nave-beside-tailwind-05: row d: a directive beside those words is reported alone', async () => {
    expect(await warned(NAVE_LAST, `${TRIGGER}${WORD_ONLY}\n.b { @nave flex; }`)).toEqual(
      lastAt([3, 6]),
    )
  })

  it('AC-nave-beside-tailwind-05: row e: a stylesheet Tailwind leaves alone is expanded', async () => {
    const result = await through(listed(NAVE_LAST, 'warn'), '.a { @nave flex; }')

    expect(result.css).toBe('.a { display: flex; }')
    expect(result.warnings()).toHaveLength(0)
  })

  it('AC-nave-beside-tailwind-05: row f: a source map puts the place in the source', async () => {
    const ahead = `${TRIGGER}.a {\n  `
    const css = `${ahead}@nave flex;\n}`
    const prev = inlineMap(mapInto(['/src/app.scss'], 0, {}, ahead))
    const error = await rejectionOf(through(listed(NAVE_LAST, 'error'), css + prev))

    expect(error).toMatchObject({ file: '/src/app.scss', line: 7, column: 3, reason: LAST })
  })

  it('AC-nave-beside-tailwind-05: row g: the stylesheet is read by the syntax the list uses', async () => {
    const css = `${TRIGGER}// @nave x;\n.a { @nave flex; }`

    expect(await warned(NAVE_LAST, css, { syntax: LINE_COMMENTS })).toEqual(lastAt([3, 6]))
  })

  it('AC-nave-beside-tailwind-05: row h: a lost directive is reported beside one with a block, which Tailwind keeps', async () => {
    const css = `${TRIGGER}.b { @nave flex { color: red } }\n.a { @nave flex; }`
    const report = await thrown(NAVE_LAST, css)

    expect(report.at).toEqual([3, 6])
    expect(report.text).toBe(`${LAST}\n1 more in this stylesheet:\n2:6: ${BLOCK}`)
  })

  it('AC-nave-beside-tailwind-05: row i: one with an empty block is lost too', async () => {
    expect(await warned(NAVE_LAST, `${TRIGGER}.a { @nave flex {} }`)).toEqual(lastAt([2, 6]))
  })

  it('AC-nave-beside-tailwind-05: row b: prune’s plugin ahead of Tailwind is a Nave plugin, and the one behind says nothing', async () => {
    expect(await warned(PRUNE_FIRST, `${TRIGGER}.a { @nave flex; }`)).toEqual([])
  })

  it('AC-nave-beside-tailwind-05: a directive is reported when only another plugin gave Tailwind something to compile', async () => {
    expect(await warned(BEHIND_THEME, '.a { @nave flex; }')).toEqual(lastAt([1, 6]))
  })

  it('AC-nave-beside-tailwind-05: the stylesheet is read by the parser the list uses', async () => {
    const css = `${TRIGGER}// @nave x;\n.a { @nave flex; }`

    expect(await warned(NAVE_LAST, css, { parser: LINE_COMMENTS })).toEqual(lastAt([3, 6]))
  })

  it('AC-nave-beside-tailwind-05: a root with no source gives no report and no throw', async () => {
    expect(await warned(BEHIND_UNSOURCED, LOST_SHEET)).toEqual([])
  })

  it('AC-nave-beside-tailwind-05: the stylesheet is read by a parser given as a function', async () => {
    const css = `${TRIGGER}// @nave x;\n.a { @nave flex; }`

    expect(await warned(NAVE_LAST, css, { parser: LINE_COMMENTS.parse! })).toEqual(lastAt([3, 6]))
  })

  it('AC-nave-beside-tailwind-05: a stylesheet whose text cannot be read again gives no report and no throw', async () => {
    const root = postcss.parse(TRIGGER, { from: absentSheet() })
    ;(root.source!.input as { css: string }).css = '.a { @nave flex;'
    const result = await postcss(listed(NAVE_LAST, 'warn')).process(root, {
      from: root.source!.input.file!,
    })

    expect(result.warnings()).toHaveLength(0)
  })
})
