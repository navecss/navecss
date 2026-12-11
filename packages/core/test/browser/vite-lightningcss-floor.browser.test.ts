/**
 * AC-vite-css-target-10, in a real engine: under `'lightningcss'` with neither target key set,
 * the plugin sets the floor, so in `.a { &:hover { color: red; } display: grid; @nave block; }`
 * the directive wins, as it does under the default transformer. At Vite's previous default
 * targets, stated explicitly, Lightning CSS flattens the nesting first and `grid` wins. The CSS is
 * the text real `vite build` runs with the plugin emitted
 * (`scripts/generate-vite-lightningcss-floor-fixtures.ts`), inlined here with `?raw`.
 */
import { describe, expect, it } from 'vitest'

import LIGHTNING_FLOOR from './fixtures/vite-lightningcss-floor.css?raw'
import LIGHTNING_PREVIOUS from './fixtures/vite-lightningcss-previous.css?raw'
import POSTCSS_FLOOR from './fixtures/vite-postcss-floor.css?raw'

/**
 * The computed `display` of an element of class `a` on a page given only `css`.
 */
function computedDisplay(css: string): string {
  document.head.querySelectorAll('style[data-fixture]').forEach((node) => node.remove())
  const style = document.createElement('style')
  style.dataset.fixture = 'true'
  style.textContent = css
  document.head.append(style)
  document.body.innerHTML = '<div class="a">x</div>'
  return getComputedStyle(document.querySelector('.a')!).display
}

describe('AC-vite-css-target-10 - the directive after a nested rule, in a real engine', () => {
  it('under lightningcss with neither key set, .a computes block', () => {
    expect(computedDisplay(LIGHTNING_FLOOR)).toBe('block')
  })

  it('parity: under the default transformer with neither key set, .a computes block', () => {
    expect(computedDisplay(POSTCSS_FLOOR)).toBe('block')
  })

  it('control: at the previous targets, stated, .a computes grid and the CSS holds no display: block', () => {
    expect(computedDisplay(LIGHTNING_PREVIOUS)).toBe('grid')
    expect(LIGHTNING_PREVIOUS).not.toMatch(/display:\s*block/)
    expect(LIGHTNING_PREVIOUS).not.toBe(LIGHTNING_FLOOR)
  })
})
