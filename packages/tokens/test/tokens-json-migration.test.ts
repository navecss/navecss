/**
 * The migration of `tokens.json` itself: the five specifics `R44` names, the stated `em`
 * deviation `R41` keeps, the adjacency declaration set `R45` requires preserved as a SET, and
 * the JSON types `R46` carries through to `tokens.js` and `tokens.d.ts`.
 *
 * **The oracle for every byte-level claim here is `test/fixtures/generated/`**, five
 * artifacts built from `tokens.json` as it stood BEFORE this migration and frozen on disk.
 * Diffing the live build against the live source would compare the migrated file with itself
 * and pass over any set the migration silently shrank.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const here = path.dirname(fileURLToPath(import.meta.url))
const fixture = (name: string): string =>
  readFileSync(path.join(here, 'fixtures/generated', name), 'utf8')
const built = (name: string): string => readFileSync(path.join(here, '../dist', name), 'utf8')

/**
 * Lines the JS emitter gained AFTER this migration, for reasons that have nothing to do with
 * it. The frozen oracle in `fixtures/generated/` never carried them and must not start
 * carrying them now, so they are named here and lifted out of `built('tokens.js')` before it
 * is compared against that oracle, keeping the accounting below about the migration alone.
 *
 * - the stylesheet-import comment: names `@import '@navecss/tokens/css'` for a CSS tool that
 *   misresolves the bare package name to this file, so it fails at that line instead of deep
 *   inside the token list.
 */
const POST_MIGRATION_JS_LINES = [
  "// This file is the JavaScript entry of @navecss/tokens. For the stylesheet, use: @import '@navecss/tokens/css';",
]

/**
 * Strips each line in `POST_MIGRATION_JS_LINES` out of `text`, after asserting it occurs
 * EXACTLY ONCE — zero means the line went missing, more than one means something else now
 * emits it too, and either is worth failing loudly on rather than silently absorbing.
 */
function withoutPostMigrationLines(text: string): string {
  return POST_MIGRATION_JS_LINES.reduce((remaining, line) => {
    const lines = remaining.split('\n')
    const occurrences = lines.filter((candidate) => candidate === line).length
    expect(occurrences).toBe(1)
    return lines.filter((candidate) => candidate !== line).join('\n')
  }, text)
}

/**
 * Both artifacts' own doc comments grew a longer colour-layer sentence AFTER this migration,
 * for reasons that have nothing to do with it: the semantic colour layer's typed surface (a
 * type-only `ColorPropertyName` union naming its emitted custom-property names — values stay
 * CSS-only) is now documented instead of merely disclaimed. Folded back to its pre-addition
 * single-sentence shape before the exhaustive delta check below, so that check stays about the
 * migration alone — the same reasoning `withoutPostMigrationLines` applies to `tokens.js`'s
 * other later addition. Identical text in both `tokens.js` and `tokens.d.ts`, so one pair of
 * constants covers both.
 */
const PRE_COLOR_LAYER_DOC_SENTENCE =
  ' *  (`--nave-color-*`) ships as CSS custom properties in `dist/tokens.css`\n' +
  ' *  and is not part of this export.\n'
const POST_COLOR_LAYER_DOC_SENTENCE =
  ' *  (`--nave-color-*`) ships as CSS custom properties in `dist/tokens.css` and is\n' +
  ' *  not part of this object; its property NAMES are typed separately as\n' +
  ' *  `ColorPropertyName`, and its VALUES are reachable only through CSS (e.g.\n' +
  ' *  `var(--nave-color-action-primary)`): the browser resolves each one for the\n' +
  ' *  active colour scheme, and the neutral-derived ones also follow the tint.\n'

function withoutColorLayerDocExpansion(text: string): string {
  expect(text).toContain(POST_COLOR_LAYER_DOC_SENTENCE)
  return text.replace(POST_COLOR_LAYER_DOC_SENTENCE, () => PRE_COLOR_LAYER_DOC_SENTENCE)
}

/**
 * `tokens.css`'s neutral ramp RCS formula gained an explicit "/ 1" alpha component AFTER this
 * migration too, for reasons that have nothing to do with it: a build-time hardening fix
 * pinning the derived colour's own alpha rather than inheriting `--nave-color-tint`'s. Every
 * occurrence follows the identical `… h)` -> `… h / 1)` shape, so stripping the suffix restores
 * the pre-addition rendering before the exhaustive delta check below, the same reasoning
 * `withoutPostMigrationLines` applies to `tokens.js`'s own later addition.
 */
function withoutAlphaPinningSuffix(text: string): string {
  expect(text).toContain(' h / 1)')
  return text.replaceAll(' h / 1)', ' h)')
}

/**
 * The stacking-order (`layer`) domain's `@property` registrations narrowed from `<number>` to
 * `<integer>` AFTER this migration too, for reasons that have nothing to do with it: a
 * build-time hardening fix refusing the fractional consumer override `<number>` admitted and
 * `z-index` (the only property these tokens are meant for) does not. Reverted before the
 * exhaustive delta check below, the same reasoning applied to the alpha-pinning suffix above.
 *
 * Scoped to `--nave-layer-*` registrations only, not every `<integer>` syntax in the file: a
 * non-layer token narrowed to `<integer>` for its own, unrelated reason must stay `<integer>`
 * here, or this fold-back would mask a change the exhaustive delta check below exists to catch.
 */
const LAYER_PROPERTY_SYNTAX = /(@property --nave-layer-[\w-]+\s*\{\s*syntax: )'<integer>'/g

function withoutZIndexSyntaxNarrowing(text: string): string {
  expect(text).toContain("syntax: '<integer>';")
  const reverted = text.replaceAll(LAYER_PROPERTY_SYNTAX, "$1'<number>'")
  expect(reverted, 'the --nave-layer-* syntax narrowing was not found to revert').not.toBe(text)
  return reverted
}

/**
 * `--nave-border-width-mark` was added AFTER this migration too, for reasons that have nothing
 * to do with it: a new glyph-stroke width the Base UI package's check mark and indeterminate
 * bar draw with. It adds one `@property` registration and one declaration to `tokens.css`, and
 * one line each to `tokens.js` and `tokens.d.ts`. Each fragment is lifted out of the built
 * text after asserting it occurs EXACTLY ONCE, so the exhaustive delta checks below stay about
 * the migration alone and the frozen oracle never carries the token.
 */
const MARK_CSS_PROPERTY =
  "  @property --nave-border-width-mark {\n    syntax: '<length>';\n    inherits: true;\n    initial-value: 2px;\n  }\n\n"
const MARK_CSS_DECLARATION = '    --nave-border-width-mark: 2px;\n'
const MARK_JS_LINE = `  '--nave-border-width-mark': "2px",\n`
const MARK_DTS_LINE = "  '--nave-border-width-mark': string\n"

/**
 * The three lengths of the page layout were added AFTER this migration too (AC-token-atoms-04).
 * They follow the root font size, so they add no registration: one declaration each in
 * `tokens.css`, one line each in `tokens.js` and `tokens.d.ts`.
 */
const LAYOUT_SIZES = [
  ['size-page-prose', '36rem'],
  ['size-page-wide', '72rem'],
  ['size-column-card', '16rem'],
] as const
const LAYOUT_SIZE_CSS_DECLARATIONS = LAYOUT_SIZES.map(
  ([name, value]) => `    --nave-${name}: ${value};\n`,
)
const LAYOUT_SIZE_JS_LINES = LAYOUT_SIZES.map(
  ([name, value]) => `  '--nave-${name}': "${value}",\n`,
)
const LAYOUT_SIZE_DTS_LINES = LAYOUT_SIZES.map(([name]) => `  '--nave-${name}': string\n`)

function withoutOnce(text: string, fragment: string): string {
  expect(text.split(fragment).length - 1, `${fragment.trim()} occurs exactly once`).toBe(1)
  return text.replace(fragment, () => '')
}

function withoutFragments(text: string, ...fragments: string[]): string {
  return fragments.reduce((remaining, fragment) => withoutOnce(remaining, fragment), text)
}

/**
 * The two overlay colour slots were added AFTER this migration too, for reasons that have
 * nothing to do with it: `action.highlight`, the fill under a highlighted control, and
 * `backdrop.modal`, the scrim behind a modal panel. Each adds one custom property to the
 * semantic colour layer of `tokens.css`. Both lines are lifted out after asserting each occurs
 * EXACTLY ONCE, before the alpha-pinning fold-back below (the highlight line carries the
 * pinned `/ 1`, and the scrim's is a deliberate `/ 0.3` and `/ 0.6`).
 */
const OVERLAY_SLOT_CSS_DECLARATIONS = [
  '    --nave-color-action-highlight: light-dark(oklch(from var(--nave-color-tint) 0.965 0.0067 h / 1), oklch(from var(--nave-color-tint) 0.37 0.0067 h / 1));\n',
  '    --nave-color-backdrop-modal: light-dark(oklch(from var(--nave-color-tint) 0.12 0.0067 h / 0.3), oklch(from var(--nave-color-tint) 0.12 0.0067 h / 0.6));\n',
]

/**
 * `action.secondary`'s hover and active fills were added AFTER this migration too, for reasons
 * that have nothing to do with it (AC-secondary-action-states-16). Each adds one custom property
 * to the semantic colour layer of `tokens.css`, lifted out after asserting it occurs EXACTLY
 * ONCE, before the alpha-pinning fold-back below (both lines carry the pinned `/ 1`).
 */
const SECONDARY_STATE_CSS_DECLARATIONS = [
  '    --nave-color-action-secondary-hover: light-dark(oklch(from var(--nave-color-tint) 0.94 0.0067 h / 1), oklch(from var(--nave-color-tint) 0.37 0.0067 h / 1));\n',
  '    --nave-color-action-secondary-active: light-dark(oklch(from var(--nave-color-tint) 0.905 0.0067 h / 1), oklch(from var(--nave-color-tint) 0.225 0.0067 h / 1));\n',
]

/**
 * `feedback.danger`'s hover and active fills were added AFTER this migration too, for reasons
 * that have nothing to do with it. Each adds one custom property to the semantic colour layer of
 * `tokens.css`, lifted out after asserting it occurs EXACTLY ONCE.
 */
const DANGER_STATE_CSS_DECLARATIONS = [
  '    --nave-color-feedback-danger-hover: light-dark(oklch(0.37 0.1146 15.02), oklch(0.905 0.0315 15.02));\n',
  '    --nave-color-feedback-danger-active: light-dark(oklch(0.27 0.0775 15.02), oklch(0.94 0.0168 15.02));\n',
]

/**
 * The theming block's header comment names the package whose README it points at, AFTER this
 * migration too, for reasons that have nothing to do with it: the line also ships inside
 * `@navecss/core`'s own stylesheet, where "this package's README" meant a README without a
 * "Theming" section. Folded back to its pre-change wording before the exhaustive delta check
 * below, after asserting it occurs EXACTLY ONCE, so the frozen oracle never carries the change.
 */
const THEMING_POINTER = 'See the @navecss/tokens README ("Theming").'
const PRE_THEMING_POINTER = 'See this package\'s README ("Theming").'

function withoutNamedThemingPointer(text: string): string {
  expect(text.split(THEMING_POINTER).length - 1, 'the theming pointer occurs exactly once').toBe(1)
  return text.replace(THEMING_POINTER, () => PRE_THEMING_POINTER)
}

/**
 * Spacing, radius and the border widths started to follow the page's root font size AFTER this
 * migration too (AC-scaling-lengths-01 and 02). Each is folded back to the px it was, after
 * asserting its new value occurs EXACTLY ONCE. A length that follows a font size cannot be
 * registered, so the fold-back also writes the 21 registrations the change took away, each group
 * before the registration that followed it.
 */
const FOLLOWS_ROOT: readonly {
  readonly before: string
  readonly tokens: readonly (readonly [string, number, string])[]
}[] = [
  {
    before: 'border-width-none',
    tokens: [
      ['spacing-content-xs', 4, '0.25rem'],
      ['spacing-content-sm', 8, '0.5rem'],
      ['spacing-content-md', 16, '1rem'],
      ['spacing-content-lg', 24, '1.5rem'],
      ['spacing-content-xl', 32, '2rem'],
      ['spacing-layout-xs', 48, '3rem'],
      ['spacing-layout-sm', 64, '4rem'],
      ['spacing-layout-md', 96, '6rem'],
      ['spacing-layout-lg', 128, '8rem'],
      ['spacing-control-xs', 4, '0.25rem'],
      ['spacing-control-sm', 6, '0.375rem'],
      ['spacing-control-md', 8, '0.5rem'],
      ['spacing-control-lg', 12, '0.75rem'],
    ],
  },
  {
    before: 'radius-none',
    tokens: [
      ['border-width-sm', 1, 'round(down, max(1px, 0.0625rem), 1px)'],
      ['border-width-focus', 2, 'round(down, max(2px, 0.125rem), 1px)'],
      ['border-width-mark', 2, 'round(down, max(2px, 0.125rem), 1px)'],
      ['border-width-lg', 4, 'round(down, max(4px, 0.25rem), 2px)'],
    ],
  },
  {
    before: 'radius-full',
    tokens: [
      ['radius-sm', 4, '0.25rem'],
      ['radius-control', 6, '0.375rem'],
      ['radius-card', 12, '0.75rem'],
      ['radius-overlay', 12, '0.75rem'],
    ],
  },
]

/**
 * The stylesheet's comment on its registrations, reworded with that change.
 */
const REGISTRATION_COMMENT = ` * An @property declaration gives a custom property a type:
 *   - an override of the wrong type is ignored, not passed on to the
 *     declaration that reads it
 *   - a transition on the custom property itself can run
 *
 * Only tokens whose initial-value is computationally independent are
 * registered. A length that follows a font size (rem, em, or a function
 * that holds one) cannot be, so most lengths ship as plain custom
 * properties below. The browser does not reject an invalid override of one
 * of those: it drops the declaration that reads it.
`
const PRE_REGISTRATION_COMMENT = ` * @property declarations provide:
 *   - Type safety (browsers reject invalid values)
 *   - CSS transitions on custom properties (e.g. color tokens)
 *   - IDE autocomplete in supported editors
 *
 * Only tokens whose initial-value is computationally independent are
 * registered. Font-relative values (rem/em) cannot be, so those tokens
 * ship as plain custom properties below.
`

function replacedOnce(text: string, from: string, to: string): string {
  expect(text.split(from).length - 1, `${from.trim()} occurs exactly once`).toBe(1)
  return text.replace(from, () => to)
}

const registrationOf = (name: string, px: number): string =>
  `  @property --nave-${name} {\n    syntax: '<length>';\n    inherits: true;\n    initial-value: ${String(px)}px;\n  }\n\n`

function cssBeforeFollowingRoot(css: string): string {
  let text = replacedOnce(css, REGISTRATION_COMMENT, PRE_REGISTRATION_COMMENT)
  for (const { before, tokens } of FOLLOWS_ROOT) {
    const next = `  @property --nave-${before} {\n`
    const registrations = tokens.map(([name, px]) => registrationOf(name, px)).join('')
    text = replacedOnce(text, next, `${registrations}${next}`)
    for (const [name, px, value] of tokens) {
      text = replacedOnce(
        text,
        `    --nave-${name}: ${value};\n`,
        `    --nave-${name}: ${String(px)}px;\n`,
      )
    }
  }
  return text
}

function jsBeforeFollowingRoot(js: string): string {
  let text = js
  const moved = FOLLOWS_ROOT.flatMap(({ tokens }) => tokens)
  for (const [name, px, value] of moved) {
    text = replacedOnce(
      text,
      `  '--nave-${name}': "${value}",\n`,
      `  '--nave-${name}': "${String(px)}px",\n`,
    )
  }
  return text
}

/**
 * `built('tokens.css')`, with every later addition above folded back to its pre-addition
 * rendering, so the exhaustive delta check below stays about the migration alone.
 */
function builtTokensCssBeforeLaterAdditions(): string {
  const beforeFollowingRoot = cssBeforeFollowingRoot(built('tokens.css'))
  const withAdditions = withoutNamedThemingPointer(
    withoutFragments(
      beforeFollowingRoot,
      ...LAYOUT_SIZE_CSS_DECLARATIONS,
      ...OVERLAY_SLOT_CSS_DECLARATIONS,
      ...SECONDARY_STATE_CSS_DECLARATIONS,
      ...DANGER_STATE_CSS_DECLARATIONS,
    ),
  )
  return withoutFragments(
    withoutZIndexSyntaxNarrowing(withoutAlphaPinningSuffix(withAdditions)),
    MARK_CSS_PROPERTY,
    MARK_CSS_DECLARATION,
  )
}

/**
 * `tokens.d.ts` gained a whole new block AFTER this migration too, for reasons that have
 * nothing to do with it: a type-only `ColorPropertyName` union naming the semantic colour
 * layer's emitted custom-property names (values stay CSS-only). It is appended as a pure
 * suffix following `TokenValue`'s declaration line, so trimming back to that anchor restores
 * the pre-addition shape, the same reasoning `withoutPostMigrationLines` applies to
 * `tokens.js`'s own later addition above. The trim first checks that what it drops is exactly
 * that block, so nothing else appended after the `TokenValue` line can escape the accounting
 * below.
 */
const DTS_MIGRATION_BOUNDARY = 'export declare type TokenValue = typeof tokens[TokenName]'

const COLOR_PROPERTY_NAME_BLOCK =
  /^\n\n\/\*\* Every `--nave-color-\*` custom property[\s\S]*?\*\/\nexport declare type ColorPropertyName =\n(?: {2}\| '--nave-color-[\w-]+'\n)+$/

function withoutColorPropertyNameBlock(text: string): string {
  const index = text.indexOf(DTS_MIGRATION_BOUNDARY)
  expect(index).toBeGreaterThan(-1)
  const end = index + DTS_MIGRATION_BOUNDARY.length
  expect(text.slice(end)).toMatch(COLOR_PROPERTY_NAME_BLOCK)
  return `${text.slice(0, end)}\n`
}

/**
One token node, narrowed to the fields the scenarios below actually ask about.
 */
interface TokenNode {
  $type?: string
  $value?: unknown
}

/**
One adjacency declaration, as the `$extensions` block carries it.
 */
interface AdjacencyPair {
  against: string
  class: string
}

/**
The shipped token source, typed to what these scenarios read rather than to the format.
 */
interface TokenSource {
  $extensions: {
    'dev.navecss.theming': { adjacency: Record<string, AdjacencyPair[] | string> }
  }
  breakpoint: Record<string, TokenNode>
  font: { family: Record<string, TokenNode> }
  letterSpacing: Record<string, TokenNode>
  shadow: Record<string, TokenNode>
}

const source = JSON.parse(
  readFileSync(path.join(here, '../tokens.json'), 'utf8'),
) as unknown as TokenSource

/**
 * Every `(subject, against, class)` triple an adjacency block declares, as a sorted set. A
 * SET, never a count: an implementation keeping 17 subjects and 30 triples while swapping one
 * subject's partner passes any count check, and must fail a comparison over this.
 */
function adjacencyTriples(block: Record<string, AdjacencyPair[] | string>): string[] {
  const out: string[] = []
  for (const [subject, pairs] of Object.entries(block)) {
    if (!Array.isArray(pairs)) continue
    for (const pair of pairs) out.push(`${subject}|${pair.against}|${pair.class}`)
  }
  return out.toSorted((a, b) => a.localeCompare(b))
}

/**
 * The pairs the Base UI package's parts paint, declared AFTER this migration: the surfaces a
 * popup, a raised panel and a form control sit on were not part of the set the migration moved.
 * Lifted out of the migrated set before it is compared with the frozen one, after asserting
 * each is present, so the comparison stays about the migration alone. The two `action.highlight` triples
 * are the text pairs the highlight fill is painted under, and the two `action.secondary.foreground`
 * triples the text pairs on the secondary action's hover and active fills. The eight that name a
 * `feedback.danger` state are its label on each fill and each fill on three surfaces.
 */
const POST_MIGRATION_ADJACENCY_TRIPLES = new Set([
  'action.primary|surface.overlay|non-text',
  'action.primary|surface.raised|non-text',
  'action.secondary.foreground|action.secondary.active|text',
  'action.secondary.foreground|action.secondary.hover|text',
  'content.link|surface.overlay|text',
  'content.link|surface.raised|text',
  'content.primary|action.highlight|text',
  'content.primary|surface.overlay|text',
  'content.secondary|action.highlight|text',
  'content.secondary|surface.overlay|text',
  'content.secondary|surface.raised|text',
  'content.tertiary|surface.overlay|text',
  'content.tertiary|surface.raised|text',
  'feedback.danger.active|surface.base|non-text',
  'feedback.danger.active|surface.overlay|non-text',
  'feedback.danger.active|surface.raised|non-text',
  'feedback.danger.foreground|surface.base|text',
  'feedback.danger.foreground|surface.overlay|text',
  'feedback.danger.foreground|surface.raised|text',
  'feedback.danger.hover|surface.base|non-text',
  'feedback.danger.hover|surface.overlay|non-text',
  'feedback.danger.hover|surface.raised|non-text',
  'feedback.danger|surface.overlay|non-text',
  'feedback.danger|surface.raised|non-text',
  'on-feedback.danger|feedback.danger.active|text',
  'on-feedback.danger|feedback.danger.hover|text',
])

function adjacencyTriplesBeforeLaterAdditions(
  block: Record<string, AdjacencyPair[] | string>,
): string[] {
  const all = adjacencyTriples(block)
  for (const triple of POST_MIGRATION_ADJACENCY_TRIPLES) expect(all).toContain(triple)
  return all.filter((triple) => !POST_MIGRATION_ADJACENCY_TRIPLES.has(triple))
}

/**
 * Every (index, before, after) triple at which two files' lines differ.
 */
function lineDeltas(before: string, after: string): { after: string; before: string }[] {
  const a = before.split('\n')
  const b = after.split('\n')
  expect(b).toHaveLength(a.length)
  const deltas: { after: string; before: string }[] = []
  for (const [index, line] of a.entries()) {
    if (b[index] !== line) deltas.push({ after: b[index] ?? '', before: line })
  }
  return deltas
}

describe('withoutZIndexSyntaxNarrowing reverts only the --nave-layer-* registrations', () => {
  it('reverts a --nave-layer-* registration and preserves a non-layer <integer> registration', () => {
    const synthetic =
      "@property --nave-layer-x {\n    syntax: '<integer>';\n    inherits: true;\n    initial-value: 0;\n  }\n\n" +
      "  @property --nave-other-thing {\n    syntax: '<integer>';\n    inherits: true;\n    initial-value: 0;\n  }\n"

    const reverted = withoutZIndexSyntaxNarrowing(synthetic)

    expect(reverted).toContain("@property --nave-layer-x {\n    syntax: '<number>';")
    expect(reverted).toContain("@property --nave-other-thing {\n    syntax: '<integer>';")
  })
})

describe('AC-token-build-41 covers: R41 (the migration changes no rendered value)', () => {
  it('keeps the three letterSpacing tokens in em, at their pre-migration rendered values', () => {
    const letterSpacing = source.letterSpacing as Record<string, { $value: unknown }>
    expect(letterSpacing.tight?.$value).toEqual({ unit: 'em', value: -0.025 })
    expect(letterSpacing.normal?.$value).toEqual({ unit: 'em', value: 0 })
    expect(letterSpacing.wide?.$value).toEqual({ unit: 'em', value: 0.075 })

    for (const rendered of ['-0.025em', '0em', '0.075em']) {
      expect(fixture('tokens.css')).toContain(rendered)
      expect(built('tokens.css')).toContain(rendered)
    }
  })

  it('states the em deviation in the token file itself, never converting the three to rem', () => {
    expect(JSON.stringify(source.letterSpacing)).not.toContain('"rem"')
    // The three stay TOKENS in the ordinary tree. Moving them under `$extensions` was
    // considered and rejected: that block is for vendor data, and a load-bearing token value
    // hidden in it is a real token outside the format's type system with nothing saying why.
    // So a stated deviation must not quietly become a relocated value.
    expect(JSON.stringify(source.$extensions)).not.toContain('$value')

    const deviation = JSON.stringify(source).toLowerCase()
    expect(deviation).toContain('deviation')
    expect(deviation).toContain(
      'every token below conforms to that revision except three: letterspacing.tight, letterspacing.normal and letterspacing.wide',
    )
  })

  it('renders every other token byte-identically to its pre-migration value', () => {
    // The three shadow declarations are this migration's own stated deltas, asserted
    // exhaustively in the scenario below; everything else must be byte-identical.
    const changed = lineDeltas(fixture('tokens.css'), builtTokensCssBeforeLaterAdditions())
    expect(changed.every((delta) => delta.before.includes('--nave-shadow-'))).toBe(true)
  })
})

describe('AC-token-build-44 covers: R44 (the five specifics, and the EXHAUSTIVE byte delta)', () => {
  it('writes the three fontFamily stacks as arrays of family names, never a comma-joined string', () => {
    const family = source.font.family
    for (const key of ['base', 'display', 'mono']) {
      expect(Array.isArray(family[key]?.$value)).toBe(true)
    }
    expect(family.base?.$value).toEqual([
      'system-ui',
      '-apple-system',
      'BlinkMacSystemFont',
      'Segoe UI',
      'sans-serif',
    ])
  })

  it('keeps breakpoint.* at $type number and does NOT re-type them to dimension', () => {
    for (const token of Object.values(source.breakpoint)) {
      expect(token.$type).toBe('number')
      expect(typeof token.$value).toBe('number')
    }
  })

  it('keeps shadow.none as an empty array, and emits a zero spread rather than dropping it', () => {
    expect(source.shadow.none?.$value).toEqual([])
    const layers = source.shadow.raised?.$value as { spread?: unknown }[]
    for (const layer of layers) expect(layer.spread).toEqual({ unit: 'px', value: 0 })
  })

  it('leaves breakpoints.js and breakpoints.d.ts byte-identical across the migration', () => {
    expect(built('breakpoints.js')).toBe(fixture('breakpoints.js'))
    expect(built('breakpoints.d.ts')).toBe(fixture('breakpoints.d.ts'))
  })

  it('changes tokens.css at EXACTLY the three shadow declarations and nowhere else', () => {
    const deltas = lineDeltas(fixture('tokens.css'), builtTokensCssBeforeLaterAdditions())
    expect(deltas).toEqual([
      {
        after:
          '    --nave-shadow-raised: 0px 0.0625rem 0.1875rem 0px oklch(0 0 0 / 0.08), 0px 0.0625rem 0.125rem 0px oklch(0 0 0 / 0.06);',
        before:
          '    --nave-shadow-raised: 0 0.0625rem 0.1875rem oklch(0 0 0 / 0.08), 0 0.0625rem 0.125rem oklch(0 0 0 / 0.06);',
      },
      {
        after:
          '    --nave-shadow-overlay: 0px 0.25rem 0.75rem 0px oklch(0 0 0 / 0.1), 0px 0.125rem 0.375rem 0px oklch(0 0 0 / 0.08);',
        before:
          '    --nave-shadow-overlay: 0 0.25rem 0.75rem oklch(0 0 0 / 0.1), 0 0.125rem 0.375rem oklch(0 0 0 / 0.08);',
      },
      {
        after:
          '    --nave-shadow-modal: 0px 1rem 2rem 0px oklch(0 0 0 / 0.15), 0px 0.5rem 1rem 0px oklch(0 0 0 / 0.1);',
        before:
          '    --nave-shadow-modal: 0 1rem 2rem oklch(0 0 0 / 0.15), 0 0.5rem 1rem oklch(0 0 0 / 0.1);',
      },
    ])
  })

  it('renders fontFamily with SINGLE quotes, so the three family lines do not move', () => {
    expect(built('tokens.css')).toContain(
      "--nave-font-family-base: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;",
    )
    expect(built('tokens.css')).not.toContain('"Segoe UI"')
  })

  /**
   * `R44` states its byte-delta list as exhaustive for `tokens.css` and the two breakpoint
   * artifacts. `tokens.js` and `tokens.d.ts` DO move, by `R46`'s own requirement and by
   * `R49`'s dating of the emitted header, and the two sets are disjoint and are each named
   * here: the sum check is what makes this an accounting rather than a spot check, so a
   * nineteenth row moving for a reason nobody named fails this scenario.
   */
  it('accounts for EVERY tokens.js and tokens.d.ts delta, with nothing left over', () => {
    const builtBefore = withoutPostMigrationLines(built('tokens.js'))
    const builtJs = withoutFragments(
      jsBeforeFollowingRoot(builtBefore),
      MARK_JS_LINE,
      ...LAYOUT_SIZE_JS_LINES,
    )
    const jsDeltas = lineDeltas(fixture('tokens.js'), withoutColorLayerDocExpansion(builtJs))
    const jsHeader = jsDeltas.filter((d) => d.before.includes('The DTCG token set'))
    const jsNumeric = jsDeltas.filter((d) => d.after === d.before.replaceAll('"', ''))
    const jsShadow = jsDeltas.filter((d) => d.before.includes('--nave-shadow-'))

    expect(jsHeader).toHaveLength(1)
    expect(jsNumeric).toHaveLength(18)
    expect(jsShadow).toHaveLength(3)
    expect(jsHeader.length + jsNumeric.length + jsShadow.length).toBe(jsDeltas.length)
    for (const delta of jsHeader) expect(delta.after).toContain('DTCG 2025.10 token set')

    const builtDts = withoutFragments(
      withoutColorPropertyNameBlock(built('tokens.d.ts')),
      MARK_DTS_LINE,
      ...LAYOUT_SIZE_DTS_LINES,
    )
    const dtsDeltas = lineDeltas(fixture('tokens.d.ts'), withoutColorLayerDocExpansion(builtDts))
    const dtsHeader = dtsDeltas.filter((d) => d.before.includes('The DTCG token set'))
    const dtsTypes = dtsDeltas.filter((d) => d.after === d.before.replace(/: string$/, ': number'))

    expect(dtsHeader).toHaveLength(1)
    expect(dtsTypes).toHaveLength(18)
    expect(dtsHeader.length + dtsTypes.length).toBe(dtsDeltas.length)
  })

  it('refuses to trim a tokens.d.ts suffix that is anything other than the ColorPropertyName block', () => {
    const withExtra = `${built('tokens.d.ts')}export declare type Unaccounted = 1\n`
    expect(() => withoutColorPropertyNameBlock(withExtra)).toThrow()
  })
})

describe('AC-token-build-45 covers: R45 (the adjacency declaration SET, compared as triples)', () => {
  const frozen = JSON.parse(fixture('adjacency-triples.json')) as string[]

  const migrated = adjacencyTriplesBeforeLaterAdditions(
    source.$extensions['dev.navecss.theming'].adjacency,
  )

  it('preserves the triple set element for element, not merely its size', () => {
    expect(migrated).toEqual(frozen)
    expect(new Set(migrated)).toEqual(new Set(frozen))
    expect([...frozen].every((triple) => migrated.includes(triple))).toBe(true)
    expect([...migrated].every((triple) => frozen.includes(triple))).toBe(true)
  })

  it('declares no triple twice, the post-migration ones the lift removes included', () => {
    const all = adjacencyTriples(source.$extensions['dev.navecss.theming'].adjacency)

    expect(new Set(all).size).toBe(all.length)
  })

  it('is written so a count-preserving, membership-changing migration FAILS', () => {
    const block = source.$extensions['dev.navecss.theming'].adjacency
    const tampered = structuredClone(block)
    // A pair the migration owned: tampering with a post-migration one would trip the
    // lift's own presence check instead of the verdict this row is about.
    const [target] = Object.entries(tampered).flatMap(([subject, pairs]) =>
      Array.isArray(pairs)
        ? pairs.filter(
            (pair) =>
              !POST_MIGRATION_ADJACENCY_TRIPLES.has(`${subject}|${pair.against}|${pair.class}`),
          )
        : [],
    )
    if (!target) throw new Error('no pre-migration pair to tamper with')
    // Same subject, same class, same pair count: only WHO the pair points at changes.
    target.against = `${target.against}--tampered-for-test`

    const tamperedTriples = adjacencyTriplesBeforeLaterAdditions(tampered)

    expect(tamperedTriples).toHaveLength(frozen.length)
    expect(tamperedTriples).not.toEqual(frozen)
  })

  it('keeps the adjacency keys DOTTED, never de-dotted to satisfy the format’s name rule', () => {
    const subjects = Object.keys(source.$extensions['dev.navecss.theming'].adjacency).filter(
      (key) => key !== 'comment',
    )

    expect(subjects).toContain('content.primary')
    expect(subjects).toContain('border.focus')
    expect(subjects.filter((key) => key.includes('.')).length).toBeGreaterThan(0)
    expect(subjects.some((key) => key.includes('-') && !key.includes('.'))).toBe(false)
  })
})

describe('AC-token-build-46 covers: R46 (JSON types reach tokens.js, and the .d.ts says so)', () => {
  const NUMERIC_ROWS = 18

  it('emits all 18 fontWeight, lineHeight, opacity and layer values as JavaScript numbers', () => {
    const js = built('tokens.js')
    const numeric = js.matchAll(/^ {2}'(--nave-[\w-]+)': (-?[\d.]+),$/gm).toArray()
    expect(numeric).toHaveLength(NUMERIC_ROWS)
    expect(js).toContain("'--nave-font-weight-regular': 400,")
    expect(js).toContain("'--nave-line-height-base': 1.5,")
    expect(js).toContain("'--nave-opacity-disabled': 0.4,")
    expect(js).toContain("'--nave-layer-base': 0,")
  })

  it('types the shipped token map so TokenValue admits both string and number, never string alone', () => {
    const dts = built('tokens.d.ts')
    expect(dts).toContain("'--nave-font-weight-regular': number")
    expect(dts).toContain("'--nave-font-size-md': string")
    expect(dts).toMatch(/export declare type TokenValue = typeof tokens\[TokenName]/)
  })

  it('fails against the pre-migration build, where every value was a quoted string', () => {
    expect(fixture('tokens.js')).toContain(`'--nave-font-weight-regular': "400",`)
    expect(fixture('tokens.d.ts')).toContain("'--nave-font-weight-regular': string")
  })
})
