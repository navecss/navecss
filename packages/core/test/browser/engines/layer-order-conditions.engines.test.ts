/**
 * The browser half of AC-layer-order-guard-04, -05 and -06: a `@layer` under a condition that
 * holds registers, one under a condition that is false does not, and a layer named by
 * `@import ... layer()` or registered bare counts, in Chromium, Firefox and WebKit. The reader runs
 * on the same texts in the same page, so its answer and the engine's are read side by side. Runs
 * from `vitest.browser.engines.config.ts` only.
 */
import { afterEach, describe, expect, it } from 'vitest'

import ATOMIC_CSS from '../../../dist/atomic.css?raw'
import LAYERS_CSS from '../../../dist/layers.css?raw'
import { replayLayerOrder } from '../../../src/layer-order.ts'

/**
 * The page's own rules, after Nave's: each probe set in the layer the contract names for it.
 */
const PROBE_RULES = `@layer overrides { #probe-o { display: block; } }
@layer components.consumer { #probe-c { display: block; } }
@layer tokens.defaults { #probe-r { color: rgb(255, 0, 0); } }
@layer reset { #probe-r { color: rgb(0, 0, 255); } }`

/**
 * Mounts `texts` as `<style>` elements, in order, and the probes inside a container and `.a`.
 */
function mount(texts: readonly string[]): void {
  for (const text of texts) {
    const style = document.createElement('style')
    style.dataset.fixture = 'true'
    style.textContent = text
    document.head.append(style)
  }
  document.body.innerHTML = `<div style="container-type: inline-size"><div class="a">
    <div id="probe-o" class="nave-hidden"></div>
    <div id="probe-c" class="nave-hidden"></div>
    <div id="probe-r"></div>
  </div></div>`
}

afterEach(() => {
  for (const node of document.head.querySelectorAll('style[data-fixture]')) node.remove()
  document.body.replaceChildren()
})

/**
 * The display a probe computes.
 */
const display = (id: string): string => getComputedStyle(document.querySelector(`#${id}`)!).display

/**
 * What the page computes: `INVERTED` when a probe's layer lost to one the contract puts before it.
 */
function verdict(): 'HOLDS' | 'INVERTED' {
  const isResetBelowTokens =
    getComputedStyle(document.querySelector('#probe-r')!).color === 'rgb(255, 0, 0)'
  const isInverted =
    display('probe-o') === 'none' || display('probe-c') === 'none' || isResetBelowTokens
  return isInverted ? 'INVERTED' : 'HOLDS'
}

/**
 * Whether every `@import` of the mounted texts has its stylesheet.
 */
const hasLoadedImports = (): boolean =>
  [...document.styleSheets].every((sheet) =>
    [...sheet.cssRules].every(
      (rule) => !(rule instanceof CSSImportRule) || rule.styleSheet !== null,
    ),
  )

/**
 * Waits, frame by frame, up to two seconds, for every `@import` to have its stylesheet.
 */
async function importsLoaded(): Promise<void> {
  const deadline = performance.now() + 2000
  while (!hasLoadedImports() && performance.now() < deadline)
    await new Promise((resolve) => requestAnimationFrame(resolve))
  await new Promise((resolve) => requestAnimationFrame(resolve))
}

/**
 * The page's texts: `first`, then Nave's statement and atomic layer, then the page's own rules.
 */
const pageOf = (first: string): string[] => [first, `${LAYERS_CSS}\n${ATOMIC_CSS}`, PROBE_RULES]

/**
 * What the reader says of the same texts.
 */
const readerOf = (texts: readonly string[]): ReturnType<typeof replayLayerOrder> =>
  replayLayerOrder(texts.map((css, index) => ({ stylesheet: `text-${index}`, css })))

const TRUE_WRAPPERS: readonly (readonly [string, string])[] = [
  ['a', '@media screen { @layer overrides {} }'],
  ['b', '@supports (display: block) { @layer overrides {} }'],
  ['c', '@container (min-width: 0px) { @layer overrides {} }'],
  ['d', '@scope (body) { @layer overrides {} }'],
  ['e', '.a { @layer overrides {} }'],
  ['f', '@media screen { @layer overrides; }'],
]

describe('AC-layer-order-guard-04: a conditional @layer that holds registers, and the reader agrees', () => {
  it.each(TRUE_WRAPPERS)(
    'row %s: the page computes INVERTED and the reader returns the offender',
    (_row, first) => {
      const texts = pageOf(first)
      mount(texts)

      expect(verdict()).toBe('INVERTED')
      expect(readerOf(texts)).toMatchObject({ outcome: 'inverted', layer: 'overrides' })
    },
  )

  it('control: the wrapper removed is INVERTED too, and no @layer at all HOLDS', () => {
    mount(pageOf('@layer overrides {}'))

    expect(verdict()).toBe('INVERTED')

    for (const node of document.head.querySelectorAll('style[data-fixture]')) node.remove()
    mount(pageOf('#probe-x { color: red; }'))

    expect(verdict()).toBe('HOLDS')
  })
})

describe('AC-layer-order-guard-05: a residual: a false condition never registers, and the reader counts it anyway', () => {
  // This row pins a documented limit: the reader does not evaluate conditions, so the build can
  // fail a page whose order holds in the browser. Changing it changes the documented behaviour.
  it.each([
    ['@media print', '@media print { @layer overrides {} }'],
    ['@media (min-width: 99999px)', '@media (min-width: 99999px) { @layer overrides {} }'],
    ['@supports not (display: block)', '@supports not (display: block) { @layer overrides {} }'],
  ])(
    'residual: under %s the page computes HOLDS while the reader returns the offender',
    (_name, first) => {
      const texts = pageOf(first)
      mount(texts)

      expect(verdict()).toBe('HOLDS')
      expect(readerOf(texts)).toMatchObject({ outcome: 'inverted', layer: 'overrides' })
    },
  )
})

/**
 * Whether the page runs in Chromium.
 */
const isChromium = navigator.userAgent.includes('Chrome')

describe('AC-layer-order-guard-06: @import ... layer() and a parent registered bare count, as the browser counts them', () => {
  it.each([
    ['@layer components { }', 'INVERTED'],
    ['@layer reset;', 'INVERTED'],
    ['@layer tokens;', 'HOLDS'],
    ['@layer vendor;', 'HOLDS'],
  ])('%s first: the page computes %s, and the reader agrees', (first, expected) => {
    const texts = pageOf(first)
    mount(texts)

    expect(verdict()).toBe(expected)
    expect(readerOf(texts).outcome).toBe(expected === 'INVERTED' ? 'inverted' : 'holds')
  })

  // The criterion names Chromium for this row. Firefox computed HOLDS for it on the first run, with
  // the imported stylesheet loaded, while Chromium and WebKit compute INVERTED; the reader counts
  // the layer, so a build fails a page Firefox would show in order, which is the safe side.
  it.runIf(isChromium)(
    'an @import ... layer(overrides) first: the page computes INVERTED, and the reader agrees',
    async () => {
      const texts = pageOf('@import url("data:text/css,.vendor%7Bcolor:red%7D") layer(overrides);')
      mount(texts)
      await importsLoaded()

      expect(verdict()).toBe('INVERTED')
      expect(readerOf(texts)).toMatchObject({ outcome: 'inverted', layer: 'overrides' })
    },
  )
})
