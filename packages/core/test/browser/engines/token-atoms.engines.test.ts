/**
 * The token atoms as a browser computes them, in Chromium, Firefox and WebKit: each one as a plain
 * rule with its declaration does, and the ones that meet on one element in the order of the
 * stylesheet, whatever the order in `cx()`. Runs from `vitest.browser.engines.config.ts` only.
 */
import postcss from 'postcss'
import { afterEach, describe, expect, it } from 'vitest'

import type { AtomName } from '../../../src/atom-names.ts'

import TOKENS_CSS from '../../../../tokens/dist/tokens.css?raw'
import ATOMIC_CSS from '../../../dist/atomic.css?raw'
import LAYERS_CSS from '../../../dist/layers.css?raw'
import RESET_CSS from '../../../dist/reset.css?raw'
import { cx } from '../../../src/cx.ts'
import { longhandsOf } from '../../../src/directive/property-relations.ts'
import { TOKEN_ATOM_ROWS } from '../../fixtures/token-atoms-table.ts'
import { mountPlacement, type Placement } from '../native-order-mount.ts'

const SHEET = [LAYERS_CSS, TOKENS_CSS, RESET_CSS, ATOMIC_CSS].join('\n')
const TOKEN_CLASSES = new Set(TOKEN_ATOM_ROWS.map(([, className]) => className))

// A parent with a size and a border style of its own, so that no row computes what it would without
// its declaration only because the parent is empty.
const PAGE = (classes: string): string =>
  `<div style="inline-size: 1500px"><div id="by-class" class="${classes}">a</div><div id="plain">a</div></div>`

// In WebKit the Tab key skips a button and a link, so the focused element is neither.
const placement = (classes: string, isFocused = false): Placement => ({
  focused: isFocused,
  html: isFocused ? `<div id="by-class" class="${classes}" tabindex="0">a</div>` : PAGE(classes),
  selector: '#by-class',
  width: 1600,
})

/**
 * What `names` compute to under `css` on an element with `classes`.
 */
async function read(
  css: string,
  classes: string,
  names: readonly string[],
  isFocused = false,
): Promise<string[]> {
  const element = await mountPlacement(css, placement(classes, isFocused))
  const style = getComputedStyle(element)
  return names.map((name) => style.getPropertyValue(name))
}

/**
 * What `property` computes to when it is set to `value`.
 */
async function resolved(property: string, value: string): Promise<string> {
  const css = `${SHEET}\n@layer overrides { .probe { display: grid; ${property}: ${value}; } }`
  const [computed] = await read(css, 'probe', [property])
  return computed!
}

/**
 * The stylesheet with the token atoms' rules in front of every other atom's.
 */
function tokenAtomsFirst(): string {
  const root = postcss.parse(ATOMIC_CSS)
  const layer = root.nodes.find((node) => node.type === 'atrule' && 'nodes' in node)
  if (layer?.type !== 'atrule') throw new Error('atomic.css has no layer')
  const moved = (layer.nodes ?? []).filter(
    (node) => node.type === 'rule' && TOKEN_CLASSES.has(node.selector.slice(1)),
  )
  if (moved.length === 0) throw new Error('atomic.css has no token atom')
  layer.prepend(moved)
  return [LAYERS_CSS, TOKENS_CSS, RESET_CSS, root.toString()].join('\n')
}

afterEach(() => {
  for (const node of document.head.querySelectorAll('style[data-fixture]')) node.remove()
  document.body.replaceChildren()
})

describe('AC-token-atoms-01: each atom computes what its declaration does', () => {
  it.each(TOKEN_ATOM_ROWS)('AC-token-atoms-01: %s', async (name, _className, property, value) => {
    // The display is stated, and the same on both, because a track list needs a grid to compute.
    const css = `${SHEET}\n@layer atomic { #plain { ${property}: ${value}; } }\n@layer overrides { #by-class, #plain { display: grid; } }`
    await mountPlacement(css, placement(cx(name as AtomName)))
    const [byClass, plain] = ['#by-class', '#plain'].map((id) => {
      const style = getComputedStyle(document.querySelector(id)!)
      return longhandsOf(property).map((longhand) => style.getPropertyValue(longhand))
    })

    expect(plain!.join('')).not.toBe('')
    expect(byClass).toEqual(plain)
  })
})

describe('AC-token-atoms-08: atoms that meet on one element', () => {
  it('AC-token-atoms-08: the padding of one side wins over the padding of all, in either order', async () => {
    const [md, lg] = [
      await resolved('padding-top', 'var(--nave-spacing-content-md)'),
      await resolved('padding-top', 'var(--nave-spacing-content-lg)'),
    ]
    const sides = ['padding-top', 'padding-right', 'padding-bottom', 'padding-left']

    expect(md).not.toBe(lg)
    expect(await read(SHEET, cx('paddingContentMd', 'paddingInlineContentLg'), sides)).toEqual([
      md,
      lg,
      md,
      lg,
    ])
    expect(await read(SHEET, cx('paddingInlineContentLg', 'paddingContentMd'), sides)).toEqual([
      md,
      lg,
      md,
      lg,
    ])
  })

  it('AC-token-atoms-08: a step of the gap wins over the plain gap atom', async () => {
    const step = await resolved('row-gap', 'var(--nave-spacing-content-xs)')

    expect(await read(SHEET, cx('gap'), ['row-gap'])).not.toEqual([step])
    expect(await read(SHEET, cx('gap', 'gapContentXs'), ['row-gap', 'column-gap'])).toEqual([
      step,
      step,
    ])
  })

  it('AC-token-atoms-08: a skip link keeps its padding once it has the focus', async () => {
    const md = await resolved('padding-top', 'var(--nave-spacing-content-md)')
    const classes = cx('srOnlyFocusable', 'paddingContentMd')

    expect(await read(SHEET, classes, ['padding-top', 'padding-left'], true)).toEqual([md, md])
  })

  it('AC-token-atoms-08: with the token atoms first, the focused skip link has no padding', async () => {
    const classes = cx('srOnlyFocusable', 'paddingContentMd')

    expect(await read(tokenAtomsFirst(), classes, ['padding-top'], true)).toEqual(['0px'])
  })
})
