/**
 * AC-layer-order-statement-06, and the browser half of AC-layer-order-statement-03, in Chromium,
 * Firefox and WebKit: stylesheets core's PostCSS plugin processed hold Nave's order in every order
 * a page can link them, and the statement written ahead of a list keeps the consumer's layers where
 * the list alone puts them. The plugin runs in the page, on the texts the page then mounts. Runs
 * from `vitest.browser.engines.config.ts` only.
 */
import postcss from 'postcss'
import { afterEach, describe, expect, it } from 'vitest'

import { navePlugin } from '../../../src/postcss.ts'
import { LIST_ROWS, NAMES } from '../../helpers/layer-order-statement-rows.ts'
import {
  ENGINE,
  LAYERS_CSS,
  layerVerdict,
  mount,
  pairVerdict,
  unmount,
} from '../layer-order-engine-pages.ts'

afterEach(unmount)

/**
 * What core's plugin makes of `css`.
 */
async function processed(css: string): Promise<string> {
  const result = await postcss([navePlugin()]).process(css, { from: undefined })
  return result.css
}

/**
 * Every order `items` can be put in.
 */
function permutationsOf<T>(items: readonly T[]): T[][] {
  if (items.length < 2) return [[...items]]
  return items.flatMap((item, index) =>
    permutationsOf(items.toSpliced(index, 1)).map((rest) => [item, ...rest]),
  )
}

/**
 * What a page that mounts `texts`, in order, computes of Nave's order.
 */
function verdictOf(texts: readonly string[]): 'HOLDS' | 'INVERTED' {
  unmount()
  mount(texts)
  const verdicts = [pairVerdict(), layerVerdict('probe-c'), layerVerdict('probe-o')]
  return verdicts.every((verdict) => verdict === 'HOLDS') ? 'HOLDS' : 'INVERTED'
}

const verdictsOf = (texts: readonly string[]): string[] =>
  permutationsOf(texts).map((order) => verdictOf(order))

const TWO = ['@layer mine;\n@layer components.consumer {}', '@layer overrides {}']

/**
 * Each row's own stylesheets, and the ones no plugin processes beside them.
 */
const PAGES: readonly (readonly [string, readonly string[], readonly string[]])[] = [
  ['a', ['@layer components.consumer {}'], [LAYERS_CSS]],
  ['b', ['@layer theme, base, components, utilities;'], [LAYERS_CSS]],
  ['c', ['@media all { @layer overrides {} }'], [LAYERS_CSS]],
  ['d', ['@layer components.card {}'], [LAYERS_CSS]],
  ['e', TWO, [LAYERS_CSS]],
  ['f: with no layers stylesheet', TWO, []],
]

describe('AC-layer-order-statement-06: stylesheets the plugin processed hold Nave’s order in every order they can be linked', () => {
  it.each(PAGES)(
    'AC-layer-order-statement-06: row %s: every permutation computes HOLDS, and at least one of the same stylesheets unprocessed computes INVERTED',
    async (_row, own, beside) => {
      const statements = await Promise.all(own.map((css) => processed(css)))

      expect(verdictsOf([...own, ...beside])).toContain('INVERTED')
      expect(new Set(verdictsOf([...statements, ...beside]))).toEqual(new Set(['HOLDS']))
    },
  )

  // Firefox computes HOLDS for the first `@import ... layer()` of a process and INVERTED for most
  // after it, as `layer-order-conditions.engines.test.ts` measured, so the row is not run there.
  it.runIf(ENGINE !== 'firefox')(
    'AC-layer-order-statement-06: residual: a stylesheet that enters a layer only through @import ... layer() gets no statement, and at least one permutation computes INVERTED',
    async () => {
      const css = '@import url("data:text/css,.vendor%7Bcolor:red%7D") layer(overrides);'
      const verdicts: string[] = []
      const orders = permutationsOf([await processed(css), LAYERS_CSS])
      for (const order of orders) {
        // Nothing is read before the import has loaded: WebKit can keep an order it computed earlier.
        unmount()
        mount(order)
        await expect.poll(() => importedSheets()).toBe(1)
        verdicts.push(pairVerdict())
      }

      expect(verdicts).toContain('INVERTED')
    },
  )
})

/**
 * How many `@import`s of the page have their stylesheet.
 */
const importedSheets = (): number =>
  [...document.styleSheets].flatMap((sheet) =>
    [...sheet.cssRules].filter((rule) => rule instanceof CSSImportRule && rule.styleSheet !== null),
  ).length

/**
 * Which of two layers wins on a page that has `css` and nothing else ahead of them: the one the
 * page orders later.
 */
function laterOf(css: string, first: string, second: string): string {
  unmount()
  const style = document.createElement('style')
  style.dataset.fixture = 'true'
  style.textContent = `${css}
@layer ${first} { #pair { color: rgb(255, 0, 0); } }
@layer ${second} { #pair { color: rgb(0, 0, 255); } }`
  document.head.append(style)
  document.body.innerHTML = '<div id="pair"></div>'
  const { color } = getComputedStyle(document.querySelector('#pair')!)
  return color === 'rgb(0, 0, 255)' ? second : first
}

const pairsOf = (names: readonly string[]): [string, string][] =>
  names.flatMap((name, index) =>
    names.slice(index + 1).map((other): [string, string] => [name, other]),
  )

/**
 * The names each row's list holds, and which of them are the consumer's.
 */
const LISTS: Readonly<Record<string, { all: readonly string[]; own: readonly string[] }>> = {
  a: { all: ['theme', 'base', 'components', 'utilities'], own: ['theme', 'base', 'utilities'] },
  e: { all: ['mine', 'reset.x', 'b'], own: ['mine', 'b'] },
  h: {
    all: ['theme', String.raw`my\.own`, 'overrides'],
    own: ['theme', String.raw`my\.own`],
  },
  j: { all: ['tokens', 'reset', 'mine', 'atomic', 'components', 'overrides'], own: ['mine'] },
}

describe('AC-layer-order-statement-03: the statement ahead of a list puts Nave’s names in order and moves none of the consumer’s', () => {
  it.each(Object.entries(LISTS))(
    'AC-layer-order-statement-03: row %s: loaded alone, the output orders Nave’s names, and each pair with a consumer’s name is as the list alone orders it',
    async (name, { all, own }) => {
      const { css } = LIST_ROWS.find((row) => row.row === name)!
      const output = await processed(css)
      const pairs = pairsOf(all).filter((pair) => pair.some((each) => own.includes(each)))
      const ordered = pairsOf(NAMES.split(', '))

      expect(ordered.map(([first, second]) => laterOf(output, first, second))).toEqual(
        ordered.map(([, second]) => second),
      )
      // Asked for the other way round too: a name `output` does not register would win either way.
      expect(ordered.map(([first, second]) => laterOf(output, second, first))).toEqual(
        ordered.map(([, second]) => second),
      )
      expect(pairs.map(([first, second]) => laterOf(output, first, second))).toEqual(
        pairs.map(([first, second]) => laterOf(css, first, second)),
      )
    },
  )
})
