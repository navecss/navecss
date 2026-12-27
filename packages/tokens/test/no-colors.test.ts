/**
 * `@navecss/tokens/no-colors`: Nave's token stylesheet without the colours. It is reachable through
 * the export map and the packed file list, holds what `tokens.css` holds up to where the colours
 * start, writes into the same layer, and says nothing about the palette. Every set here is read
 * from the built files, and a row that finds its set empty fails.
 */
import { execFileSync, spawnSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

import {
  placedDeclarations,
  type Registration,
  registrations,
  rootDeclarations,
} from './helpers/built-css.ts'
import { coloursIn, isBlackWithAlpha } from './helpers/css-colours.ts'
import { registerScratchCleanup, scratchDir } from './helpers/scratch-dir.ts'

registerScratchCleanup()

const PACKAGE_ROOT = path.resolve(import.meta.dirname, '..')
const ENTRY = '@navecss/tokens/no-colors'
const THEMING_HEADER = '/* Nave theming'
const COLOUR_PREFIX = '--nave-color-'
const PROCESS_TIMEOUT_MS = 120_000

const readFrom = (dist: string, name: string): string => readFileSync(path.join(dist, name), 'utf8')
const built = (name: string): string => readFrom(path.join(PACKAGE_ROOT, 'dist'), name)
const readSheet = (): string => built('no-colors.css')

const isColourName = (name: string): boolean => name.startsWith(COLOUR_PREFIX)

/**
 * The stylesheet with its comments removed.
 */
const rulesOf = (css: string): string => css.replaceAll(/\/\*[\s\S]*?\*\//g, '')

/**
 * The stylesheet from its order statement on.
 */
const fromOrderStatement = (css: string): string => {
  const at = css.search(/^@layer [^{;]+;/m)
  if (at === -1) throw new Error('the stylesheet holds no order statement')
  return css.slice(at)
}

/**
 * `tokens.css` from its order statement to where the colours start.
 */
const beforeColours = (tokensCss: string): string => {
  const end = tokensCss.indexOf(THEMING_HEADER)
  if (end === -1) throw new Error('tokens.css holds no theming layer')
  return fromOrderStatement(tokensCss.slice(0, end))
}

const sorted = (names: Iterable<string>): string[] =>
  [...names].toSorted((a, b) => a.localeCompare(b))

/**
 * How two maps by custom property name differ, one line per name.
 */
function mapDifferences<T>(what: string, found: Map<string, T>, wanted: Map<string, T>): string[] {
  return sorted(new Set([...found.keys(), ...wanted.keys()])).flatMap((name) => {
    if (!wanted.has(name)) return [`${what} ${name} is not in tokens.css`]
    if (!found.has(name)) return [`${what} ${name} is missing`]
    const [a, b] = [JSON.stringify(found.get(name)), JSON.stringify(wanted.get(name))]
    return a === b ? [] : [`${what} ${name} is ${a}, and ${b} in tokens.css`]
  })
}

const withoutColours = <T>(map: Map<string, T>): Map<string, T> =>
  new Map([...map].filter(([name]) => !isColourName(name)))

/**
 * What a sheet declares and registers, against `tokens.css` without its colours.
 */
function differences(sheet: string, tokensCss: string): string[] {
  const declared = withoutColours(rootDeclarations(tokensCss))
  const registered: Map<string, Registration> = withoutColours(registrations(tokensCss))
  if (declared.size === 0 || registered.size === 0) return ['tokens.css gave an empty set']
  return [
    ...mapDifferences('declaration', rootDeclarations(sheet), declared),
    ...mapDifferences('@property', registrations(sheet), registered),
  ]
}

describe('AC-non-color-tokens-01: @navecss/tokens/no-colors is reachable', () => {
  it('AC-non-color-tokens-01: resolves to dist/no-colors.css, with the types target of ./css', () => {
    const req = createRequire(path.join(PACKAGE_ROOT, 'package.json'))
    const { exports } = req('@navecss/tokens/package.json') as {
      exports: Record<string, Record<string, string>>
    }

    expect(req.resolve(ENTRY)).toBe(path.join(PACKAGE_ROOT, 'dist', 'no-colors.css'))
    expect(existsSync(req.resolve(ENTRY))).toBe(true)
    expect(exports['./no-colors']?.types).toBe(exports['./css']?.types)
    expect(exports['./css']?.types).toBeDefined()
  })

  it(
    'AC-non-color-tokens-01: the packed file list holds dist/no-colors.css',
    { timeout: PROCESS_TIMEOUT_MS },
    () => {
      const raw = execFileSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], {
        cwd: PACKAGE_ROOT,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
      })
      const parsed = JSON.parse(raw) as Record<string, { files: { path: string }[] }>
      const files = Object.values(parsed)[0]!.files.map((file) => file.path)

      expect(files).toContain('dist/tokens.css')
      expect(files).toContain('dist/no-colors.css')
    },
  )
})

describe('AC-non-color-tokens-02: the sheet is tokens.css without its colours', () => {
  it('AC-non-color-tokens-02: tokens.css up to the colours is the sheet from its order statement, then one newline', () => {
    expect(beforeColours(built('tokens.css'))).toBe(`${fromOrderStatement(readSheet())}\n`)
  })

  it('AC-non-color-tokens-02: declares and registers every name of tokens.css that is no colour, with its value', () => {
    expect(differences(readSheet(), built('tokens.css'))).toEqual([])
  })

  it('AC-non-color-tokens-02: control, a changed value and a removed declaration are each named', () => {
    const sheet = readSheet()
    const changed = sheet.replace('--nave-spacing-content-md: ', '--nave-spacing-content-md: 9')
    const removed = sheet.replace(/^ {4}--nave-spacing-content-md: .*\n/m, '')

    expect(differences(changed, built('tokens.css'))).toEqual([
      expect.stringContaining('declaration --nave-spacing-content-md is "9'),
    ])
    expect(differences(removed, built('tokens.css'))).toEqual([
      'declaration --nave-spacing-content-md is missing',
    ])
  })

  it(
    'AC-non-color-tokens-02: a token added to the source reaches both sheets, its registration and the reduced-motion block included',
    { timeout: PROCESS_TIMEOUT_MS },
    () => {
      const dist = buildWithAddedTokens()
      const sheets = {
        'no-colors.css': readFrom(dist, 'no-colors.css'),
        'tokens.css': readFrom(dist, 'tokens.css'),
      }

      for (const [name, css] of Object.entries(sheets)) {
        const reduced = placedDeclarations(css).filter(
          ({ blocks, property }) =>
            property === '--nave-motion-duration-probe' &&
            blocks.some((block) => block.startsWith('@media (prefers-reduced-motion')),
        )

        expect(rootDeclarations(css).has('--nave-radius-probe'), name).toBe(true)
        expect(rootDeclarations(css).get('--nave-motion-duration-probe'), name).toBe('321ms')
        expect(registrations(css).get('--nave-motion-duration-probe')?.syntax, name).toBe('<time>')
        expect(registrations(css).get('--nave-radius-probe')?.syntax, name).toBe('<length>')
        expect(
          reduced.map(({ value }) => value),
          name,
        ).toEqual(['0.01ms'])
      }
      expect(differences(sheets['no-colors.css'], sheets['tokens.css'])).toEqual([])
    },
  )
})

/**
 * Runs the package's own build over a copy of it whose source has one more length and one more
 * motion duration, and returns the copy's `dist`.
 */
function buildWithAddedTokens(): string {
  const root = scratchDir('nave-no-colors-build-')
  const copy = path.join(root, 'packages', 'tokens')
  mkdirSync(copy, { recursive: true })
  for (const entry of ['build.ts', 'src', 'package.json', 'core-contract.recorded.json']) {
    cpSync(path.join(PACKAGE_ROOT, entry), path.join(copy, entry), { recursive: true })
  }
  symlinkSync(path.resolve(PACKAGE_ROOT, '../core'), path.join(root, 'packages', 'core'))
  const source = JSON.parse(readFileSync(path.join(PACKAGE_ROOT, 'tokens.json'), 'utf8')) as {
    motion: { duration: Record<string, unknown> }
    radius: Record<string, unknown>
  }
  source.radius.probe = { $type: 'dimension', $value: { unit: 'px', value: 0 } }
  source.motion.duration.probe = { $type: 'duration', $value: { unit: 'ms', value: 321 } }
  writeFileSync(path.join(copy, 'tokens.json'), JSON.stringify(source))
  const run = spawnSync(process.execPath, ['build.ts'], {
    cwd: copy,
    encoding: 'utf8',
    timeout: PROCESS_TIMEOUT_MS / 2,
  })
  if (run.status !== 0) throw new Error(`the build failed:\n${run.stdout}${run.stderr}`)
  return path.join(copy, 'dist')
}

describe('AC-non-color-tokens-03: the sheet opens with the order statement and writes tokens.defaults', () => {
  it('AC-non-color-tokens-03: its first at-rule is the statement core opens with', () => {
    const coreLayers = readFileSync(path.resolve(PACKAGE_ROOT, '../core/src/layers.css'), 'utf8')
    const first = (css: string): string | undefined => /@[^;{]+[;{]/.exec(rulesOf(css))?.[0]

    expect(first(coreLayers)).toMatch(/^@layer tokens\.defaults, .*;$/)
    expect(first(readSheet())).toBe(first(coreLayers))
    expect(rulesOf(readSheet()).trim().startsWith('@layer ')).toBe(true)
  })

  it('AC-non-color-tokens-03: every value it declares is inside @layer tokens.defaults', () => {
    const values = placedDeclarations(readSheet()).filter(
      ({ blocks }) => !blocks[0]?.startsWith('@property'),
    )

    expect(values.length).toBeGreaterThan(0)
    expect(values.filter(({ blocks }) => blocks[0] !== '@layer tokens.defaults')).toEqual([])
  })
})

/**
 * What a sheet says about the palette, one line each: a `--nave-color-*` name in a rule, a
 * `color-scheme`, and a colour outside the shadows or one that is not black with an alpha.
 */
function paletteProblems(sheet: string): string[] {
  const named = rulesOf(sheet).match(/--nave-color-[\w-]*/g) ?? []
  const placed = placedDeclarations(sheet)
  const schemes = placed.filter(({ property }) => property === 'color-scheme')
  const colours = placed.flatMap(({ property, value }) =>
    coloursIn(value).map((colour) => ({ colour, property })),
  )
  const outside = colours.filter(
    ({ colour, property }) => !property.startsWith('--nave-shadow-') || !isBlackWithAlpha(colour),
  )
  return [
    ...named.map((name) => `names ${name}`),
    ...schemes.map(({ value }) => `sets color-scheme: ${value}`),
    ...outside.map(({ colour, property }) => `${property} holds ${colour}`),
  ]
}

const withRootLine = (sheet: string, line: string): string => {
  const planted = sheet.replace('  :root {\n', () => `  :root {\n    ${line}\n`)
  if (planted === sheet) throw new Error('nothing was planted')
  return planted
}

describe('AC-non-color-tokens-04: the sheet says nothing about the palette', () => {
  it('AC-non-color-tokens-04: names no colour property, sets no color-scheme, and holds no colour but the shadows’ black', () => {
    const shadowColours = placedDeclarations(readSheet())
      .filter(({ property }) => property.startsWith('--nave-shadow-'))
      .flatMap(({ value }) => coloursIn(value))

    expect(shadowColours.length).toBeGreaterThan(0)
    expect(paletteProblems(readSheet())).toEqual([])
  })

  it.each([
    ['--nave-focus-ring-color: #000;', '--nave-focus-ring-color holds #000'],
    ['--nave-focus-ring-color: transparent;', '--nave-focus-ring-color holds transparent'],
    ['--nave-shadow-raised: 0 0 1px navy;', '--nave-shadow-raised holds navy'],
    ['--nave-shadow-raised: 0 0 1px oklch(0 0 0);', '--nave-shadow-raised holds oklch(0 0 0)'],
    ['color-scheme: light dark;', 'sets color-scheme: light dark'],
    ['--nave-x: var(--nave-color-tint);', 'names --nave-color-tint'],
    [
      '--nave-focus-ring-color: rgb(calc(min(1, 2)) 0 0);',
      '--nave-focus-ring-color holds rgb(calc(min(1, 2)) 0 0)',
    ],
  ])('AC-non-color-tokens-04: control, %s is reported', (line, problem) => {
    const planted = withRootLine(readSheet(), line)

    expect(paletteProblems(planted)).toEqual([problem])
  })
})

describe('AC-non-color-tokens-04: what the palette check reads', () => {
  it('AC-non-color-tokens-04: control, a colour in a last declaration with no semicolon is reported', () => {
    const planted = `${readSheet()}\n.a { --nave-focus-ring-color: navy }`

    expect(paletteProblems(planted)).toEqual(['--nave-focus-ring-color holds navy'])
  })

  it.each(['rgb(0 0 0 / 0)', 'rgba(0, 0, 0, 0)', 'oklch(0 0 0 / 0)'])(
    'AC-non-color-tokens-04: a shadow may hold %s, black with no opacity',
    (colour) => {
      const planted = withRootLine(readSheet(), `--nave-shadow-raised: 0 0 1px ${colour};`)

      expect(paletteProblems(planted)).toEqual([])
    },
  )
})

describe('AC-non-color-tokens-05: shadows, type, opacity and stacking order are in the sheet', () => {
  it.each(['shadow', 'font', 'opacity', 'layer'])(
    'AC-non-color-tokens-05: every public token of the %s group is declared',
    (group) => {
      const names = tokenNamesOf(group)
      const declared = rootDeclarations(readSheet())

      expect(names.length).toBeGreaterThan(0)
      expect(names.filter((name) => !declared.has(name))).toEqual([])
    },
  )
})

/**
 * The custom property names of one group of `tokens.json`.
 */
function tokenNamesOf(group: string): string[] {
  const source = JSON.parse(readFileSync(path.join(PACKAGE_ROOT, 'tokens.json'), 'utf8')) as Record<
    string,
    unknown
  >
  const walk = (node: unknown, segments: readonly string[]): string[] => {
    if (node === null || typeof node !== 'object') return []
    if ('$value' in node) return [`--nave-${segments.join('-')}`]
    return Object.entries(node)
      .filter(([key]) => !key.startsWith('$'))
      .flatMap(([key, child]) => walk(child, [...segments, key]))
  }
  return walk(source[group], [group])
}
