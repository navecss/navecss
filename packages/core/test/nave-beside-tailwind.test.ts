/**
 * `@nave` in a stylesheet Tailwind CSS 4 compiles, with `@navecss/core/postcss` listed before
 * `@tailwindcss/postcss`: it expands, and every list and stylesheet that worked without that keeps
 * its output (AC-nave-beside-tailwind-01, -02 and -07). The same stylesheets run through
 * `@navecss/prune/postcss` in prune's test of the same name.
 */
import type { AcceptedPlugin, CssSyntaxError, Plugin } from 'postcss'

import { mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import type { NavePluginOptions } from '../src/postcss.ts'

import { atoms } from '../src/atoms.ts'
import { navePlugin } from '../src/postcss.ts'
import {
  absentSheet,
  exit,
  filler,
  idle,
  linkTailwindInto,
  probe,
  rejectionOf,
  SHAPE_ROWS,
  strip,
  tailwind,
  through,
  TRIGGER,
  TRIGGER_ROWS,
  writer,
} from './helpers/beside-tailwind.ts'
import { isEquivalent } from './helpers/css-equivalence.ts'
import { STATEMENT } from './helpers/layer-order-statement-rows.ts'

/**
 * What Tailwind alone makes of `css`, and what it makes of it once Nave alone has run.
 */
async function withoutThePair(
  css: string,
  options: { readonly optimize?: boolean } = {},
): Promise<{ readonly expected: string; readonly removed: string }> {
  const { css: expanded } = await through([navePlugin()], css)
  const { css: expected } = await through([tailwind(options)], expanded)
  const { css: removed } = await through([tailwind(options)], css)
  return { expected, removed }
}

describe('AC-nave-beside-tailwind-01: listed first, @nave expands in a stylesheet Tailwind compiles', () => {
  it('AC-nave-beside-tailwind-01: canary: on one path not on disk, the pair and then Tailwind alone gives a rule with no declaration', async () => {
    const from = absentSheet()
    const css = `${TRIGGER}.a { @nave flex; }`

    await through([navePlugin(), tailwind()], css, { from })
    const alone = await through([tailwind()], css, { from })

    expect(alone.css).not.toContain('display: flex')
  })

  it.each(TRIGGER_ROWS)('AC-nave-beside-tailwind-01: row a: %s: %j', async (_name, css) => {
    const { expected, removed } = await withoutThePair(css)
    const { css: actual } = await through([navePlugin(), tailwind()], css)

    expect(removed).not.toContain('display: flex')
    expect(expected).toContain('display: flex')
    expect(actual).toBe(expected)
  })

  it.each(SHAPE_ROWS)('AC-nave-beside-tailwind-01: row %s: %j', async (_name, css) => {
    const { expected, removed } = await withoutThePair(css)
    const { css: actual } = await through([navePlugin(), tailwind()], css)

    expect(isEquivalent(removed, expected)).toBe(false)
    expect(isEquivalent(actual, expected), actual).toBe(true)
  })

  it.each([false, true])(
    'AC-nave-beside-tailwind-01: row f: every built-in atom, with optimize %j',
    async (optimize) => {
      const names = Object.keys(atoms)
      const rules = names.map((name, index) => `.a${index} { @nave ${name}; }`)
      const css = `${TRIGGER}${rules.join('\n')}`
      const { expected } = await withoutThePair(css, { optimize })
      const { css: actual } = await through([navePlugin(), tailwind({ optimize })], css)

      expect(names.length).toBeGreaterThan(0)
      expect(isEquivalent(actual, expected)).toBe(true)
    },
  )

  it.each<[string, string, () => AcceptedPlugin[]]>([
    [
      'a rule whose at-rules are all known, beside a plugin that works in visitors',
      '.a { @media print { color: red } @nave flex; }',
      () => [navePlugin(), writer, tailwind()],
    ],
    [
      'a rule with an at-rule nobody knows, and no plugin that works in visitors',
      '.a { @include x; @nave flex; }',
      () => [navePlugin(), tailwind()],
    ],
    [
      'the same rule beside a plugin that works in OnceExit',
      '.a { @include x; @nave flex; }',
      () => [navePlugin(), tailwind(), exit],
    ],
  ])('AC-nave-beside-tailwind-01: %s: %j', async (_name, rule, list) => {
    const { css } = await through(list(), `${TRIGGER}${rule}`)

    expect(css).toContain('display: flex')
  })

  it('AC-nave-beside-tailwind-01: a remote `@import url()` and a Tailwind function are compiled, and the rule expands', async () => {
    const css =
      "@import url('https://f.example.com/a.css'); .t { color: --alpha(red / 50%) } .a { @nave flex; }"
    const result = await through([navePlugin(), tailwind()], css)

    expect(result.css).toContain('display: flex')
    // Tailwind did compile it: a stylesheet it leaves alone keeps its functions.
    expect(result.css).not.toContain('--alpha(')
  })

  it('AC-nave-beside-tailwind-01: `@tailwind base` is compiled, and the rule expands', async () => {
    const css = '@tailwind base; .t { color: --alpha(red / 50%) } .a { @nave flex; }'
    const result = await through([navePlugin(), tailwind()], css)

    expect(result.css).toContain('display: flex')
    // Tailwind did compile it: a stylesheet it leaves alone keeps its functions.
    expect(result.css).not.toContain('--alpha(')
  })

  it.each([
    ['apply', '@apply underline;'],
    ['container', '@container (min-width: 1px) { color: red }'],
    ['layer', '@layer mine { color: red }'],
    ['scope', '@scope (.b) { color: red }'],
    ['starting-style', '@starting-style { color: red }'],
    ['supports', '@supports (display: grid) { color: red }'],
    ['variant', '@variant hover { color: red }'],
  ])(
    'AC-nave-beside-tailwind-01: `@%s` in the rule needs no other plugin, so it expands beside one that works in visitors',
    async (_name, inside) => {
      const css = `@reference 'tailwindcss';\n.a { ${inside} @nave flex; }`
      const result = await through([navePlugin(), writer, tailwind()], css)

      expect(result.css).toContain('display: flex')
    },
  )

  const UNFINISHED = `${TRIGGER}.a { @include x; @nave flex; }`

  /**
   * What a list that leaves the rule for the visit gives: Tailwind has removed the directive by
   * then, and that is reported.
   */
  const LEFT = {
    isExpanded: false,
    warnings: [expect.stringContaining('Move it to a rule of its own')],
  }

  async function outcomeOf(
    list: AcceptedPlugin[],
  ): Promise<{ readonly isExpanded: boolean; readonly warnings: string[] }> {
    const result = await through(list, UNFINISHED)
    return {
      isExpanded: result.css.includes('display: flex'),
      warnings: result.warnings().map(({ text }) => text),
    }
  }

  it.each([
    'Comment',
    'CommentExit',
    'Declaration',
    'DeclarationExit',
    'Document',
    'DocumentExit',
    'Root',
    'RootExit',
    'Rule',
    'RuleExit',
    'AtRule',
    'AtRuleExit',
  ])('AC-nave-beside-tailwind-01: a plugin with `%s` works in visitors', async (hook) => {
    const other: Plugin = { postcssPlugin: 'other', [hook]: () => {} }

    expect(await outcomeOf([navePlugin({ onUnknown: 'warn' }), other, tailwind()])).toEqual(LEFT)
  })

  it('AC-nave-beside-tailwind-01: a plugin that works in visitors counts when listed before Nave’s', async () => {
    expect(await outcomeOf([idle, navePlugin({ onUnknown: 'warn' }), tailwind()])).toEqual(LEFT)
  })

  it('AC-nave-beside-tailwind-01: an edit to the module `extend` names changes the next run of a stylesheet on disk', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'nave-beside-tailwind-extend-'))
    try {
      linkTailwindInto(dir)
      const file = path.join(dir, 'atoms.mjs')
      const from = path.join(dir, 'app.css')
      const css = `${TRIGGER}.a { @nave mine; }`
      const write = (color: string, at: number): void => {
        writeFileSync(file, `export default { mine: { declarations: { color: '${color}' } } }\n`)
        utimesSync(file, at, at)
      }
      writeFileSync(from, css)
      write('red', 1_000_000)
      const list = [navePlugin({ extend: file }), tailwind()]

      const before = await through(list, css, { from })
      write('blue', 2_000_000)
      const after = await through(list, css, { from })

      expect(before.css).toContain('color: red')
      expect(after.css).toContain('color: blue')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

const FOCUS_RING =
  '.a { outline: none; &:focus-visible { outline-style: solid; outline-width: var(--nave-border-width-focus, round(down, max(2px, 0.125rem), 1px)); outline-color: var(--nave-color-border-focus, currentColor); outline-offset: round(down, max(2px, 0.125rem), 1px) } }'

/**
 * What a list gives, with the CSS the probe in it saw.
 */
async function seenBy(
  list: (probed: AcceptedPlugin) => AcceptedPlugin[],
  css: string,
): Promise<{ readonly css: string; readonly seen: string; readonly warnings: number }> {
  const { plugin, seen } = probe()
  const result = await through(list(plugin), css)
  return { css: result.css, seen: seen.join('\n'), warnings: result.warnings().length }
}

describe('AC-nave-beside-tailwind-02: what works without the early pass gives the same bytes', () => {
  it.each<[string, string, string, (probed: AcceptedPlugin) => AcceptedPlugin[]]>([
    ['a', '.a { @nave focusRing; }', FOCUS_RING, (probed) => [navePlugin(), probed]],
    [
      'b',
      '@import "x.css"; .a { @nave flex; }',
      '@import "x.css"; .a { display: flex; }',
      (probed) => [navePlugin(), probed],
    ],
    [
      'b, the probe first',
      '@import "x.css"; .a { @nave flex; }',
      '@import "x.css"; .a { display: flex; }',
      (probed) => [probed, navePlugin()],
    ],
    [
      'c',
      '.a { @nave flex; }',
      '.a { display: flex; }',
      (probed) => [navePlugin(), probed, tailwind()],
    ],
    [
      'd, @utility',
      '@utility u { color: red } .a { @nave flex; }',
      '@utility u { color: red } .a { display: flex; }',
      (probed) => [navePlugin(), probed, tailwind()],
    ],
    [
      'd, @custom-variant',
      '@custom-variant v (&:hover); .a { @nave flex; }',
      '@custom-variant v (&:hover); .a { display: flex; }',
      (probed) => [navePlugin(), probed, tailwind()],
    ],
    [
      'd, @source',
      '@source "./x"; .a { @nave flex; }',
      '@source "./x"; .a { display: flex; }',
      (probed) => [navePlugin(), probed, tailwind()],
    ],
  ])('AC-nave-beside-tailwind-02: row %s: %j', async (_row, css, expected, list) => {
    const { seen, ...result } = await seenBy(list, css)

    expect(result).toEqual({ css: expected, warnings: 0 })
    expect(seen).toContain('@nave')
  })

  it.each<[string, string, string, () => AcceptedPlugin[]]>([
    ['e', '.a { @mixin m; }', '.a { flex-direction: column; }', () => [navePlugin(), writer]],
    [
      'e, with Tailwind',
      '.a { @mixin m; }',
      '.a { flex-direction: column; }',
      () => [navePlugin(), writer, tailwind()],
    ],
    ['f', '.a { @nave $x; }', '.a { flex-direction: column; }', () => [filler, navePlugin()]],
    [
      'f, with Tailwind',
      '.a { @nave $x; }',
      '.a { flex-direction: column; }',
      () => [filler, navePlugin(), tailwind()],
    ],
    ['g', '.dead { @nave flex; }', '', () => [navePlugin(), strip, tailwind()]],
  ])('AC-nave-beside-tailwind-02: row %s: %j', async (_row, css, expected, list) => {
    const result = await through(list(), css)

    expect(result.css).toBe(expected)
    expect(result.warnings()).toHaveLength(0)
  })

  it('AC-nave-beside-tailwind-02: a problem with no Tailwind in the list reads as before', async () => {
    const css = '.a { @nave nope; }'
    const first =
      '@nave: unknown atom "nope". If it is an atom of your own, pass it in the extend option.'
    const thrown = (await rejectionOf(through([navePlugin()], css))) as CssSyntaxError
    const result = await through([navePlugin({ onUnknown: 'warn' })], css)
    const [warning] = result.warnings()

    expect(thrown.reason.startsWith(`${first}\n`)).toBe(true)
    expect([thrown.line, thrown.column]).toEqual([1, 12])
    expect(warning!.text.startsWith(`${first}\n`)).toBe(true)
    expect([warning!.line, warning!.column]).toEqual([1, 12])
  })
})

describe('AC-nave-beside-tailwind-07: nothing else moves', () => {
  it('AC-nave-beside-tailwind-07: the plugin takes the same options', () => {
    // The typecheck fails on an option that is added to the type or taken out of it.
    const options: Record<keyof NavePluginOptions, true> = {
      extend: true,
      onUnknown: true,
      printWarnings: true,
    }

    expect(Object.keys(options)).toHaveLength(3)
  })

  it('AC-nave-beside-tailwind-07: the order statement is written once, first', async () => {
    const css = `@reference 'tailwindcss';\n@layer components.consumer { .a { @nave flex; } }`
    const result = await through([navePlugin(), tailwind()], css)

    expect(result.css.split(STATEMENT)).toHaveLength(2)
    // Tailwind opens its output with its own licence comment.
    expect(result.css.replace(/^\s*\/\*[^]*?\*\/\s*/, '').startsWith(STATEMENT)).toBe(true)
    expect(result.css).toContain('display: flex')
  })

  it('AC-nave-beside-tailwind-07: a plugin made with `prepare` beside the pair changes nothing for a finished rule', async () => {
    const css = `${TRIGGER}.a { @nave flex; }`
    const { css: expected } = await through([navePlugin(), tailwind()], css)
    const { css: actual } = await through([navePlugin(), idle, tailwind()], css)

    expect(actual).toBe(expected)
    expect(actual).toContain('display: flex')
  })
})
