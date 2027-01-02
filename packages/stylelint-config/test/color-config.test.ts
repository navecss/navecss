/**
 * AC-consumer-constraints 45 to 47: the color config at `@navecss/stylelint-config/color`, used
 * the ways a consumer's project uses it, and held to the default export it is a part of.
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import stylelint, { type Config } from 'stylelint'
import { describe, expect, it } from 'vitest'

import color from '../color.js'
import config, { colorConfig } from '../index.js'
import { cssPropertyNames, isColorProperty, isMatchedByEntry } from './helpers/css-properties.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const PACKAGE = '@navecss/stylelint-config'
const COLOR = `${PACKAGE}/color`
const STRICT_VALUE = 'scale-unlimited/declaration-strict-value'

/**
 * The rule of each warning `css` gets in `file` under `consumerConfig`, resolved as a config at
 * this repository's root. Throws on an option stylelint calls invalid.
 */
async function rulesReported(
  consumerConfig: Config,
  css: string,
  file = 'old/a.css',
): Promise<string[]> {
  const { results } = await stylelint.lint({
    code: css,
    codeFilename: path.join(ROOT, file),
    config: consumerConfig,
    configBasedir: ROOT,
  })
  expect(results[0]!.invalidOptionWarnings).toEqual([])
  return results[0]!.warnings.map((warning) => warning.rule)
}

const inRule = (declaration: string): string => `.a { ${declaration}; }`

const IN_OVERRIDE: Config = {
  extends: [PACKAGE],
  rules: { 'at-rule-no-unknown': true },
  overrides: [{ files: ['old/**/*.css'], extends: [COLOR] }],
}
const ALONE: Config = { extends: [COLOR] }

const REPORTED = [
  'color: red',
  'background-color: #fff',
  'border-color: red',
  'border-top: 1px solid red',
  'border: 1px solid red',
  'background: red',
  'outline: 1px solid red',
  'column-rule: 1px solid red',
  'fill: red',
  'stroke: #000',
  'accent-color: red',
  'caret-color: red',
  'scrollbar-color: red blue',
  'text-decoration-color: red',
  'flood-color: red',
]

const NOT_REPORTED = [
  'padding: 13px',
  'margin: 7px',
  'font-size: 14px',
  'z-index: 999',
  'opacity: 0.5',
  'border-radius: 3px',
  'box-shadow: 0 1px 2px red',
  'box-shadow: 0 1px 2px var(--x)',
  'transition-duration: 300ms',
  'color: var(--x)',
  'color: transparent',
  'color: CanvasText',
  'fill: none',
  'accent-color: auto',
  'border: red 1px solid',
]

describe('AC-consumer-constraints-45 covers: R26 (the color config reports colors and nothing else, however it is used)', () => {
  describe.each([
    ['in an override of a project that extends the package', IN_OVERRIDE],
    ['as the only config', ALONE],
  ])('%s', (_, consumerConfig) => {
    it.each(REPORTED)('%s gets one report, from the strict-value rule', async (declaration) => {
      expect(await rulesReported(consumerConfig, inRule(declaration))).toEqual([STRICT_VALUE])
    })

    it.each(NOT_REPORTED)('%s is not reported', async (declaration) => {
      expect(await rulesReported(consumerConfig, inRule(declaration))).toEqual([])
    })
  })

  it("the package's other checks stay on in the override's files, and @nave stays known", async () => {
    expect(await rulesReported(IN_OVERRIDE, inRule('outline: none'))).toEqual([
      'declaration-property-value-disallowed-list',
    ])
    expect(await rulesReported(IN_OVERRIDE, inRule('color: var(--nave-typo)'))).toEqual([
      '@navecss/declared-custom-properties',
    ])
    expect(await rulesReported(IN_OVERRIDE, inRule('@nave interactive'))).toEqual([])
  })

  it('a file outside the override gets the full value check', async () => {
    expect(await rulesReported(IN_OVERRIDE, inRule('padding: 13px'), 'new/a.css')).toEqual([
      STRICT_VALUE,
    ])
  })

  it('used alone, it brings neither the outline check nor the declared-names check', async () => {
    expect(await rulesReported(ALONE, inRule('outline: none'))).toEqual([])
    expect(await rulesReported(ALONE, inRule('color: var(--nave-typo)'))).toEqual([])
  })

  it('in one extends list, the later of the two configs decides', async () => {
    const padding = inRule('padding: 13px')
    expect(await rulesReported({ extends: [PACKAGE, COLOR] }, padding)).toEqual([])
    expect(await rulesReported({ extends: [COLOR, PACKAGE] }, padding)).toEqual([STRICT_VALUE])
  })

  it("over a setting in the project's own rules, an override has to spread the config: one that extends it changes nothing", async () => {
    const withOverride = (override: object): Config => ({
      extends: [PACKAGE],
      rules: { [STRICT_VALUE]: config.rules![STRICT_VALUE] as unknown },
      overrides: [{ files: ['old/**/*.css'], ...override }],
    })
    const spread = withOverride(color)
    expect(await rulesReported(spread, inRule('color: red'))).toEqual([STRICT_VALUE])
    expect(await rulesReported(spread, inRule('padding: 13px'))).toEqual([])
    expect(
      await rulesReported(withOverride({ extends: [COLOR] }), inRule('padding: 13px')),
    ).toEqual([STRICT_VALUE])
  })
})

interface StrictValueOptions {
  readonly ignoreValues: Record<string, string>
}

const strictValueOf = ({ rules }: Config): [string[], StrictValueOptions] =>
  rules![STRICT_VALUE] as [string[], StrictValueOptions]

const [defaultEntries, defaultOptions] = strictValueOf(config)
const [colorEntries, colorOptions] = strictValueOf(color)

describe('AC-consumer-constraints-46 covers: R26 (the color config is a part of the default export)', () => {
  it("each entry is one of the default export's, with the same allowed value", () => {
    expect(colorEntries.length).toBeGreaterThan(0)
    for (const entry of colorEntries) {
      expect(defaultEntries).toContain(entry)
      expect(colorOptions.ignoreValues[entry]).toBe(defaultOptions.ignoreValues[entry])
    }
  })

  it("every other option is the default export's, the message included", () => {
    const { ignoreValues: _color, ...colorRest } = colorOptions
    const { ignoreValues: _default, ...defaultRest } = defaultOptions
    expect(defaultRest).toHaveProperty('message')
    expect(colorRest).toEqual(defaultRest)
  })

  it.each([
    ['the default export', defaultEntries, defaultOptions],
    ['the color config', colorEntries, colorOptions],
  ])('in %s, the ignoreValues keys are the property list, in its order', (_, entries, options) => {
    expect(Object.keys(options.ignoreValues)).toEqual(entries)
  })

  it("holds plugins and rules only: one rule, and the default export's own plugin object for it", () => {
    expect(Object.keys(color)).toEqual(['plugins', 'rules'])
    expect(Object.keys(color.rules!)).toEqual([STRICT_VALUE])
    const strictValuePlugin = [config.plugins]
      .flat()
      .find((plugin) => (plugin as { ruleName?: string }).ruleName === STRICT_VALUE)
    expect(strictValuePlugin).toBeDefined()
    expect(color.plugins).toHaveLength(1)
    expect([color.plugins].flat()[0]).toBe(strictValuePlugin)
  })

  it('colorConfig of the root entry is the same object', () => {
    expect(colorConfig).toBe(color)
  })
})

// Over mdn-data's property list and css-tree's grammar, never anything from this package.
const properties = cssPropertyNames().filter((name) => !name.startsWith('-'))
const colorProperties = properties.filter((name) => isColorProperty(name))

/**
 * The entries of `entries` that match at least one color property and are not in `others`.
 */
function colorEntriesMissingFrom(entries: readonly string[], others: readonly string[]): string[] {
  return entries.filter(
    (entry) =>
      !others.includes(entry) && colorProperties.some((name) => isMatchedByEntry(entry, name)),
  )
}

/**
 * The entries that match no property of the list above, so nothing says whether they are colors.
 */
function unknownEntries(entries: readonly string[]): string[] {
  return entries.filter((entry) => properties.every((name) => !isMatchedByEntry(entry, name)))
}

describe('AC-consumer-constraints-47 covers: R26 (the color config holds every color entry of the default export, and no other)', () => {
  it('the color properties are found (control: the definition is not empty)', () => {
    expect(colorProperties).toEqual(
      expect.arrayContaining(['color', 'border-top-color', 'fill', 'stroke', 'scrollbar-color']),
    )
  })

  it("no color entry of the default export is missing, and every entry's properties are known", () => {
    expect(colorEntriesMissingFrom(defaultEntries, colorEntries)).toEqual([])
    expect(unknownEntries(defaultEntries)).toEqual([])
  })

  it('every entry of the color config matches a color property, and nothing else', () => {
    for (const entry of colorEntries) {
      const matched = properties.filter((name) => isMatchedByEntry(entry, name))
      expect(matched, `${entry} matches no property`).not.toEqual([])
      expect(matched.filter((name) => !colorProperties.includes(name))).toEqual([])
    }
  })

  it.each(['text-emphasis', 'fill'])(
    'an entry for %s in the default export only is seen (control)',
    (entry) => {
      const others = colorEntries.filter((other) => other !== entry)
      const withEntry = [...new Set([...defaultEntries, entry])]
      expect(colorEntriesMissingFrom(withEntry, others)).toEqual([entry])
    },
  )

  it('an entry that names no known property is seen (control)', () => {
    expect(unknownEntries([...defaultEntries, 'not-a-css-property'])).toEqual([
      'not-a-css-property',
    ])
  })
})
