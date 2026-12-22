/**
 * AC-directive-core-17, AC-directive-core-47: where the PostCSS plugin says a problem is, in the
 * cases PostCSS's own frame gets wrong or cannot make: a node read from another file than the
 * entry, a previous source map that names no file for the position, and problems whose order in
 * the stylesheet is not the order of their line numbers.
 */
import postcss, { type AcceptedPlugin, type CssSyntaxError, type Root } from 'postcss'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { NavePluginOptions } from '../src/postcss.ts'

import { MappingsBuilder } from '../src/directive/source-map.ts'
import { isOrderWarning, navePlugin } from '../src/postcss.ts'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

interface RunOptions {
  readonly before?: readonly AcceptedPlugin[]
  readonly from?: string
  readonly options?: NavePluginOptions
  readonly prev?: object | string
}

function processed(
  css: string | Root,
  run: RunOptions = {},
): ReturnType<postcss.Processor['process']> {
  const { before = [], from = '/proj/compiled.css', options, prev } = run
  return postcss([...before, navePlugin(options)]).process(css, {
    from,
    ...(prev && { map: { inline: false, prev } }),
  })
}

/**
 * `text` with its `Available:` line shortened to its prefix.
 */
function linesOf(text: string): string[] {
  return text.split('\n').map((line) => (line.startsWith('Available: ') ? 'Available:' : line))
}

async function failure(css: string | Root, run: RunOptions = {}): Promise<CssSyntaxError> {
  try {
    await processed(css, run)
  } catch (error) {
    return error as CssSyntaxError
  }
  throw new Error('the stylesheet was expected to fail')
}

/**
 * What the plugin prints to the terminal for `css` under Turbopack with `onUnknown: 'warn'`.
 */
async function printed(css: string | Root, run: RunOptions = {}): Promise<string[]> {
  vi.stubEnv('TURBOPACK', '1')
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const result = await processed(css, { ...run, options: { onUnknown: 'warn' } })
  expect(result.warnings()).toEqual([])
  return warn.mock.calls.map(([text]) => String(text))
}

/**
 * How PostCSS frames each warning it was given for `css` with `onUnknown: 'warn'`.
 */
async function raised(css: string | Root, run: RunOptions = {}): Promise<string[]> {
  const result = await processed(css, { ...run, options: { onUnknown: 'warn' } })
  return result.warnings().map(String)
}

/**
 * The unknown atoms a report names, in the order it names them.
 */
function named(error: CssSyntaxError): string[] {
  return error.reason
    .matchAll(/unknown atom "([^"]+)"/g)
    .map(([, name]) => name!)
    .toArray()
}

const ONE_PROBLEM = '.x {\n  @nave flx;\n}'

/**
 * A previous map with one segment, at the name in `ONE_PROBLEM` (or after `ahead`), into `sourceIndex`.
 */
function mapInto(
  sources: readonly unknown[],
  sourceIndex: number,
  extra: object = {},
  ahead = '.x {\n  @nave ',
): object {
  const builder = new MappingsBuilder()
  builder.advance(ahead)
  builder.mark({ line: 7, column: 2, sourceIndex })
  return { version: 3, sources, names: [], mappings: builder.toMappings(), ...extra }
}

function inlineMap(map: object): string {
  const json = Buffer.from(JSON.stringify(map)).toString('base64')
  return `\n/*# sourceMappingURL=data:application/json;base64,${json} */`
}

const FLX = '@nave: unknown atom "flx". Did you mean "flex"?'
const NOTE = '(position in /proj/compiled.css as processed; the source map names no file for it)'
// eslint-disable-next-line unicorn/no-null -- the source map format writes an unnamed source as null
const UNNAMED = null

/**
 * The previous maps that reach the problem and name no file for it.
 */
const NAMELESS: readonly (readonly [string, object])[] = [
  ['lists the source as null', mapInto([UNNAMED], 0)],
  ['lists the source as null under a sourceRoot', mapInto([UNNAMED], 0, { sourceRoot: 'src' })],
  ['lists a null source beside a named one', mapInto(['a.scss', UNNAMED], 1)],
  [
    'lists the source as null in a section',
    { version: 3, sections: [{ offset: { line: 0, column: 0 }, map: mapInto([UNNAMED], 0) }] },
  ],
  ['points past the end of its sources', mapInto(['a.scss'], 1)],
]

/**
 * `a.css` with the rules of `b.css` inlined after its own, each file read with its own Input, as
 * `postcss-import` does it.
 */
function inlined(a: string, b: string, entry = '/proj/a.css'): Root {
  const root = postcss.parse(a, { from: entry })
  root.append(postcss.parse(b, { from: '/proj/b.css' }).nodes)
  return root
}

describe('AC-directive-core-17: under Turbopack a problem is framed in the file its node was read from', () => {
  const B = '.b {\n  color: red;\n}\n.c {\n  @nave interactve;\n}\n'

  it('names the imported file, not the entry', async () => {
    const lines = await printed(inlined('.a {\n  @nave flx;\n}\n', B), { from: '/proj/a.css' })

    expect(lines).toEqual([
      `/proj/a.css:2:9: ${FLX}`,
      '/proj/b.css:5:9: @nave: unknown atom "interactve". Did you mean "interactive"?',
    ])
  })

  it('spells the entry file as the host passed it, which Turbopack does relative to the app', async () => {
    const root = inlined('.a {\n  @nave flx;\n}\n', B, 'app/a.css')

    expect(await printed(root, { from: 'app/a.css' })).toEqual([
      `app/a.css:2:9: ${FLX}`,
      '/proj/b.css:5:9: @nave: unknown atom "interactve". Did you mean "interactive"?',
    ])
  })

  it('names no file for a node read from text no file was given for', async () => {
    const root = postcss.parse('.a {\n  color: red;\n}\n', { from: '/proj/a.css' })
    root.append(postcss.parse(ONE_PROBLEM).nodes)

    expect(await printed(root, { from: '/proj/a.css' })).toEqual([`<css input>:2:9: ${FLX}`])
  })
})

describe.each(NAMELESS)(
  'AC-directive-core-17: a previous source map that %s places the problem in the processed file',
  (_name, prev) => {
    it.each([
      ['as a JSON string', JSON.stringify(prev), ONE_PROBLEM],
      ['as an inline comment', undefined, `${ONE_PROBLEM}${inlineMap(prev)}`],
    ])('in the error and the warning, handed over %s', async (_form, handed, css) => {
      const run = handed === undefined ? {} : { prev: handed }
      const text = `postcss-nave: /proj/compiled.css:2:9: ${FLX}\n${NOTE}`

      const error = await failure(css, run)
      expect(error.message).toBe(text)
      expect(await raised(css, run)).toEqual([text])
    })

    it('in the error', async () => {
      const error = await failure(ONE_PROBLEM, { prev })

      expect(error.name).toBe('CssSyntaxError')
      expect(error).toMatchObject({ file: '/proj/compiled.css', line: 2, column: 9 })
      expect(error.message).toBe(`postcss-nave: /proj/compiled.css:2:9: ${FLX}\n${NOTE}`)
    })

    it('in the PostCSS warning', async () => {
      expect(await raised(ONE_PROBLEM, { prev })).toEqual([
        `postcss-nave: /proj/compiled.css:2:9: ${FLX}\n${NOTE}`,
      ])
    })

    it('in the line printed under Turbopack', async () => {
      expect(await printed(ONE_PROBLEM, { prev })).toEqual([
        `/proj/compiled.css:2:9: ${FLX}\n${NOTE}`,
      ])
    })
  },
)

describe('AC-directive-core-17: an extend atom that cannot be expanded', () => {
  it.each([
    ['lists the source as null', mapInto([UNNAMED], 0, {}, '.x {\n  ')],
    ['points past the end of its sources', mapInto(['a.scss'], 1, {}, '.x {\n  ')],
  ])('keeps its own text, in the processed file, when the map %s', async (_name, prev) => {
    const extend = { flx: { pseudos: { ':hover': { color: 'red' } } } }
    for (const onUnknown of ['error', 'warn', 'ignore'] as const) {
      const options = { extend, onUnknown } as unknown as NavePluginOptions
      const error = await failure(ONE_PROBLEM, { options, prev })

      expect(error.reason).toBe(
        `@nave: atom "flx" is registered without a declarations object\n${NOTE}`,
      )
      expect(error).toMatchObject({ file: '/proj/compiled.css', line: 2, column: 3 })

      vi.stubEnv('TURBOPACK', '1')
      const underTurbopack = await failure(ONE_PROBLEM, { options, prev })
      expect(underTurbopack.message).toBe(error.message)
      vi.unstubAllEnvs()
    }
  })

  it('names a source file that is really called null, with no note', async () => {
    const extend = { flx: { pseudos: { ':hover': { color: 'red' } } } }
    const error = await failure(ONE_PROBLEM, {
      options: { extend } as unknown as NavePluginOptions,
      prev: mapInto(['null'], 0, {}, '.x {\n  '),
    })

    expect(error.message).toBe(
      'postcss-nave: /proj/null:7:3: @nave: atom "flx" is registered without a declarations object',
    )
  })
})

describe('AC-directive-core-17: an order warning in a place the map names no file for', () => {
  const ORDER = '.x {\n  @nave hideDesktopUp;\n  display: flex;\n}'

  it.each([
    ['lists the source as null', mapInto([UNNAMED], 0, {}, '.x {\n  @nave hideDesktopUp;\n  ')],
    [
      'points past the end of its sources',
      mapInto(['a.scss'], 1, {}, '.x {\n  @nave hideDesktopUp;\n  '),
    ],
  ])('says so on both paths when the map %s', async (_name, prev) => {
    // PostCSS itself fails on a source past the end when it writes such a node to the output map.
    const emptier = {
      postcssPlugin: 'emptier',
      OnceExit(root: Root) {
        root.removeAll()
      },
    }
    const [warning] = await raised(ORDER, { before: [emptier], prev })
    const [line] = await printed(ORDER, { before: [emptier], prev })
    vi.unstubAllEnvs()

    expect(warning).toMatch(/^postcss-nave: \/proj\/compiled\.css:3:3: @nave: display: flex comes/)
    expect(warning!.split('\n').at(-1)).toBe(NOTE)
    expect(`postcss-nave: ${line}`).toBe(warning)

    const result = await processed(ORDER, { before: [emptier], prev })
    expect(result.warnings().map((raisedWarning) => isOrderWarning(raisedWarning))).toEqual([true])
  })

  it('names a source file that is really called null, with no note', async () => {
    const prev = mapInto(['null'], 0, {}, '.x {\n  @nave hideDesktopUp;\n  ')
    const [warning] = await raised(ORDER, { prev })
    const [line] = await printed(ORDER, { prev })

    expect(warning).toMatch(/^postcss-nave: \/proj\/null:7:3: @nave: display: flex comes/)
    expect(warning).not.toContain('as processed')
    expect(`postcss-nave: ${line}`).toBe(warning)
  })
})

describe('AC-directive-core-17: the note and the maps that do name a file', () => {
  it('puts the note ahead of the Available: line, which stays last', async () => {
    const css = ONE_PROBLEM.replace('flx', 'fancyShadow')
    const run = { prev: mapInto([UNNAMED], 0) }
    const error = await failure(css, run)
    const [warning] = await raised(css, run)
    const [line] = await printed(css, run)

    for (const text of [error.reason, warning!, line!]) {
      expect(linesOf(text).slice(1)).toEqual([NOTE, 'Available:'])
    }
  })

  it('still names a source file that is really called null', async () => {
    const prev = mapInto(['null'], 0)
    const error = await failure(ONE_PROBLEM, { prev })

    expect(error.message).toBe(`postcss-nave: /proj/null:7:3: ${FLX}`)
    expect(await raised(ONE_PROBLEM, { prev })).toEqual([error.message])
    expect(await printed(ONE_PROBLEM, { prev })).toEqual([`/proj/null:7:3: ${FLX}`])
  })

  it('names the imported file in the frame and the note when the map is that file’s', async () => {
    const root = postcss.parse('.a {\n  color: red;\n}\n', { from: '/proj/a.css' })
    const map = { inline: false, prev: mapInto([UNNAMED], 0) }
    root.append(postcss.parse(ONE_PROBLEM, { from: '/proj/b.css', map }).nodes)
    const text = `/proj/b.css:2:9: ${FLX}\n${NOTE.replace('compiled', 'b')}`

    expect(await raised(root.clone(), { from: '/proj/a.css' })).toEqual([`postcss-nave: ${text}`])
    expect(await printed(root, { from: '/proj/a.css' })).toEqual([text])
  })

  it('spells the entry file in the note as the line it follows does', async () => {
    const run = { from: 'app/globals.css', prev: mapInto([UNNAMED], 0) }

    expect(await printed(ONE_PROBLEM, run)).toEqual([
      `app/globals.css:2:9: ${FLX}\n${NOTE.replace('/proj/compiled', 'app/globals')}`,
    ])
  })

  it.each([
    ['with no previous map', {}],
    [
      'the previous map does not cover',
      { prev: { version: 3, sources: ['a.scss'], names: [], mappings: 'AAAA' } },
    ],
  ])('prints no note for a lone problem %s', async (_name, run) => {
    const text = `/proj/compiled.css:2:9: ${FLX}`

    const error = await failure(ONE_PROBLEM, run)
    expect(error.message).toBe(`postcss-nave: ${text}`)
    expect(await raised(ONE_PROBLEM, run)).toEqual([`postcss-nave: ${text}`])
    expect(await printed(ONE_PROBLEM, run)).toEqual([text])
  })

  it('keeps the mapped place when only the end of the directive has no file', async () => {
    const css = '.x {\n  @nave;\n}'
    const builder = new MappingsBuilder()
    builder.advance('.x {\n  ')
    builder.mark({ line: 7, column: 2, sourceIndex: 0 })
    builder.advance('@nave;')
    builder.mark({ line: 7, column: 8, sourceIndex: 1 })
    const prev = { version: 3, sources: ['a.scss'], names: [], mappings: builder.toMappings() }

    expect(await failure(css, { prev })).toMatchObject({ file: '/proj/a.scss', line: 7, column: 3 })
    expect(await raised(css, { prev })).toEqual([
      expect.stringContaining('postcss-nave: /proj/a.scss:7:3: @nave'),
    ])
  })

  it('hands PostCSS the directive itself when PostCSS can place it', async () => {
    const result = await processed(ONE_PROBLEM, {
      options: { onUnknown: 'warn' },
      prev: mapInto(['a.scss'], 0),
    })
    const [warning] = result.warnings()

    expect(Object.hasOwn(warning!.node, 'params')).toBe(true)
    expect(String(warning)).toBe(`postcss-nave: /proj/a.scss:7:3: ${FLX}`)
  })
})

const TWO = '.a {\n  @nave flx;\n}\n.b {\n  @nave hiden;\n}\n'
const HIDEN = 'unknown atom "hiden". Did you mean "hidden"?'
const COVERS_NEITHER = { version: 3, sources: ['a.scss'], names: [], mappings: 'AAAA' }

/**
 * A previous map over `TWO` that puts its two problems in the sources given; an `undefined` one
 * is left out of the map.
 */
function mapOfTwo(sources: readonly unknown[], first: number, second?: number): object {
  const builder = new MappingsBuilder()
  builder.advance('.a {\n  @nave ')
  builder.mark({ line: 7, column: 2, sourceIndex: first })
  builder.advance('flx;\n}\n.b {\n  @nave ')
  if (second !== undefined) builder.mark({ line: 9, column: 4, sourceIndex: second })
  return { version: 3, sources, names: [], mappings: builder.toMappings() }
}

describe('AC-directive-core-47: a report where the map names no file for some problems', () => {
  it.each([
    [
      'prints the note once, last, when no problem has a file, one null and one past the end',
      mapOfTwo([UNNAMED], 0, 1),
      [`/proj/compiled.css:2:9: ${FLX}`, '1 more in this stylesheet:', `5:9: ${HIDEN}`, NOTE],
    ],
    [
      'puts the first problem’s note under it when the second has a file',
      mapOfTwo([UNNAMED, 'a.scss'], 0, 1),
      [
        `/proj/compiled.css:2:9: ${FLX}`,
        NOTE,
        '1 more in this stylesheet:',
        `/proj/a.scss:9:5: ${HIDEN}`,
      ],
    ],
    [
      'names the processed file for the second when only the first has a file',
      mapOfTwo(['a.scss', UNNAMED], 0, 1),
      [
        `/proj/a.scss:7:3: ${FLX}`,
        '1 more in this stylesheet:',
        `/proj/compiled.css:5:9: ${HIDEN}`,
        NOTE,
      ],
    ],
    [
      'gives each its own reason when the map does not cover the second',
      mapOfTwo([UNNAMED], 0),
      [
        `/proj/compiled.css:2:9: ${FLX}`,
        NOTE,
        '1 more in this stylesheet:',
        `/proj/compiled.css:5:9: ${HIDEN}`,
        '(position in /proj/compiled.css as processed; the source map does not cover it)',
      ],
    ],
    [
      'prints no note when the map covers neither',
      COVERS_NEITHER,
      [`/proj/compiled.css:2:9: ${FLX}`, '1 more in this stylesheet:', `5:9: ${HIDEN}`],
    ],
    [
      'tells a file really called null from a null source in the same map',
      mapOfTwo(['null', UNNAMED], 0, 1),
      [
        `/proj/null:7:3: ${FLX}`,
        '1 more in this stylesheet:',
        `/proj/compiled.css:5:9: ${HIDEN}`,
        NOTE,
      ],
    ],
  ])('%s', async (_name, prev, lines) => {
    const error = await failure(TWO, { prev })

    expect(error.message.split('\n')).toEqual([`postcss-nave: ${lines[0]}`, ...lines.slice(1)])
  })

  it('gives each of two warnings its own note', async () => {
    const prev = mapOfTwo([UNNAMED], 0, 1)
    const lines = [
      `/proj/compiled.css:2:9: ${FLX}\n${NOTE}`,
      `/proj/compiled.css:5:9: @nave: ${HIDEN}\n${NOTE}`,
    ]

    expect(await raised(TWO, { prev })).toEqual(lines.map((line) => `postcss-nave: ${line}`))
    expect(await printed(TWO, { prev })).toEqual(lines)
  })
})

describe('AC-directive-core-16: the report follows the order of the stylesheet, not of the line numbers', () => {
  it('is positioned at the first problem when an imported file’s comes later on a lower line', async () => {
    const error = await failure(
      inlined('.z {\n  color: red;\n}\n\n.a {\n  @nave flx;\n}\n', '.c {\n  @nave hiden;\n}\n'),
      { from: '/proj/a.css' },
    )

    expect(error).toMatchObject({ file: '/proj/a.css', line: 6, column: 9 })
    expect(named(error)).toEqual(['flx', 'hiden'])
  })

  it('reads a rule, the rules nested in it and its at-rules top to bottom', async () => {
    const css =
      '.a { @nave flex flx; @media print { @nave hiden; } &:hover { @nave truncte; } @nave srOnlyy; }\n' +
      '@media print { @nave gap2; .b { @nave flex interactve; @nave hiden; } }'

    const error = await failure(css)

    expect(named(error)).toEqual(['flx', 'truncte', 'srOnlyy', 'interactve', 'hiden'])
    expect(error.reason.match(/^\d+:\d+: /gm)).toEqual([
      '1:37: ',
      '1:68: ',
      '1:85: ',
      '2:16: ',
      '2:44: ',
      '2:62: ',
    ])
  })

  it('puts a directive a plugin adds during the visit where it was added', async () => {
    let hasAdded = false
    const adder = {
      postcssPlugin: 'adder',
      Rule(rule: postcss.Rule) {
        if (hasAdded || rule.selector !== '.b') return
        hasAdded = true
        rule.prepend(postcss.atRule({ name: 'nave', params: 'hiden' }))
      },
    }
    const error = await failure('.a { @nave flx; }\n.b { @nave truncte; }\n.c { @nave srOnlyy; }', {
      before: [adder],
    })

    expect(named(error)).toEqual(['flx', 'hiden', 'truncte', 'srOnlyy'])
  })
})
