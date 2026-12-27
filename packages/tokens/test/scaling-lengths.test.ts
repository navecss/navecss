/**
 * Lengths follow the page's root font size: spacing and radius in `rem`, border widths in whole
 * pixels that never go below their size at a 16px root. Read from the built artifacts and from
 * `tokens.json`; what a browser computes from them is in `@navecss/base-ui`'s engine rows.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'

import { build } from '../src/facade.ts'
import { kebabName } from '../src/token-name.ts'
import { buildBudget } from './helpers/build-budget.ts'
import { registrations, rootDeclarations } from './helpers/built-css.ts'
import { registerScratchCleanup, scratchDir } from './helpers/scratch-dir.ts'
import {
  dimensionsIn,
  resolvedValue,
  sourceTokens,
  type SourceTree,
} from './helpers/token-source.ts'

registerScratchCleanup()

const PACKAGE_ROOT = path.resolve(import.meta.dirname, '..')
const DIST = path.join(PACKAGE_ROOT, 'dist')
const read = (file: string): string => readFileSync(path.join(PACKAGE_ROOT, file), 'utf8')

const css = read('dist/tokens.css')
const declared = rootDeclarations(css)
const source = JSON.parse(read('tokens.json')) as SourceTree
const copyOfSource = (): SourceTree => structuredClone(source)

const nameOf = (tokenPath: string): string => `--nave-${kebabName(tokenPath.split('.'))}`

const tokenAt = (tree: SourceTree, tokenPath: string): { $value: unknown } =>
  tokenPath
    .split('.')
    .reduce<SourceTree>((node, key) => node[key] as SourceTree, tree) as unknown as {
    $value: unknown
  }

const buildFrom = async (tree: SourceTree): Promise<{ css: string }> => {
  const dir = scratchDir('navecss-scaling-lengths-')
  const file = path.join(dir, 'source.json')
  writeFileSync(file, JSON.stringify(tree))
  const outDir = path.join(dir, 'out')
  await build({ outDir, seed: '#0f766e', source: file })
  return { css: readFileSync(path.join(outDir, 'tokens.css'), 'utf8') }
}

/**
 * What is wrong with one emitted `spacing` or `radius` value, given the value its source resolves to.
 */
const lengthProblem = (
  tokenPath: string,
  value: unknown,
  emitted: string | undefined,
): string | undefined => {
  if (tokenPath === 'radius.full') return emitted === '9999px' ? undefined : 'is not 9999px'
  const { unit, value: size } = value as { unit: string; value: number }
  if (size === 0) return /^0(?:px|rem)?$/.test(emitted ?? '') ? undefined : 'is not zero'
  if (unit !== 'rem') return `is written in ${unit}`
  return emitted === `${size}rem` ? undefined : `is emitted as ${emitted}`
}

/**
 * The `spacing` and `radius` tokens of a source that are not emitted as the `rem` they are written in.
 */
const lengthProblems = (tree: SourceTree, emitted: ReadonlyMap<string, string>): string[] =>
  sourceTokens(tree)
    .map(([tokenPath]) => tokenPath)
    .filter((tokenPath) => /^(?:spacing|radius)\./.test(tokenPath))
    .flatMap((tokenPath) => {
      const problem = lengthProblem(
        tokenPath,
        resolvedValue(tree, tokenPath),
        emitted.get(nameOf(tokenPath)),
      )
      return problem === undefined ? [] : [`${tokenPath} ${problem}`]
    })

describe('AC-scaling-lengths-01 covers: R1 (spacing and radius are emitted in rem)', () => {
  it('emits each non-zero spacing and radius token as the rem its source says, and keeps the pill and the zeros', () => {
    const judged = declared.keys().filter((name) => /^--nave-(?:spacing|radius)-/.test(name))

    expect(judged.toArray().length).toBeGreaterThan(15)
    expect(lengthProblems(source, declared)).toEqual([])
  })

  it('names a spacing token written back in px (control)', () => {
    const copy = copyOfSource()
    tokenAt(copy, 'spacing.content.md').$value = { unit: 'px', value: 16 }

    expect(lengthProblems(copy, declared)).toEqual(['spacing.content.md is written in px'])
  })
})

describe('AC-scaling-lengths-02 covers: R2 (border widths are whole pixels with a smallest size)', () => {
  it.each([
    ['sm', 'round(down, max(1px, 0.0625rem), 1px)'],
    ['focus', 'round(down, max(2px, 0.125rem), 1px)'],
    ['mark', 'round(down, max(2px, 0.125rem), 1px)'],
    ['lg', 'round(down, max(4px, 0.25rem), 2px)'],
  ])('emits border-width.%s as %s', (name, value) => {
    expect(declared.get(`--nave-border-width-${name}`)).toBe(value)
  })

  it('keeps border-width.none at zero', () => {
    expect(declared.get('--nave-border-width-none')).toMatch(/^0(?:px|rem)?$/)
  })
})

describe('AC-scaling-lengths-07 covers: R6 (what stays in em, by its bytes)', () => {
  it('keeps the em and media breakpoint exports in em', async () => {
    const breakpoints = (await import(
      pathToFileURL(path.join(DIST, 'breakpoints.js')).href
    )) as Record<string, Record<string, string>>
    const values = Object.entries(breakpoints)
      .filter(([name]) => /em|media/i.test(name))
      .flatMap(([, group]) => Object.values(group))

    expect(values.length).toBeGreaterThan(4)
    expect(values.filter((value) => !/[\d.]em\b/.test(value) || /px|rem/.test(value))).toEqual([])
  })

  it('keeps every letter-spacing value in em', () => {
    const tracking = declared
      .entries()
      .filter(([name]) => name.startsWith('--nave-letter-spacing-'))
      .toArray()

    expect(tracking).toHaveLength(3)
    expect(tracking.filter(([, value]) => !/^-?[\d.]+em$/.test(value))).toEqual([])
  })
})

const FONT_RELATIVE = /[\d.](?:rem|em)\b/

/**
 * What a sheet registers that it may not, and what it leaves out that it may not: a value that
 * reads a font size is never registered, and a `<length>` that is an absolute px or a zero is.
 */
const registrationProblems = (sheet: string, lengthNames: ReadonlySet<string>): string[] => {
  const values = rootDeclarations(sheet)
  const registered = registrations(sheet)
  const relative = registered
    .keys()
    .filter((name) => FONT_RELATIVE.test(values.get(name) ?? ''))
    .map((name) => `${name} is registered and reads a font size`)
  const missing = values
    .entries()
    .filter(([name, value]) => lengthNames.has(name) && /^-?[\d.]+(?:px)?$/.test(value))
    .filter(([name]) => registered.get(name)?.syntax !== '<length>')
    .map(([name]) => `${name} is an absolute length and is not registered`)
  return [...relative, ...missing]
}

const lengthNamesOf = (tree: SourceTree): Set<string> =>
  new Set(
    sourceTokens(tree)
      .filter(([tokenPath, token]) => token.$type === 'dimension' && !tokenPath.startsWith('_'))
      .map(([tokenPath]) => nameOf(tokenPath)),
  )

const REGISTRATION_COMMENT = `/**
 * An @property declaration gives a custom property a type:
 *   - an override of the wrong type is ignored, not passed on to the
 *     declaration that reads it
 *   - a transition on the custom property itself can run
 *
 * Only tokens whose initial-value is computationally independent are
 * registered. A length that follows a font size (rem, em, or a function
 * that holds one) cannot be, so most lengths ship as plain custom
 * properties below. The browser does not reject an invalid override of one
 * of those: it drops the declaration that reads it.
 */
`

describe('AC-scaling-lengths-09 covers: R8 (no token that follows a font size is registered)', () => {
  it('registers no token whose value reads a font size, and every length that does not', () => {
    const registered = registrations(css)

    expect(registrationProblems(css, lengthNamesOf(source))).toEqual([])
    expect(
      ['border-width-none', 'radius-none', 'radius-full'].filter(
        (name) => registered.get(`--nave-${name}`)?.syntax !== '<length>',
      ),
    ).toEqual([])
  })

  it(
    'registers a px border width a consumer writes in a source of their own',
    { timeout: buildBudget(1) },
    async () => {
      const copy = copyOfSource()
      const borderWidth = copy.borderWidth as SourceTree
      borderWidth.sm = { $type: 'dimension', $value: { unit: 'px', value: 1 } }
      const { css: consumerCss } = await buildFrom(copy)

      expect(rootDeclarations(consumerCss).get('--nave-border-width-sm')).toBe('1px')
      expect(registrationProblems(consumerCss, lengthNamesOf(copy))).toEqual([])
      expect(registrations(consumerCss).get('--nave-border-width-sm')).toEqual({
        initialValue: '1px',
        syntax: '<length>',
      })
    },
  )

  it('heads the registrations with a comment that is true of them: most lengths are not registered', () => {
    const lengths = lengthNamesOf(source)
    const registered = registrations(css)
    const plain = lengths.difference(new Set(registered.keys()))

    expect(css).toContain(REGISTRATION_COMMENT)
    expect(plain.size).toBeGreaterThan(lengths.size / 2)
    expect([...plain].filter((name) => !FONT_RELATIVE.test(declared.get(name) ?? ''))).toEqual([])
  })

  it('names a rem token registered with a px initial-value (control)', () => {
    const planted = `@property --nave-spacing-content-md { syntax: '<length>'; inherits: true; initial-value: 16px; }\n${css}`

    expect(registrationProblems(planted, lengthNamesOf(source))).toEqual([
      '--nave-spacing-content-md is registered and reads a font size',
    ])
  })
})

/**
 * The px lengths `tokens.json` may hold, by token path, each with the reason it is not in `rem`.
 */
const PX_EXCEPTIONS: Readonly<Record<string, string>> = {
  'radius.full': 'A pill: any radius larger than half the box draws the same corner.',
}

const pxProblems = (tree: SourceTree): string[] =>
  dimensionsIn(tree)
    .filter(({ unit, value }) => unit === 'px' && value !== 0)
    .filter(({ path: at }) => PX_EXCEPTIONS[at] === undefined)
    .map(({ path: at, value }) => `${at}: ${value}px`)

describe('AC-scaling-lengths-14 covers: R10 (a px length in tokens.json fails)', () => {
  it('holds no px but the zeros and the fully round radius', () => {
    expect(dimensionsIn(source).length).toBeGreaterThan(40)
    expect(pxProblems(source)).toEqual([])
    expect(resolvedValue(source, 'radius.full')).toEqual({ unit: 'px', value: 9999 })
  })

  it('names a px planted in a spacing token (control)', () => {
    const copy = copyOfSource()
    tokenAt(copy, 'spacing.control.sm').$value = { unit: 'px', value: 4 }

    expect(pxProblems(copy)).toEqual(['spacing.control.sm: 4px'])
  })

  it('names a px planted in a member of a composite value (control)', () => {
    const copy = copyOfSource()
    const [layer] = tokenAt(copy, 'shadow.raised').$value as SourceTree[]
    layer!.blur = { unit: 'px', value: 4 }

    expect(pxProblems(copy)).toEqual(['shadow.raised[0].blur: 4px'])
  })

  it('names the fully round value on another radius (control)', () => {
    const copy = copyOfSource()
    tokenAt(copy, 'radius.card').$value = { unit: 'px', value: 9999 }

    expect(pxProblems(copy)).toEqual(['radius.card: 9999px'])
  })
})

const exportProblems = (
  exported: Readonly<Record<string, number | string>>,
  sheet: ReadonlyMap<string, string>,
): string[] => [
  ...Object.entries(exported)
    .filter(([name, value]) => sheet.get(name) !== String(value))
    .map(([name, value]) => `${name}: ${value} is not ${sheet.get(name)}`),
  ...sheet
    .keys()
    .filter((name) => !name.startsWith('--nave-color-') && !Object.hasOwn(exported, name))
    .map((name) => `${name} is not exported`),
]

const loadExport = async (): Promise<Record<string, number | string>> => {
  const module_ = (await import(pathToFileURL(path.join(DIST, 'tokens.js')).href)) as {
    tokens: Record<string, number | string>
  }
  return module_.tokens
}

describe('AC-scaling-lengths-17 covers: R11 (the JavaScript export says what the stylesheet says)', () => {
  it('exports for every key the text the stylesheet declares for it, the border widths included', async () => {
    const exported = await loadExport()
    const keys = read('dist/tokens.d.ts').match(/^ {2}(?:readonly )?'--nave-[\w-]+': /gm) ?? []

    expect(exportProblems(exported, declared)).toEqual([])
    expect(Object.keys(exported)).toHaveLength(keys.length)
    expect(exported['--nave-border-width-focus']).toBe('round(down, max(2px, 0.125rem), 1px)')
    expect(exported['--nave-spacing-content-md']).toBe('1rem')
  })

  it('types every spacing, radius and border width as a string', () => {
    const types = read('dist/tokens.d.ts')
      .matchAll(/'--nave-(?:spacing|radius|border-width)-[\w-]+': (\w+)/g)
      .map((match) => match[1])
      .toArray()

    expect(types.length).toBeGreaterThan(20)
    expect(new Set(types)).toEqual(new Set(['string']))
  })

  it('names a border width exported as the plain rem (control)', async () => {
    const copy = { ...(await loadExport()), '--nave-border-width-focus': '0.125rem' }

    expect(exportProblems(copy, declared)).toEqual([
      '--nave-border-width-focus: 0.125rem is not round(down, max(2px, 0.125rem), 1px)',
    ])
  })

  it('names a token the export lacks (control)', async () => {
    const { '--nave-spacing-content-md': _, ...copy } = await loadExport()

    expect(exportProblems(copy, declared)).toEqual(['--nave-spacing-content-md is not exported'])
  })
})
