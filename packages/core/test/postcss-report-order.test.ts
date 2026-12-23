/**
 * AC-directive-core-47: under PostCSS, the folded report and the order warnings of one rule
 * follow the stylesheet, top to bottom, never the line numbers, which say nothing across two
 * files or about a node a plugin added or moved.
 */
import postcss, {
  type AcceptedPlugin,
  type CssSyntaxError,
  type Declaration,
  type Root,
  type Rule,
} from 'postcss'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { navePlugin } from '../src/postcss.ts'
import { failure, inlined, processed } from './helpers/postcss-problem.ts'

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

/**
 * The unknown atoms a report names, in the order it names them.
 */
function named(error: CssSyntaxError): string[] {
  return error.reason
    .matchAll(/unknown atom "([^"]+)"/g)
    .map(([, name]) => name!)
    .toArray()
}

const THREE = '.a { @nave flx; }\n.b { @nave truncte; }\n.c { @nave hiden; }'
const FLX = 'unknown atom "flx". Did you mean "flex"?'
const TRUNCTE = 'unknown atom "truncte". Did you mean "truncate"?'
const HIDEN = 'unknown atom "hiden". Did you mean "hidden"?'
const GAP = 'unknown atom "gapp2". Did you mean "gap"?'
const NO_MAP = '(position in /proj/x.css as processed; no source map)'

/**
 * A plugin that runs `change` on the stylesheet before any rule is visited.
 */
function ahead(change: (root: Root) => void): AcceptedPlugin {
  return { postcssPlugin: 'ahead', Once: change }
}

function addedDirective(): postcss.AtRule {
  return postcss.atRule({ name: 'nave', params: 'gapp2' })
}

async function reportOf(before: readonly AcceptedPlugin[]): Promise<CssSyntaxError> {
  return failure(THREE, { from: '/proj/x.css', before })
}

describe('AC-directive-core-47: the report follows the order of the stylesheet, not of the line numbers', () => {
  it('lists an unchanged stylesheet top to bottom, in the bytes it always had', async () => {
    const error = await reportOf([])

    expect(error.message).toBe(
      `postcss-nave: /proj/x.css:1:12: @nave: ${FLX}\n2 more in this stylesheet:\n` +
        `2:12: ${TRUNCTE}\n3:12: ${HIDEN}`,
    )
  })

  it('lists a rule a plugin moved where it now sits', async () => {
    const error = await reportOf([ahead((root) => void root.append(root.first))])

    expect(error).toMatchObject({ file: '/proj/x.css', line: 2, column: 12 })
    expect(error.message).toBe(
      `postcss-nave: /proj/x.css:2:12: @nave: ${TRUNCTE}\n2 more in this stylesheet:\n` +
        `3:12: ${HIDEN}\n1:12: ${FLX}`,
    )
  })

  it('lists a directive added with no source where it was added', async () => {
    const append = ahead((root) => void (root.first as Rule).append(addedDirective()))

    const error = await reportOf([append])

    expect(error.message.split('\n')).toEqual([
      `postcss-nave: /proj/x.css:1:12: @nave: ${FLX}`,
      NO_MAP,
      '3 more in this stylesheet:',
      `<css input>: ${GAP}`,
      `/proj/x.css:2:12: ${TRUNCTE}`,
      NO_MAP,
      `/proj/x.css:3:12: ${HIDEN}`,
      NO_MAP,
    ])
  })

  it.each([
    ['appended', '/proj/a.css', 6, ['flx', 'truncte']],
    ['prepended', '/proj/b.css', 2, ['truncte', 'flx']],
  ] as const)(
    'frames the first problem of the tree when another file’s nodes are %s',
    async (how, file, line, names) => {
      const a = postcss.parse('.z {\n  color: red;\n}\n\n.a {\n  @nave flx;\n}\n', {
        from: '/proj/a.css',
      })
      const b = postcss.parse('.c {\n  @nave truncte;\n}\n', { from: '/proj/b.css' })
      if (how === 'appended') a.append(b.nodes)
      else a.prepend(b.nodes)

      const error = await failure(a, { from: '/proj/a.css' })

      expect(error).toMatchObject({ file, line, column: 9 })
      expect(named(error)).toEqual(names)
    },
  )

  it('lists last a directive added to a rule that was already expanded', async () => {
    let hasAdded = false
    const late: AcceptedPlugin = {
      postcssPlugin: 'late',
      Rule(rule) {
        if (hasAdded || rule.selector !== '.c') return
        hasAdded = true
        ;(rule.root().first as Rule).append(addedDirective())
      },
    }

    const error = await reportOf([late])

    expect(named(error)).toEqual(['flx', 'truncte', 'hiden', 'gapp2'])
  })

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
    const adder: AcceptedPlugin = {
      postcssPlugin: 'adder',
      Rule(rule) {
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

/**
 * The order warning for `display: <value>` after `hideDesktopUp`.
 */
function comesAfter(value: string): string {
  return (
    `@nave: display: ${value} comes after "hideDesktopUp", so under @media (width >= 75em) ` +
    `display is ${value}, not none. To let "hideDesktopUp" win, move display: ${value} above ` +
    'the directive. If it is meant to win, mark the directive that names "hideDesktopUp": ' +
    '`@nave /* nave-allow-override: display */ hideDesktopUp;`'
  )
}

/**
 * The declaration `display: <value>` as read from `file` at `line`, column 3.
 */
function readAt(file: string, line: number): NonNullable<Declaration['source']> {
  const css = `${'\n'.repeat(line - 2)}x {\n  color: red;\n}`
  const rule = postcss.parse(css, { from: file }).first as Rule
  return rule.first!.source!
}

/**
 * Gives the three declarations of the rule their own origins: `a.css`, none, and `b.css`.
 */
const split = ahead((root) => {
  const [, flex, inline, grid] = (root.first as Rule).nodes
  flex!.source = readAt('/proj/a.css', 7)
  delete inline!.source
  grid!.source = readAt('/proj/b.css', 2)
})

const THREE_ORDERS =
  '.x {\n  @nave hideDesktopUp;\n  display: flex;\n  display: inline-flex;\n  display: grid;\n}'

describe('AC-directive-core-47: the order warnings of one rule follow the stylesheet', () => {
  const run = { from: '/proj/x.css', before: [split] }

  it('raises them in the order of the declarations they sit on', async () => {
    const result = await processed(THREE_ORDERS, run)

    expect(result.warnings().map(String)).toEqual([
      `postcss-nave: /proj/a.css:7:3: ${comesAfter('flex')}`,
      `<css input>: ${comesAfter('inline-flex')}`,
      `postcss-nave: /proj/b.css:2:3: ${comesAfter('grid')}`,
    ])
  })

  it('prints them in that order under Turbopack', async () => {
    vi.stubEnv('TURBOPACK', '1')
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    await postcss([split, navePlugin()]).process(THREE_ORDERS, { from: '/proj/x.css' })

    expect(warn.mock.calls.map(([text]) => String(text))).toEqual([
      `/proj/a.css:7:3: ${comesAfter('flex')}`,
      comesAfter('inline-flex'),
      `/proj/b.css:2:3: ${comesAfter('grid')}`,
    ])
  })

  it('raises the warning of a nested rule ahead of a later one of the rule around it', async () => {
    const css =
      '.a {\n  &:hover { @nave hideDesktopUp; display: flex; }\n  @nave hideDesktopUp;\n  display: grid;\n}'

    const result = await processed(css, { from: '/proj/x.css' })

    expect(result.warnings().map((warning) => [warning.line, warning.column])).toEqual([
      [2, 34],
      [4, 3],
    ])
  })
})
