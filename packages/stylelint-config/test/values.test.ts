/**
 * AC-consumer-constraints 14, 15, 16: the strict-value rule's (a') semantics (a var(), a
 * function consuming one, or an admitted keyword passes; everything else is reported) and the
 * exact admitted-keyword set, read back from the shipped config rather than retyped here.
 */
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import stylelint from 'stylelint'
import { describe, expect, it } from 'vitest'

import config from '../index.js'
import { FAED6E4_STRICT_VALUE_RULE } from './fixtures/faed6e4-strict-value-rule.ts'
import { cssPropertyNames, isMatchedByEntry } from './helpers/css-properties.ts'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(HERE, '../../..')

async function warningsFor(declarations: string[]): Promise<string[][]> {
  const code = declarations.map((d, i) => `.sel${i} { ${d}; }`).join('\n')
  const result = await stylelint.lint({ code, config })
  // group by selector index using the line number (one declaration per line)
  const byLine = new Map<number, string[]>()
  const warnings = result.results[0]!.warnings
  for (const w of warnings) {
    byLine.set(w.line, [...(byLine.get(w.line) ?? []), w.rule])
  }
  return declarations.map((_, i) => byLine.get(i + 1) ?? [])
}

const SYSTEM_COLOR_KEYWORDS = [
  'AccentColor',
  'AccentColorText',
  'ActiveText',
  'ButtonBorder',
  'ButtonFace',
  'ButtonText',
  'Canvas',
  'CanvasText',
  'Field',
  'FieldText',
  'GrayText',
  'Highlight',
  'HighlightText',
  'LinkText',
  'Mark',
  'MarkText',
  'SelectedItem',
  'SelectedItemText',
  'VisitedText',
]

// CSS Color 4 Appendix A: deprecated system-colour keywords, transcribed from the specification.
const DEPRECATED_SYSTEM_COLOR_KEYWORDS = [
  'ActiveBorder',
  'ActiveCaption',
  'AppWorkspace',
  'Background',
  'ButtonHighlight',
  'ButtonShadow',
  'CaptionText',
  'InactiveBorder',
  'InactiveCaption',
  'InactiveCaptionText',
  'InfoBackground',
  'InfoText',
  'Menu',
  'MenuText',
  'Scrollbar',
  'ThreeDDarkShadow',
  'ThreeDFace',
  'ThreeDHighlight',
  'ThreeDLightShadow',
  'ThreeDShadow',
  'Window',
  'WindowFrame',
  'WindowText',
]

/**
 * Whether this checkout carries `sha`. The `faed6e4` fixture is committed because a shallow CI
 * checkout does not carry that commit; where the history exists, it is compared with `git show`.
 */
function hasCommit(sha: string): boolean {
  try {
    const type = execFileSync('git', ['cat-file', '-t', sha], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    return type.trim() === 'commit'
  } catch {
    return false
  }
}

/**
 * Every property/keyword pair `faed6e4` admitted, `/color/` exercised through `color`, minus
 * `none` on the two colour-valued entries (`/color/` and `background-color`), which the colour
 * allowlist no longer admits and AC-15 requires reported.
 */
function faed6e4AdmittedPairs(): [string, string][] {
  const { ignoreKeywords } = FAED6E4_STRICT_VALUE_RULE[1]
  return Object.entries(ignoreKeywords as Record<string, readonly string[]>).flatMap(
    ([entry, keywords]) => {
      const property = entry === '/color/' ? 'color' : entry
      const isColourValued = entry === '/color/' || entry === 'background-color'
      return keywords
        .filter((keyword) => !(isColourValued && keyword === 'none'))
        .map((keyword): [string, string] => [property, keyword])
    },
  )
}

/**
 * The fenced css block that follows the root README's "set `color-scheme` on the root element"
 * sentence, whole: the stylesheet a reader copies, never the prose around it.
 */
function readmeColorSchemeFence(): string {
  const readme = readFileSync(path.join(ROOT, 'README.md'), 'utf8')
  const anchor = readme.indexOf('set `color-scheme` on the root element')
  if (anchor === -1) throw new Error('root README no longer introduces the color-scheme fence')
  const fence = /```css\n([\s\S]*?)```/.exec(readme.slice(anchor))
  if (!fence) throw new Error('no css fence follows the color-scheme sentence in the root README')
  return fence[1]!
}

describe('AC-consumer-constraints-14 covers: R11b, R18 (none of these is reported)', () => {
  it('the root README color-scheme fence, extracted at test time and linted whole', async () => {
    const fence = readmeColorSchemeFence()
    expect(fence.match(/color-scheme:/g)).toHaveLength(2)
    const result = await stylelint.lint({ code: fence, config })
    expect(result.results[0]!.warnings).toEqual([])
  })

  it.each([
    'color-scheme: light dark',
    'forced-color-adjust: none',
    'print-color-adjust: exact',
    'color-interpolation-filters: linearRGB',
    'padding: calc(var(--x) * 3)',
    'padding: var(--a) var(--b)',
    'background-color: color-mix(in oklch, var(--x) 50%, transparent)',
    'color: light-dark(var(--a), var(--b))',
    'color: currentcolor',
    'color: currentColor',
    'fill: CURRENTCOLOR',
    'color: var(--i)',
    // Not a --nave- name deliberately: this row is the strict-value rule's own (a')
    // semantics (any var() passes it, declared or not); the separate declared-custom-properties
    // rule's declared/undeclared behaviour for --nave-* names is covered in
    // declared-custom-properties.test.ts instead, where it belongs.
    'color: var(--not-declared)',
    'color: light-dark(#fff, var(--x))',
    'width: 13px',
    'accent-color: auto',
    'caret-color: auto',
    'scrollbar-color: auto',
    'font-weight: normal',
    'gap: normal',
    'background: url(x.png)',
    'background: image-set("x.png" 1x)',
    'box-shadow: 0 0 0 var(--nave-border-width-focus) var(--nave-color-border-focus)',
    'box-shadow: inset 0 0 0 var(--a) var(--b)',
    'box-shadow: none',
  ])('%s', async (declaration) => {
    const [warnings] = await warningsFor([declaration])
    expect(warnings).toEqual([])
  })

  it.each(SYSTEM_COLOR_KEYWORDS)('color: %s (top level and inside forced-colors)', async (kw) => {
    const [top] = await warningsFor([`color: ${kw}`])
    expect(top).toEqual([])
    const code = `@media (forced-colors: active) { .a { color: ${kw}; } }`
    const result = await stylelint.lint({ code, config })
    expect(result.results[0]!.warnings).toEqual([])
  })

  it.each([
    ['color', 'CanvasText'],
    ['border-color', 'canvastext'],
    ['fill', 'ButtonText'],
    ['stroke', 'highlighttext'],
    ['outline-color', 'Highlight'],
  ])('%s: %s', async (property, value) => {
    const [warnings] = await warningsFor([`${property}: ${value}`])
    expect(warnings).toEqual([])
  })
})

describe('AC-consumer-constraints-15 covers: R11b, R14 (each is reported)', () => {
  it.each([
    'color: rgb(255 0 0)',
    'color: #fff',
    'color: red',
    'color: light-dark(#fff, #000)',
    'text-decoration-color: red',
    'accent-color: rgb(0 0 0)',
    'accent-color: red',
    'padding: calc(13px)',
    'padding: 13px',
    'padding: var(--a) 13px',
    'z-index: max(999)',
    'z-index: 999',
    'color: auto',
    'background-color: auto',
    'color: none',
    'background-color: none',
    'border-top-color: none',
    'color: Canvas2',
    'background: url(x.png) red',
    'box-shadow: 0 1px 2px red',
    'line-height: 1em',
  ])('%s', async (declaration) => {
    const [warnings] = await warningsFor([declaration])
    expect(warnings!.length).toBeGreaterThan(0)
  })

  it.each(DEPRECATED_SYSTEM_COLOR_KEYWORDS)('color: %s (deprecated system colour)', async (kw) => {
    const [warnings] = await warningsFor([`color: ${kw}`])
    expect(warnings!.length).toBeGreaterThan(0)
  })

  it('a literal colour inside forced-colors is still reported (admission is by keyword, not block)', async () => {
    for (const declaration of ['color: #fff', 'color: red']) {
      const code = `@media (forced-colors: active) { .a { ${declaration}; } }`
      const result = await stylelint.lint({ code, config })
      expect(result.results[0]!.warnings.length).toBeGreaterThan(0)
    }
  })
})

describe('AC-base-ui-bridge-79 covers: R11b (z-index: -1 is admitted, and nothing wider)', () => {
  it.each(['z-index: -1', 'z-index: auto', 'z-index: 0', 'z-index: inherit', 'margin: -1px'])(
    '%s is not reported',
    async (declaration) => {
      const [warnings] = await warningsFor([declaration])
      expect(warnings).toEqual([])
    },
  )

  it.each([
    'z-index: -2',
    'z-index: -10',
    'z-index: 1',
    'z-index: 11',
    'z-index: -1px',
    'z-index: calc(-1)',
    'z-index: -1 1',
    'z-index: 999',
    'margin-top: -1',
  ])('%s is reported', async (declaration) => {
    const [warnings] = await warningsFor([declaration])
    expect(warnings!.length).toBeGreaterThan(0)
  })
})

describe('AC-consumer-constraints-16 covers: R11b', () => {
  const properties = (
    config.rules!['scale-unlimited/declaration-strict-value'] as unknown[]
  )[0] as string[]
  const colorFamilyEntry = properties.find((p) => p.includes('color'))!

  // Every property the list names, read from the list itself: a plain entry is its own
  // property, and a pattern entry stands for every non-prefixed property of an independent
  // property list it matches (the colour pattern for `color`, `background-color` and the rest).
  const listedProperties = cssPropertyNames()
    .filter((name) => !name.startsWith('-'))
    .filter((name) => properties.some((entry) => isMatchedByEntry(entry, name)))

  it('reads a checked-property list covering every entry the config ships', () => {
    for (const entry of properties) {
      expect(
        listedProperties.some((name) => isMatchedByEntry(entry, name)),
        `no property exercises the entry ${entry}`,
      ).toBe(true)
    }
  })

  it.each(['inherit', 'initial', 'unset', 'revert', 'revert-layer'])(
    'the CSS-wide keyword %s is admitted on every checked property, lower and upper case',
    async (keyword) => {
      for (const value of [keyword, keyword.toUpperCase()]) {
        const declarations = listedProperties.map((name) => `${name}: ${value}`)
        const warnings = await warningsFor(declarations)
        const reported = declarations.filter((_, i) => warnings[i]!.length > 0)
        expect(reported).toEqual([])
      }
    },
  )

  it('every property/keyword pair the root top-level rule admitted at faed6e4 still passes, in three cases', async () => {
    const pairs = faed6e4AdmittedPairs()
    expect(pairs.length).toBeGreaterThan(0)
    const declarations = pairs.flatMap(([property, keyword]) =>
      [keyword, keyword.toLowerCase(), keyword.toUpperCase()].map((v) => `${property}: ${v}`),
    )
    const warnings = await warningsFor(declarations)
    const reported = declarations.filter((_, i) => warnings[i]!.length > 0)
    expect(reported).toEqual([])
  })

  it.skipIf(!hasCommit('faed6e4'))(
    "the faed6e4 fixture is that commit's own top-level strict-value rule, byte for byte",
    () => {
      const historical = JSON.parse(
        execFileSync('git', ['show', 'faed6e4:.stylelintrc.json'], { cwd: ROOT, encoding: 'utf8' }),
      ) as { rules: Record<string, unknown> }
      expect(historical.rules['scale-unlimited/declaration-strict-value']).toEqual(
        FAED6E4_STRICT_VALUE_RULE,
      )
    },
  )

  it('the colour family entry exists and admits transparent/currentColor in every case', async () => {
    expect(colorFamilyEntry).toBeDefined()
    for (const value of [
      'transparent',
      'TRANSPARENT',
      'currentColor',
      'CURRENTCOLOR',
      'currentcolor',
    ]) {
      const [warnings] = await warningsFor([`color: ${value}`])
      expect(warnings, `color: ${value}`).toEqual([])
    }
  })

  it('none stays admitted on fill, stroke and box-shadow, which are not colour-valued', async () => {
    for (const declaration of ['fill: none', 'stroke: none', 'box-shadow: none']) {
      const [warnings] = await warningsFor([declaration])
      expect(warnings).toEqual([])
    }
  })

  it('the shipped options carry the allowlist under ignoreValues and have no ignoreKeywords key', () => {
    const options = (
      config.rules!['scale-unlimited/declaration-strict-value'] as unknown[]
    )[1] as Record<string, unknown>
    expect(options).toHaveProperty('ignoreValues')
    expect(options).not.toHaveProperty('ignoreKeywords')
  })
})

// The plugin compiles each `/source/flags` allowlist string itself; this is its own parse.
function compiledAllowlist(): RegExp {
  const options = (config.rules!['scale-unlimited/declaration-strict-value'] as unknown[])[1] as {
    ignoreValues: Record<string, string>
  }
  const [, source, flags] = /^\/(.*)\/([a-zA-Z]*)$/.exec(options.ignoreValues.opacity!)!
  return new RegExp(source!, flags)
}

describe('a var() reference is admitted with whitespace inside it, and only as a var() call', () => {
  it.each(['padding: calc( var( --x ) * 2)', 'color: var( --x )'])(
    '%s is not reported',
    async (declaration) => {
      const [warnings] = await warningsFor([declaration])
      expect(warnings).toEqual([])
    },
  )

  it('color: somevar(--x) is reported (a function whose name ends in var is not var())', async () => {
    const [warnings] = await warningsFor(['color: somevar(--x)'])
    expect(warnings).toContain('scale-unlimited/declaration-strict-value')
  })

  it.each([
    'padding: var(/* c */--x)',
    'color: var( /* c */ --x )',
    'padding: calc(var(/* a *//* b */ --x) * 2)',
    `color: var(/*${'c'.repeat(64)}*/--x)`,
    `color: var(${'/**/'.repeat(16)}--x)`,
  ])('%s is not reported (a comment may sit before the name)', async (declaration) => {
    const [warnings] = await warningsFor([declaration])
    expect(warnings).toEqual([])
  })

  it.each([
    // A function whose name ends in var with a non-ASCII letter before it is not var() either.
    'color: évar(--x)',
    'color: \u{1D465}var(--x)',
    // The name sits inside the comment, so this var() has no custom property name at all.
    'color: var(/* --x */ red)',
    // The stated bound: a comment longer than 64 characters, or holding a `*`, is not skipped.
    `color: var(/*${'c'.repeat(65)}*/--x)`,
    'color: var(/* a*b */--x)',
    // The stated bound on the number of comments.
    `color: var(${'/**/'.repeat(17)}--x)`,
    // A backslash before it makes `\var` a different function name, not var().
    String.raw`color: \var(--x)`,
  ])('%s is reported', async (declaration) => {
    const [warnings] = await warningsFor([declaration])
    expect(warnings).toContain('scale-unlimited/declaration-strict-value')
  })

  it.each([
    ['whitespace', (n: number) => `var(${' '.repeat(n)}--x)`],
    ['comments', (n: number) => `var(${'/**/'.repeat(n / 4)}--x)`],
    ['comments and whitespace', (n: number) => `var(${'/**/ '.repeat(n / 5)}--x)`],
  ] as const)(
    'the allowlist regex tests a 14M-character value of %s inside var() without throwing',
    (_, make) => {
      const allowlist = compiledAllowlist()
      const value = make(14_000_000)
      expect(() => allowlist.test(value)).not.toThrow()
    },
  )
})
