/**
 * `@navecss/tokens/no-colors` as a browser computes it, in Chromium, Firefox and WebKit: which value
 * wins for each order the page can load the sheet, core and the project's own file in, what is left
 * undefined with no project file, what the shadows compute to, and the durations under reduced
 * motion. Runs from `vitest.browser.engines.config.ts` only.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'

import CORE_CONTRACT from '../../../../tokens/dist/core-contract.json' with { type: 'json' }
import ATOMIC_CSS from '../../../dist/atomic.css?raw'
import LAYERS_CSS from '../../../dist/layers.css?raw'
import NO_TOKENS_ENTRY from '../../../dist/no-tokens.css?raw'
import RESET_CSS from '../../../dist/reset.css?raw'

// Read by pattern, not by a plain import, so that a build without the sheet fails each row by name.
const SHEETS = import.meta.glob('../../../../tokens/dist/no-colors.css', {
  eager: true,
  import: 'default',
  query: '?raw',
})

/**
 * The built sheet.
 */
function sheet(): string {
  const [css] = Object.values(SHEETS)
  if (css === undefined) throw new Error('packages/tokens/dist/no-colors.css was not built')
  return css
}

/**
 * `@navecss/core/no-tokens` with its two imports in place: a `<style>` resolves a relative import
 * against the page.
 */
const NO_TOKENS = NO_TOKENS_ENTRY.replace("@import url('./reset.css');", () => RESET_CSS).replace(
  "@import url('./atomic.css');",
  () => ATOMIC_CSS,
)

const PROJECT_SIZE = '37px'
const PROJECT = `@layer tokens.presets { :root { --nave-font-size-md: ${PROJECT_SIZE}; } }`

const root = document.documentElement

/**
 * Loads `texts` as separate stylesheets, in order, and the elements the rows read.
 */
function load(...texts: readonly string[]): void {
  for (const text of texts) {
    const style = document.createElement('style')
    style.dataset.fixture = 'true'
    style.textContent = text
    document.head.append(style)
  }
  document.body.innerHTML = `<div id="size" style="font-size: var(--nave-font-size-md)"></div>
    <div id="display" class="nave-hidden"></div>
    <div id="border" class="nave-border"></div>
    <div id="shadow"></div>
    <div id="family" style="font-family: var(--nave-font-family-base)"></div>`
}

function unload(): void {
  for (const node of document.head.querySelectorAll('style[data-fixture]')) node.remove()
  document.body.replaceChildren()
}

afterEach(async () => {
  unload()
  // eslint-disable-next-line unicorn/no-null -- `null` is how Playwright drops an emulated preference
  await commands.emulatePreferences({ colorScheme: null, reducedMotion: null })
})

const styleOf = (id: string): CSSStyleDeclaration =>
  getComputedStyle(document.querySelector(`#${id}`)!)
const tokenOf = (name: string): string => getComputedStyle(root).getPropertyValue(name).trim()

/**
 * `text` with `from` replaced; a copy that did not change is refused.
 */
function altered(text: string, from: RegExp | string, to: string): string {
  const copy = text.replace(from, () => to)
  if (copy === text) throw new Error(`nothing in the sheet matched ${String(from)}`)
  return copy
}

const withRootLine = (line: string): string =>
  altered(sheet(), ':root {\n', `:root {\n    ${line}\n`)

const PROJECT_OVER_ATOM = `${PROJECT}\n@layer overrides { #display { display: block; } }`

type Order = (nave: string) => readonly string[]

const ROWS: Readonly<Record<string, Order>> = {
  a: (nave) => [NO_TOKENS, nave, PROJECT],
  b: (nave) => [NO_TOKENS, PROJECT, nave],
  c: (nave) => [`${LAYERS_CSS}\n${PROJECT}`, nave],
  d: (nave) => [nave, PROJECT_OVER_ATOM, NO_TOKENS],
  e: (nave) => [PROJECT, NO_TOKENS, nave],
  f: (nave) => [PROJECT, nave],
}

/**
 * The size the sheet itself computes to, with no project file.
 */
function sheetSize(): string {
  load(sheet())
  const { fontSize } = styleOf('size')
  unload()
  return fontSize
}

describe('AC-non-color-tokens-03: whose value wins, for each order of the files', () => {
  it.each(['a', 'b', 'c', 'd'])(
    'AC-non-color-tokens-03: row %s, the project’s value wins',
    (row) => {
      expect(sheetSize()).not.toBe(PROJECT_SIZE)

      load(...ROWS[row]!(sheet()))

      expect(styleOf('size').fontSize).toBe(PROJECT_SIZE)
    },
  )

  it('AC-non-color-tokens-03: row d, the project’s display also wins over the atom', () => {
    load(...ROWS.d!(sheet()))

    expect(styleOf('display').display).toBe('block')
  })

  it.each(['e', 'f'])('AC-non-color-tokens-03: row %s, the sheet’s value wins', (row) => {
    const expected = sheetSize()

    load(...ROWS[row]!(sheet()))

    expect(styleOf('size').fontSize).toBe(expected)
    expect(expected).not.toBe(PROJECT_SIZE)
  })

  it('AC-non-color-tokens-03: control, a sheet without its order statement loses row d’s display to the atom', () => {
    const unordered = altered(sheet(), /^@layer [^{;]+;$/m, '')

    load(...ROWS.d!(unordered))

    expect(styleOf('display').display).toBe('none')
  })

  it('AC-non-color-tokens-03: control, a sheet that writes tokens.presets takes row b from the project', () => {
    const inPresets = altered(sheet(), '@layer tokens.defaults {', '@layer tokens.presets {')

    load(...ROWS.b!(inPresets))

    expect(styleOf('size').fontSize).not.toBe(PROJECT_SIZE)
  })
})

const CONTRACT_COLOURS = CORE_CONTRACT.tokens.filter((name) => name.startsWith('--nave-color-'))

describe('AC-non-color-tokens-04: with no project file, the palette is left undefined', () => {
  it('AC-non-color-tokens-04: every colour of the core contract is empty, color-scheme is normal, and .nave-border draws nothing', () => {
    load(NO_TOKENS, sheet())

    expect(tokenOf('--nave-border-width-sm')).not.toBe('')
    expect(CONTRACT_COLOURS.length).toBeGreaterThan(0)
    expect(CONTRACT_COLOURS.filter((name) => tokenOf(name) !== '')).toEqual([])
    expect(getComputedStyle(root).colorScheme).toBe('normal')
    expect(styleOf('border').borderTopStyle).toBe('none')
    expect(styleOf('border').borderTopWidth).toBe('0px')
  })

  it('AC-non-color-tokens-04: control, a sheet that sets color-scheme is seen', () => {
    load(NO_TOKENS, withRootLine('color-scheme: light dark;'))

    expect(getComputedStyle(root).colorScheme).toBe('light dark')
  })

  it('AC-non-color-tokens-04: control, a sheet that declares the border colour draws the border', () => {
    load(NO_TOKENS, withRootLine('--nave-color-border-default: rgb(1, 2, 3);'))

    expect(styleOf('border').borderTopStyle).toBe('solid')
    expect(styleOf('border').borderTopColor).toBe('rgb(1, 2, 3)')
  })
})

const SCHEMES = '@layer tokens.presets { :root { color-scheme: light dark; } }'
const TINT = '@layer tokens.presets { :root { --nave-color-tint: oklch(0.6 0.2 20); } }'

/**
 * What each shadow the sheet declares computes to on an element, by name.
 */
function shadows(): Record<string, string> {
  const names = new Set(sheet().match(/--nave-shadow-[\w-]+(?=:)/g))
  const probe = document.querySelector<HTMLElement>('#shadow')!
  return Object.fromEntries(
    [...names].map((name) => {
      probe.style.boxShadow = `var(${name})`
      return [name, getComputedStyle(probe).boxShadow]
    }),
  )
}

/**
 * Has the page prefer `colorScheme`. The page is a frame of the runner's, and a frame takes its
 * preference from the scheme of the element that holds it, a moment later in Firefox and WebKit.
 */
async function preferScheme(colorScheme: 'dark' | 'light'): Promise<void> {
  await commands.emulatePreferences({ colorScheme })
  // An element of the runner's document, so no `instanceof` of this one's classes holds for it.
  const frame = window.frameElement as HTMLElement | null
  if (frame) frame.style.colorScheme = colorScheme
  await expect
    .poll(() => matchMedia(`(prefers-color-scheme: ${colorScheme})`).matches, { timeout: 5000 })
    .toBe(true)
}

/**
 * The shadows of `nave` under a light scheme, a dark one, and a dark one with a tint.
 */
async function shadowsByScheme(nave: string): Promise<Record<string, string>[]> {
  const read: Record<string, string>[] = []
  for (const [colorScheme, tint] of [
    ['light', ''],
    ['dark', ''],
    ['dark', TINT],
  ] as const) {
    await preferScheme(colorScheme)
    load(NO_TOKENS, nave, SCHEMES, tint)
    read.push(shadows())
    unload()
  }
  return read
}

describe('AC-non-color-tokens-05: the shadows follow no palette, and the project can replace them', () => {
  it('AC-non-color-tokens-05: each shadow computes the same in light, in dark and with a tint', async () => {
    const [light, dark, tinted] = await shadowsByScheme(sheet())

    expect(Object.values(light!).filter((value) => value !== 'none').length).toBeGreaterThan(0)
    expect(dark).toEqual(light)
    expect(tinted).toEqual(light)
  })

  it('AC-non-color-tokens-05: control, a shadow built on light-dark() differs between the schemes', async () => {
    const [light, dark] = await shadowsByScheme(
      altered(
        sheet(),
        /--nave-shadow-raised: [^;]+;/,
        '--nave-shadow-raised: 0 1px 2px light-dark(rgb(0, 0, 0), rgb(255, 255, 255));',
      ),
    )

    expect(dark).not.toEqual(light)
  })

  it('AC-non-color-tokens-05: a shadow and a font family set in tokens.presets replace the sheet’s', () => {
    load(
      NO_TOKENS,
      sheet(),
      '@layer tokens.presets { :root { --nave-shadow-raised: 0 0 7px rgb(1, 2, 3); --nave-font-family-base: "Project Sans"; } }',
    )

    expect(shadows()['--nave-shadow-raised']).toBe('rgb(1, 2, 3) 0px 0px 7px 0px')
    expect(styleOf('family').fontFamily).toMatch(/^["']?Project Sans["']?$/)
  })
})

const REDUCED = '@media (prefers-reduced-motion: reduce)'

/**
 * The durations the sheet's reduced-motion block sets.
 */
function reducedNames(): string[] {
  const names =
    sheet()
      .split(REDUCED)[1]
      ?.match(/--nave-[\w-]+(?=: )/g) ?? []
  expect(names.length).toBeGreaterThan(0)
  return names
}

/**
 * A computed time in milliseconds: an engine may give it in seconds, and in scientific notation.
 */
function milliseconds(name: string): number {
  const match = /^([\d.]+(?:e-?\d+)?)(ms|s)$/i.exec(tokenOf(name))
  if (match === null) throw new Error(`${name} computed to "${tokenOf(name)}"`)
  return Number(match[1]) * (match[2] === 's' ? 1000 : 1)
}

async function reduceMotion(): Promise<void> {
  await commands.emulatePreferences({ reducedMotion: 'reduce' })
  expect(matchMedia('(prefers-reduced-motion: reduce)').matches).toBe(true)
}

describe('AC-non-color-tokens-06: the durations under reduced motion', () => {
  it('AC-non-color-tokens-06: with no override each is 0.01ms', async () => {
    await reduceMotion()
    load(NO_TOKENS, sheet())

    for (const name of reducedNames()) expect(milliseconds(name), name).toBeCloseTo(0.01, 5)
  })

  it('AC-non-color-tokens-06: one set in tokens.presets alone keeps the project’s value', async () => {
    await reduceMotion()
    const [name] = reducedNames()
    load(NO_TOKENS, sheet(), `@layer tokens.presets { :root { ${name}: 150ms; } }`)

    expect(milliseconds(name!)).toBeCloseTo(150, 5)
  })

  it('AC-non-color-tokens-06: the same one with the media query added by the project is 0.01ms again', async () => {
    await reduceMotion()
    const [name] = reducedNames()
    load(
      NO_TOKENS,
      sheet(),
      `@layer tokens.presets { :root { ${name}: 150ms; } ${REDUCED} { :root { ${name}: 0.01ms; } } }`,
    )

    expect(milliseconds(name!)).toBeCloseTo(0.01, 5)
  })

  it('AC-non-color-tokens-06: control, a sheet without its reduced-motion block keeps the full durations', async () => {
    await reduceMotion()
    load(NO_TOKENS, altered(sheet(), REDUCED, '@media not all'))

    for (const name of reducedNames()) expect(milliseconds(name), name).toBeGreaterThan(1)
  })
})
