/**
 * AC-scaling-lengths-02, 07, 09 and 18: what the emitted lengths compute to in each engine as the
 * root font size changes.
 */
import { afterEach, describe, expect, it } from 'vitest'
import { server } from 'vitest/browser'

import {
  atomic,
  closeScenes,
  isSame,
  lengthOf,
  openScene,
  overrides,
  problemsAtRoots,
  read,
  type Scene,
  tokens,
} from './support/scene.ts'

afterEach(closeScenes)

const BORDERS = ['sm', 'focus', 'mark', 'lg'] as const

const borderProblems = (): string[] => {
  const widths = Object.fromEntries(
    BORDERS.map((name) => [name, lengthOf(`var(--nave-border-width-${name})`)]),
  ) as Record<(typeof BORDERS)[number], number>
  const problems = BORDERS.filter((name) => !Number.isSafeInteger(widths[name])).map(
    (name) => `${name} is ${String(widths[name])}px`,
  )
  if (widths.lg !== 2 * widths.focus) {
    problems.push(`lg is ${String(widths.lg)}px and focus ${String(widths.focus)}px`)
  }
  if (!Number.isSafeInteger(widths.lg / 2))
    problems.push(`half of lg is ${String(widths.lg / 2)}px`)
  return problems
}

describe('AC-scaling-lengths-02 covers: R2 (border widths are whole pixels)', () => {
  it('computes each width to a whole pixel, and lg to twice the ring, at every root size', () => {
    expect(problemsAtRoots(openScene('', [tokens]), borderProblems)).toEqual([])
  })

  it('grows with the root size and never goes below its floor', () => {
    const page = openScene('', [tokens])
    const widthsAt = (root: number): number[] => {
      page.setRoot(root)
      return BORDERS.map((name) => lengthOf(`var(--nave-border-width-${name})`))
    }

    expect(widthsAt(10)).toEqual([1, 2, 2, 4])
    expect(widthsAt(16)).toEqual([1, 2, 2, 4])
    expect(widthsAt(32)).toEqual([2, 4, 4, 8])
  })

  it('control: a 1px step on lg leaves it an odd width at a 20px root', () => {
    const oneStep = overrides({
      '--nave-border-width-lg': 'round(down, max(4px, 0.25rem), 1px)',
    })

    expect(problemsAtRoots(openScene('', [tokens, oneStep]), borderProblems, [20])).toContain(
      '20px root: lg is 5px and focus 2px',
    )
  })
})

const HIDDEN = `
  <span data-hidden="srOnly" class="nave-sr-only">x</span>
  <button data-hidden="srOnlyFocusable" class="nave-sr-only-focusable">x</button>
  <span data-hidden="rem" style="position: absolute; box-sizing: border-box; overflow: hidden; width: 0.0625rem; height: 0.0625rem; margin: -1px">x</span>`

const boxOf = (element: HTMLElement): number[] => [
  read(element, 'width'),
  read(element, 'height'),
  ...['top', 'right', 'bottom', 'left'].map((side) => read(element, `margin-${side}`)),
]

describe('AC-scaling-lengths-07 covers: R6 (the hidden text stays one pixel)', () => {
  it.each(['srOnly', 'srOnlyFocusable'])('keeps %s a 1px box at a 32px root', (name) => {
    const page = openScene(HIDDEN, [tokens, atomic])
    page.setRoot(32)

    expect(boxOf(page.find(`[data-hidden="${name}"]`))).toEqual([1, 1, -1, -1, -1, -1])
  })

  it('control: a box of 0.0625rem is 2px there', () => {
    const page = openScene(HIDDEN, [tokens, atomic])
    page.setRoot(32)

    expect(boxOf(page.find('[data-hidden="rem"]')).slice(0, 2)).toEqual([2, 2])
  })
})

/**
The spacing and radius tokens the sheet emits in rem.
 */
const REM_TOKENS = tokens
  .matchAll(/^\s*(--nave-(?:spacing|radius)-[\w-]+):\s*[\d.]+rem;/gm)
  .map(([, name]) => name!)
  .toArray()

const doublingProblems = (page: Scene): string[] => {
  const at = (root: number): number[] => {
    page.setRoot(root)
    return REM_TOKENS.map((name) => lengthOf(`var(${name})`))
  }
  const before = at(16)
  const after = at(32)
  return REM_TOKENS.filter((_, index) => !isSame(after[index]!, 2 * before[index]!))
}

describe('AC-scaling-lengths-09 covers: R8 (a length in rem follows the root in every engine)', () => {
  it('doubles every spacing and radius between a 16px and a 32px root', () => {
    expect(REM_TOKENS.length).toBeGreaterThan(0)
    expect(doublingProblems(openScene('', [tokens]))).toEqual([])
  })

  it.runIf(server.browser === 'webkit')(
    'control: WebKit keeps the old size of a registered one',
    () => {
      const registered = `@property --nave-spacing-content-md { syntax: '<length>'; inherits: true; initial-value: 16px }`

      expect(doublingProblems(openScene('', [tokens, registered]))).toEqual([
        '--nave-spacing-content-md',
      ])
    },
  )
})

const texts = (files: Record<string, unknown>): string[] => Object.values(files) as string[]

const CHANGESETS = texts(
  import.meta.glob('../../../../../.changeset/*.md', {
    eager: true,
    import: 'default',
    query: '?raw',
  }),
)
const CHANGELOG = texts(
  import.meta.glob('../../../../tokens/CHANGELOG.md', {
    eager: true,
    import: 'default',
    query: '?raw',
  }),
)

/**
The override block the release text gives a page whose root is 62.5%, from the text that holds it.
 */
const blockIn = (sources: readonly string[]): string | undefined =>
  sources
    .filter((text) => text.includes('62.5%'))
    .flatMap((text) =>
      text
        .matchAll(/```css\n([\s\S]*?)```/g)
        .map(([, css]) => css!)
        .toArray(),
    )
    .find((css) => css.includes('@layer overrides') && css.includes('--nave-spacing-'))

describe('AC-scaling-lengths-18 covers: R12 (the 62.5% block restores the sizes)', () => {
  const pending = blockIn(CHANGESETS)

  it('is in a pending changeset, or in the changelog once that is released', () => {
    expect(pending ?? blockIn(CHANGELOG)).toBeDefined()
  })

  it.runIf(pending !== undefined)('gives each token its size at a 16px root', () => {
    const block = pending!
    const names = block
      .matchAll(/(--nave-[\w-]+):/g)
      .map(([, name]) => name!)
      .toArray()
    const sizes = (root: string, sheets: readonly string[]): number[] => {
      const page = openScene('', sheets)
      document.documentElement.style.fontSize = root
      const lengths = names.map((name) => lengthOf(`var(${name})`))
      page.dispose()
      return lengths
    }
    const wanted = sizes('16px', [tokens])
    const given = sizes('62.5%', [tokens, block])

    expect(names.length).toBeGreaterThan(0)
    expect(names.filter((_, index) => !isSame(wanted[index]!, given[index]!))).toEqual([])
    // Without the block the same page is smaller, so the block is what restores it.
    expect(sizes('62.5%', [tokens]).every((size, index) => size < wanted[index]!)).toBe(true)
  })
})
