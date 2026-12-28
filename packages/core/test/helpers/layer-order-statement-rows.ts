/**
 * The rows of the order statement Nave's PostCSS plugins write, each a stylesheet and what comes
 * out of it. Core's tests run them through `@navecss/core/postcss` and prune's through
 * `@navecss/prune/postcss`: both give these bytes. Not a test file and registers no tests.
 */

/**
 * Nave's seven layer names, in the contract's order.
 */
export const NAMES =
  'tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, overrides'

/**
 * The statement a stylesheet gets when its first rule of a Nave layer is not a list.
 */
export const STATEMENT = `@layer ${NAMES};`

/**
 * One stylesheet, and the statement it gets.
 */
export interface StatementRow {
  readonly row: string
  readonly css: string
  /**
   * The text the statement goes immediately before, found from the end of the stylesheet; absent
   * for a stylesheet that comes back byte for byte.
   */
  readonly before?: string
  /**
   * The statement's names, Nave's seven when omitted.
   */
  readonly names?: string
}

/**
 * What a plugin returns for the row: its stylesheet with the statement inserted, and nothing else
 * changed.
 */
export function expectedOf({ row, css, before, names = NAMES }: StatementRow): string {
  if (before === undefined) return css
  const at = css.lastIndexOf(before)
  if (at === -1) throw new Error(`row ${row}: "${before}" is not in the stylesheet`)
  return `${css.slice(0, at)}@layer ${names};${css.slice(at)}`
}

/**
 * The rows of one plain list of stylesheets, each getting the statement before `before(css)`.
 */
const each = (
  row: string,
  sheets: readonly string[],
  before?: (css: string) => string,
): StatementRow[] =>
  sheets.map((css) => ({ row, css, ...(before !== undefined && { before: before(css) }) }))

const whole = (css: string): string => css

/**
 * AC-layer-order-statement-01: which stylesheets get a statement.
 */
export const WHICH_ROWS: readonly StatementRow[] = [
  ...each('a', ['@layer components.consumer {}'], whole),
  ...each(
    'b',
    [
      '@layer tokens {}',
      '@layer components {}',
      '@layer components.consumer.card {}',
      '@layer tokens { @layer defaults {} }',
    ],
    whole,
  ),
  ...each(
    'c',
    [
      '@LAYER components.consumer {}',
      String.raw`@layer comp\onents.consumer {}`,
      String.raw`@l\61yer components.consumer {}`,
      String.raw`@media print { @LAYE\52  overrides {} }`,
    ],
    whole,
  ),
  ...each(
    'd',
    [
      '@media print { @layer overrides {} }',
      '@supports (display: grid) { @layer overrides {} }',
      '@container (min-width: 0px) { @layer overrides {} }',
      '.a { @layer overrides {} }',
      '@media print { @layer overrides; }',
    ],
    whole,
  ),
  ...each('e', ['@layer mine { @layer components.consumer {} }']),
  ...each('f', [
    '.a { @layer components.consumer; }',
    '@layer a b, components;',
    '@layer components . consumer;',
    String.raw`@layer\62  components;`,
  ]),
  ...each('g', ['@layer Components.consumer {}', '@layer mine {}']),
  ...each('h', ['@import "a.css" layer(overrides);']),
]

/**
 * AC-layer-order-statement-02: where the statement goes.
 */
export const WHERE_ROWS: readonly StatementRow[] = [
  {
    row: 'a',
    css: '@charset "utf-8";\n@import "a.css";\n.x {}\n@layer components.consumer {}',
    before: '@layer',
  },
  { row: 'b', css: '@layer mine;\n@layer components.consumer {}', before: '@layer components' },
  { row: 'c', css: '/* c */\n\n@layer overrides {}', before: '@layer' },
  {
    row: 'd',
    css: '@layer mine {}\n@media print {\n  @layer overrides {}\n}\n@layer components.consumer {}',
    before: '@media',
  },
  { row: 'e', css: '.a {}\n.b { @layer overrides {} }', before: '.b' },
  { row: 'f', css: '@layer components.consumer;\n@import "a.css";', before: '@layer' },
  {
    row: 'g',
    css: '@import "a.css" layer(overrides);\n@layer components.consumer {}',
    before: '@layer',
  },
]

/**
 * AC-layer-order-statement-03: what the statement says when the first such rule is a list, and,
 * from row k on, that a list which is not that rule is not read.
 */
export const LIST_ROWS: readonly StatementRow[] = [
  {
    row: 'a',
    css: '@layer theme, base, components, utilities;',
    names:
      'theme, base, tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, utilities, overrides',
  },
  {
    row: 'b',
    css: '@layer components.card, mine;',
    names:
      'tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, mine, overrides',
  },
  {
    row: 'c',
    css: '@layer tokens.brand, mine;',
    names:
      'tokens.defaults, tokens.presets, mine, reset, atomic, components.nave, components.consumer, overrides',
  },
  {
    row: 'd',
    css: '@layer components.consumer.card, mine;',
    names:
      'tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, mine, overrides',
  },
  {
    row: 'e',
    css: '@layer mine, reset.x, b;',
    names:
      'mine, tokens.defaults, tokens.presets, reset, b, atomic, components.nave, components.consumer, overrides',
  },
  { row: 'f', css: '@layer overrides, components, base;', names: `${NAMES}, base` },
  {
    row: 'g',
    css: '@layer a, tokens, a, reset, reset;',
    names:
      'a, tokens.defaults, tokens.presets, a, reset, atomic, components.nave, components.consumer, overrides',
  },
  {
    row: 'h',
    css: String.raw`@layer theme /* t */, my\.own, overrides;`,
    names: String.raw`theme, my\.own, ${NAMES}`,
  },
  {
    row: 'h',
    css: String.raw`@layer my\,own, components;`,
    names: String.raw`my\,own, tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, overrides`,
  },
  {
    row: 'h',
    css: String.raw`@layer a\ , reset;`,
    names: String.raw`a\ , tokens.defaults, tokens.presets, reset, atomic, components.nave, components.consumer, overrides`,
  },
  {
    row: 'h',
    css: String.raw`@layer reset, a\ ;`,
    names: String.raw`tokens.defaults, tokens.presets, reset, a\ , atomic, components.nave, components.consumer, overrides`,
  },
  {
    row: 'i',
    css: String.raw`@LAYER Overrides, c\6Fmponents;`,
    names: `Overrides, ${NAMES}`,
  },
  {
    row: 'i',
    css: String.raw`@l\61yer reset, vendor, atomic;`,
    names:
      'tokens.defaults, tokens.presets, reset, vendor, atomic, components.nave, components.consumer, overrides',
  },
  {
    row: 'j',
    css: '@layer tokens, reset, mine, atomic, components, overrides;',
    names:
      'tokens.defaults, tokens.presets, reset, mine, atomic, components.nave, components.consumer, overrides',
  },
  {
    row: 'k',
    css: '@layer theme, base;\n@layer base, components;',
    names: `base, ${NAMES}`,
    before: '@layer base',
  },
  { row: 'l', css: '@media print { @layer theme, components; }', before: '@media' },
  {
    row: 'm',
    css: '@layer overrides {}\n@layer theme, components;',
    before: '@layer overrides',
  },
].map((row) => ({ before: row.css, ...row }))

/**
 * AC-layer-order-statement-04: the stylesheets that settle the order themselves come back byte
 * for byte, and the ones that only look as if they do get the statement.
 */
export const SETTLED_ROWS: readonly StatementRow[] = [
  ...each('settled', [
    STATEMENT,
    `${STATEMENT}\n@layer components.consumer {}`,
    `@layer theme, ${NAMES}, utilities;`,
    String.raw`@l\61yer ${NAMES};`,
    '@layer tokens.defaults, tokens.presets, mine, reset, atomic, components.nave, components.consumer, overrides;',
  ]),
  {
    row: 'the parents stand in for no sublayer',
    css: '@layer tokens, reset, atomic, components, overrides;\n@layer components.consumer {}',
    before: '@layer tokens',
  },
  ...each(
    'only looks settled',
    [
      '@layer tokens.defaults, tokens.presets, atomic, reset, components.nave, components.consumer, overrides;',
      '@layer tokens.defaults, components.card, tokens.presets, reset, atomic, components.nave, components.consumer, overrides;',
      `@layer components.consumer {}\n${STATEMENT}`,
      `@media print { ${STATEMENT} }`,
    ],
    whole,
  ),
]

/**
 * Every row of AC-layer-order-statement-01 to -03.
 */
export const INPUT_ROWS: readonly StatementRow[] = [...WHICH_ROWS, ...WHERE_ROWS, ...LIST_ROWS]
