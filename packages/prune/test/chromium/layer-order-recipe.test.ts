/**
 * AC-layer-order-guard-22: the Next.js fences of core's README section "Layer order on Next.js"
 * behave as the section says, in a real build served by `next start` and read in Chromium. Two
 * probes, one in `@layer overrides` and one in `@layer components.consumer`, both also wearing the
 * atom `nave-hidden`, compute `display: block` when Nave's order holds and `none` when it is
 * inverted. Each fixture runs on the four cells; each control, which drops the thing the fence
 * adds, runs on the newest cells and must invert, which shows the fixture can see an inversion.
 */
import { describe, expect, it } from 'vitest'

import type { Cell } from '../helpers/next-cells.ts'

import { HAS_CHROMIUM } from '../helpers/chromium.ts'
import { type Fixture, measure, recipeOf, type Verdict } from '../helpers/layer-order-recipe.ts'
import { CORE_ROOT, SKIP_REASON } from '../helpers/next-app.ts'
import { cells } from '../helpers/next-cells.ts'
import { readmeOf } from '../support/readme.ts'

const TIMEOUT = 900_000
const SKIP = SKIP_REASON ?? (HAS_CHROMIUM ? undefined : 'Chromium is not installed')

/**
 * One row per cell for the fixture that holds, and one per newest cell for the control. Each row
 * builds the fixture and expects its measured verdict, naming the cell, both computed values and
 * the stylesheets' order in the message.
 */
function rowsOf(fixture: Fixture, control: Fixture): void {
  const rows: [Cell, Fixture, Verdict, string][] = [
    ...cells().map((cell): [Cell, Fixture, Verdict, string] => [
      cell,
      fixture,
      'holds',
      "the README's fences hold the order",
    ]),
    ...cells(['newest']).map((cell): [Cell, Fixture, Verdict, string] => [
      cell,
      control,
      'inverted',
      'control without what the fence adds inverts the order',
    ]),
  ]
  for (const [cell, name, expected, title] of rows) {
    it(
      `${cell.name}: ${title}`,
      async () => {
        const measured = await measure(cell, name, recipeOf())
        expect(
          measured.verdict,
          `${name} on ${cell.name}: #probe-o computes "${measured.display.overrides}", #probe-c computes "${measured.display.consumer}"; stylesheets in order: ${measured.sheets.join(', ')}`,
        ).toBe(expected)
        // A nested route's own layout comes after the root layout's stylesheets, so it follows
        // the root: it holds where the root holds and inverts where the root inverts. Only the
        // root-layout fixtures have such a route.
        const hasNested = name === 'import-first' || name === 'import-last'
        expect(measured.nested, `${name} on ${cell.name}: the probes of /nested`).toBe(
          hasNested ? expected : undefined,
        )
      },
      TIMEOUT,
    )
  }
}

describe('the recipe read from the README', () => {
  it('takes the CSS Module fence, not a plain css fence ahead of it', () => {
    const readme = readmeOf(CORE_ROOT)
    const withPlain = readme.replace(
      '```css\n/* card.module.css */',
      '```css\n.plain {\n  color: red;\n}\n```\n\n```css\n/* card.module.css */',
    )

    expect(withPlain).not.toBe(readme)
    expect(recipeOf(withPlain).cardModule).toBe(recipeOf(readme).cardModule)
    expect(recipeOf(withPlain).cardModule).toContain('card.module.css')
  })

  it('has the root layout import Nave first, with a component after it', () => {
    const [first, ...rest] = recipeOf().layoutImports

    expect(first).toMatch(/^import ['"](\.\/(app|globals)\.css|@navecss\/core\/layers)['"]$/)
    expect(rest.some((line) => !/\.css['"]$|\/layers['"]$/.test(line))).toBe(true)
  })
})

describe.skipIf(SKIP !== undefined)(
  `AC-layer-order-guard-22: the README's Next.js fences${SKIP === undefined ? '' : ` (skipped: ${SKIP})`}`,
  () => {
    it('has the section and its three fences', () => {
      expect(() => recipeOf()).not.toThrow()
    })

    describe('App Router, Nave first in the root layout', () => {
      rowsOf('import-first', 'import-last')
    })

    describe('CSS Module restating the order', () => {
      rowsOf('module', 'module-bare')
    })

    describe('Pages Router _document (also covers AC-layer-order-guard-31: the build takes its statement from the README fence)', () => {
      rowsOf('document', 'document-bare')
    })
  },
)
